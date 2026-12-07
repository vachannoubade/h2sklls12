-- MarketMate AI - Stage 07 hardening migration
-- Adds:
--   1. public.save_campaign_bundle(jsonb): a single-transaction, SECURITY INVOKER
--      campaign bundle write so campaign + product links + activities + segments
--      + generated content either all commit or all roll back under RLS.
--   2. public.marketmate_schema_status(): a safe, data-free schema readiness probe
--      that lets the backend distinguish "table missing" from "shell reachable".
--
-- Apply after 0001_initial_schema.sql and 0002_rls_and_grants.sql.
-- Never disable RLS. Never use service_role for ordinary user CRUD.

-- ---------------------------------------------------------------------------
-- 1. Schema readiness probe (no business data is returned)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.marketmate_schema_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  WITH expected(name) AS (
    VALUES
      ('businesses'),
      ('products'),
      ('customer_segments'),
      ('campaigns'),
      ('campaign_products'),
      ('campaign_activities'),
      ('generated_contents'),
      ('offers'),
      ('performance_records'),
      ('recommendations')
  )
  SELECT jsonb_build_object(
    'schema_version', '0003',
    'tables', coalesce(
      jsonb_object_agg(
        e.name,
        jsonb_build_object(
          'present', c.oid IS NOT NULL,
          'rls_enabled', coalesce(c.relrowsecurity, false),
          'policy_count', coalesce(
            (
              SELECT count(*)
              FROM pg_policies p
              WHERE p.schemaname = 'public' AND p.tablename = e.name
            ),
            0
          )
        )
      ),
      '{}'::jsonb
    )
  )
  FROM expected e
  LEFT JOIN pg_namespace n ON n.nspname = 'public'
  LEFT JOIN pg_class c ON c.relname = e.name AND c.relnamespace = n.oid;
$$;

REVOKE ALL ON FUNCTION public.marketmate_schema_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.marketmate_schema_status() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketmate_schema_status() TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Atomic campaign bundle save
--
-- SECURITY INVOKER is deliberate: the function runs with the caller's identity,
-- so auth.uid() and every RLS policy remain authoritative. PostgREST executes a
-- function call in one transaction, so a failure in any child insert rolls back
-- the campaign and all previously inserted children.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_campaign_bundle(p_bundle jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_business_id uuid;
  v_campaign_id uuid;
  v_campaign jsonb;
  v_product_ids uuid[];
  v_campaign_obj jsonb := p_bundle -> 'campaign';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to save a campaign.'
      USING ERRCODE = '42501';
  END IF;

  IF p_bundle IS NULL OR jsonb_typeof(p_bundle) <> 'object' THEN
    RAISE EXCEPTION 'Campaign bundle must be a JSON object.'
      USING ERRCODE = '22023';
  END IF;

  IF v_campaign_obj IS NULL OR jsonb_typeof(v_campaign_obj) <> 'object' THEN
    RAISE EXCEPTION 'Campaign details are required.'
      USING ERRCODE = '22023';
  END IF;

  BEGIN
    v_business_id := (p_bundle ->> 'business_id')::uuid;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'A valid business workspace is required.'
      USING ERRCODE = '22023';
  END;

  IF v_business_id IS NULL THEN
    RAISE EXCEPTION 'A valid business workspace is required.'
      USING ERRCODE = '22023';
  END IF;

  -- Ownership check. The businesses SELECT policy also enforces this, but an
  -- explicit check returns a clear 404 instead of a generic RLS error.
  PERFORM 1
  FROM public.businesses b
  WHERE b.id = v_business_id
    AND b.owner_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business workspace not found or inaccessible.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(
      coalesce(p_bundle -> 'product_ids', '[]'::jsonb)
    )
  ) THEN
    RAISE EXCEPTION 'Select at least one product for the campaign.'
      USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(array_agg(DISTINCT pid), '{}'::uuid[])
  INTO v_product_ids
  FROM (
    SELECT (value)::uuid AS pid
    FROM jsonb_array_elements_text(
      coalesce(p_bundle -> 'product_ids', '[]'::jsonb)
    )
  ) parsed;

  IF EXISTS (
    SELECT 1
    FROM unnest(v_product_ids) AS selected(pid)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = selected.pid
        AND p.business_id = v_business_id
    )
  ) THEN
    RAISE EXCEPTION 'One or more selected products do not belong to this business.'
      USING ERRCODE = '22023';
  END IF;

  -- 2a. Campaign row
  INSERT INTO public.campaigns (
    business_id,
    name,
    objective,
    start_date,
    end_date,
    budget_paise,
    target_audience,
    selected_channels,
    strategy,
    status,
    generation_source
  )
  SELECT
    v_business_id,
    c.name,
    coalesce(c.objective, ''),
    c.start_date,
    c.end_date,
    c.budget_paise,
    coalesce(c.target_audience, ''),
    coalesce(c.selected_channels, '{}'::text[]),
    coalesce(c.strategy, ''),
    coalesce(c.status, 'planned'),
    coalesce(c.generation_source, 'fallback_template')
  FROM jsonb_to_record(v_campaign_obj) AS c(
    name text,
    objective text,
    start_date date,
    end_date date,
    budget_paise bigint,
    target_audience text,
    selected_channels text[],
    strategy text,
    status text,
    generation_source text
  )
  RETURNING id INTO v_campaign_id;

  IF v_campaign_id IS NULL THEN
    RAISE EXCEPTION 'Campaign could not be created with the supplied details.'
      USING ERRCODE = '22023';
  END IF;

  -- 2b. Product associations
  INSERT INTO public.campaign_products (campaign_id, product_id, business_id)
  SELECT v_campaign_id, selected.pid, v_business_id
  FROM unnest(v_product_ids) AS selected(pid);

  -- 2c. Activities
  INSERT INTO public.campaign_activities (
    campaign_id, scheduled_date, platform, activity_type, description, completion_status
  )
  SELECT
    v_campaign_id,
    a.scheduled_date,
    a.platform,
    a.activity_type,
    coalesce(a.description, ''),
    coalesce(a.completion_status, 'pending')
  FROM jsonb_to_recordset(
    coalesce(p_bundle -> 'activities', '[]'::jsonb)
  ) AS a(
    scheduled_date date,
    platform text,
    activity_type text,
    description text,
    completion_status text
  )
  WHERE a.scheduled_date IS NOT NULL
    AND a.platform IS NOT NULL
    AND a.activity_type IS NOT NULL;

  -- 2d. Customer segments (business-scoped hypotheses, never verified research)
  INSERT INTO public.customer_segments (
    business_id, name, description, customer_needs,
    recommended_channels, rationale, source
  )
  SELECT
    v_business_id,
    s.name,
    coalesce(s.description, ''),
    coalesce(s.customer_needs, ''),
    coalesce(s.recommended_channels, '{}'::text[]),
    coalesce(s.rationale, ''),
    coalesce(s.source, 'fallback_template')
  FROM jsonb_to_recordset(
    coalesce(p_bundle -> 'segments', '[]'::jsonb)
  ) AS s(
    name text,
    description text,
    customer_needs text,
    recommended_channels text[],
    rationale text,
    source text
  )
  WHERE s.name IS NOT NULL AND btrim(s.name) <> '';

  -- 2e. Generated content
  INSERT INTO public.generated_contents (
    business_id, campaign_id, platform, content_type, language,
    content_body, call_to_action, hashtags, generation_source
  )
  SELECT
    v_business_id,
    v_campaign_id,
    c.platform,
    c.content_type,
    c.language,
    c.content_body,
    coalesce(c.call_to_action, ''),
    coalesce(c.hashtags, '{}'::text[]),
    coalesce(c.generation_source, 'fallback_template')
  FROM jsonb_to_recordset(
    coalesce(p_bundle -> 'contents', '[]'::jsonb)
  ) AS c(
    platform text,
    content_type text,
    language text,
    content_body text,
    call_to_action text,
    hashtags text[],
    generation_source text
  )
  WHERE c.platform IS NOT NULL
    AND c.content_type IS NOT NULL
    AND c.language IS NOT NULL
    AND c.content_body IS NOT NULL
    AND btrim(c.content_body) <> '';

  SELECT to_jsonb(c) INTO v_campaign
  FROM public.campaigns c
  WHERE c.id = v_campaign_id;

  RETURN jsonb_build_object(
    'campaign', v_campaign,
    'product_ids', to_jsonb(v_product_ids),
    'activities', coalesce(
      (
        SELECT jsonb_agg(to_jsonb(a) ORDER BY a.scheduled_date, a.created_at)
        FROM public.campaign_activities a
        WHERE a.campaign_id = v_campaign_id
      ),
      '[]'::jsonb
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_campaign_bundle(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_campaign_bundle(jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_campaign_bundle(jsonb) TO authenticated;

-- Keep ownership helpers non-executable by anonymous callers.
REVOKE ALL ON FUNCTION public.is_business_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_campaign_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_campaign_owner(uuid) TO authenticated;

-- Refresh PostgREST's function/schema cache.
NOTIFY pgrst, 'reload schema';
