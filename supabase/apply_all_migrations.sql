-- MarketMate AI: Combined Idempotent Migration Script (0001 through 0004)
-- Generated directly from supabase/migrations/0001..0004.

-- ==================== 0001_initial_schema.sql ====================
-- MarketMate AI - Initial Schema Migration (Stage 00)
-- PostgreSQL / Supabase compatible.
-- Financial values are stored in integer paise (1 INR = 100 paise).
-- Discount percentages are stored in integer basis points (100 bps = 1.00%).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Businesses
CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  industry text NOT NULL CHECK (char_length(trim(industry)) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  target_geography text NOT NULL DEFAULT '',
  business_goal text NOT NULL DEFAULT '',
  marketing_budget_paise bigint NOT NULL DEFAULT 0 CHECK (marketing_budget_paise >= 0),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_businesses_owner_id ON public.businesses(owner_id);

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Products
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  selling_price_paise bigint NOT NULL CHECK (selling_price_paise >= 0),
  variable_cost_paise bigint NOT NULL CHECK (variable_cost_paise >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_products_business_id ON public.products(business_id);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Customer Segments
-- AI-generated segments are explicitly marked as inferred potential audiences,
-- never verified customer research.
CREATE TABLE IF NOT EXISTS public.customer_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  customer_needs text NOT NULL DEFAULT '',
  recommended_channels text[] NOT NULL DEFAULT '{}',
  rationale text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'ai_inferred'
    CHECK (source IN ('ai_inferred', 'user_provided', 'fallback_template')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_segments_business_id ON public.customer_segments(business_id);

-- 4. Campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 140),
  objective text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  budget_paise bigint NOT NULL DEFAULT 0 CHECK (budget_paise >= 0),
  target_audience text NOT NULL DEFAULT '',
  selected_channels text[] NOT NULL DEFAULT '{}',
  strategy text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'planned', 'active', 'completed', 'archived')),
  generation_source text NOT NULL DEFAULT 'user_created'
    CHECK (generation_source IN ('user_created', 'ai_generated', 'fallback_template')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_campaigns_date_range CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  ),
  UNIQUE (id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_campaigns_business_id ON public.campaigns(business_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_business_status ON public.campaigns(business_id, status);

DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Campaign Products (enforces same-business integrity via composite FKs)
CREATE TABLE IF NOT EXISTS public.campaign_products (
  campaign_id uuid NOT NULL,
  product_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  PRIMARY KEY (campaign_id, product_id),
  CONSTRAINT fk_campaign_products_campaign
    FOREIGN KEY (campaign_id, business_id) REFERENCES public.campaigns(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_campaign_products_product
    FOREIGN KEY (product_id, business_id) REFERENCES public.products(id, business_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_campaign_products_product_id ON public.campaign_products(product_id);
CREATE INDEX IF NOT EXISTS idx_campaign_products_business_id ON public.campaign_products(business_id);

-- 6. Campaign Activities
CREATE TABLE IF NOT EXISTS public.campaign_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  scheduled_date date NOT NULL,
  platform text NOT NULL CHECK (char_length(trim(platform)) BETWEEN 1 AND 50),
  activity_type text NOT NULL CHECK (char_length(trim(activity_type)) BETWEEN 1 AND 60),
  description text NOT NULL DEFAULT '',
  completion_status text NOT NULL DEFAULT 'pending'
    CHECK (completion_status IN ('pending', 'in_progress', 'completed', 'skipped')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_campaign_activities_campaign_date
  ON public.campaign_activities(campaign_id, scheduled_date);

-- 7. Generated Contents
CREATE TABLE IF NOT EXISTS public.generated_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  campaign_id uuid NULL,
  platform text NOT NULL CHECK (char_length(trim(platform)) BETWEEN 1 AND 50),
  content_type text NOT NULL CHECK (char_length(trim(content_type)) BETWEEN 1 AND 60),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'mr')),
  content_body text NOT NULL CHECK (char_length(trim(content_body)) > 0),
  call_to_action text NOT NULL DEFAULT '',
  hashtags text[] NOT NULL DEFAULT '{}',
  generation_source text NOT NULL DEFAULT 'ai_generated'
    CHECK (generation_source IN ('ai_generated', 'fallback_template', 'user_edited')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_generated_contents_campaign_same_business
    FOREIGN KEY (campaign_id, business_id)
    REFERENCES public.campaigns(id, business_id)
    ON DELETE SET NULL (campaign_id)
);

CREATE INDEX IF NOT EXISTS idx_generated_contents_business_id ON public.generated_contents(business_id);
CREATE INDEX IF NOT EXISTS idx_generated_contents_campaign_id ON public.generated_contents(campaign_id);

-- 8. Offers (deterministic profit-aware snapshots; same-business integrity enforced)
CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  product_id uuid NOT NULL,
  offer_type text NOT NULL CHECK (char_length(trim(offer_type)) BETWEEN 1 AND 60),
  original_price_paise bigint NOT NULL CHECK (original_price_paise >= 0),
  cost_snapshot_paise bigint NOT NULL CHECK (cost_snapshot_paise >= 0),
  discount_basis_points integer NOT NULL CHECK (discount_basis_points BETWEEN 0 AND 10000),
  final_price_paise bigint NOT NULL CHECK (final_price_paise >= 0),
  gross_profit_paise bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_offers_campaign_same_business
    FOREIGN KEY (campaign_id, business_id) REFERENCES public.campaigns(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_offers_product_same_business
    FOREIGN KEY (product_id, business_id) REFERENCES public.products(id, business_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_offers_campaign_id ON public.offers(campaign_id);
CREATE INDEX IF NOT EXISTS idx_offers_product_id ON public.offers(product_id);
CREATE INDEX IF NOT EXISTS idx_offers_business_id ON public.offers(business_id);

-- 9. Performance Records (one record per campaign + date + platform)
CREATE TABLE IF NOT EXISTS public.performance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  date date NOT NULL,
  platform text NOT NULL CHECK (char_length(trim(platform)) BETWEEN 1 AND 50),
  reach integer NOT NULL DEFAULT 0 CHECK (reach >= 0),
  impressions integer NULL CHECK (impressions IS NULL OR impressions >= 0),
  engagements integer NOT NULL DEFAULT 0 CHECK (engagements >= 0),
  clicks integer NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  conversions integer NOT NULL DEFAULT 0 CHECK (conversions >= 0),
  spend_paise bigint NOT NULL DEFAULT 0 CHECK (spend_paise >= 0),
  attributed_revenue_paise bigint NOT NULL DEFAULT 0 CHECK (attributed_revenue_paise >= 0),
  data_source text NOT NULL DEFAULT 'manual'
    CHECK (data_source IN ('manual', 'csv_import', 'demo')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_performance_records_campaign_date_platform
    UNIQUE (campaign_id, date, platform)
);

CREATE INDEX IF NOT EXISTS idx_performance_records_campaign_date
  ON public.performance_records(campaign_id, date);

DROP TRIGGER IF EXISTS trg_performance_records_updated_at ON public.performance_records;
CREATE TRIGGER trg_performance_records_updated_at
  BEFORE UPDATE ON public.performance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Recommendations
CREATE TABLE IF NOT EXISTS public.recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  supporting_metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  observation text NOT NULL CHECK (char_length(trim(observation)) > 0),
  suggested_action text NOT NULL CHECK (char_length(trim(suggested_action)) > 0),
  rationale text NOT NULL CHECK (char_length(trim(rationale)) > 0),
  limitations text NOT NULL DEFAULT '',
  generation_source text NOT NULL DEFAULT 'rule_based'
    CHECK (generation_source IN ('ai_generated', 'rule_based', 'fallback_template')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recommendations_campaign_id ON public.recommendations(campaign_id);


-- ==================== 0002_rls_and_grants.sql ====================
-- MarketMate AI - Row Level Security & Data API Grants (Stage 00)
-- Enforces strict business ownership for SELECT, INSERT, UPDATE, and DELETE.
-- Never disable RLS to resolve application errors.

-- 1. Ownership helper predicates (invoker security; respects RLS)
CREATE OR REPLACE FUNCTION public.is_business_owner(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = target_business_id
      AND b.owner_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_campaign_owner(target_campaign_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.campaigns c
    INNER JOIN public.businesses b ON b.id = c.business_id
    WHERE c.id = target_campaign_id
      AND b.owner_id = (SELECT auth.uid())
  );
$$;

-- 2. Explicit Data API grants (separate from RLS)
REVOKE ALL ON TABLE
  public.businesses,
  public.products,
  public.customer_segments,
  public.campaigns,
  public.campaign_products,
  public.campaign_activities,
  public.generated_contents,
  public.offers,
  public.performance_records,
  public.recommendations
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_business_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_campaign_owner(uuid) TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.businesses,
  public.products,
  public.customer_segments,
  public.campaigns,
  public.campaign_products,
  public.campaign_activities,
  public.generated_contents,
  public.offers,
  public.performance_records,
  public.recommendations
TO authenticated;

-- 3. Enable RLS on every application table
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;

-- 4. Policies: businesses
DROP POLICY IF EXISTS businesses_select_own ON public.businesses;
CREATE POLICY businesses_select_own ON public.businesses
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS businesses_insert_own ON public.businesses;
CREATE POLICY businesses_insert_own ON public.businesses
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS businesses_update_own ON public.businesses;
CREATE POLICY businesses_update_own ON public.businesses
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS businesses_delete_own ON public.businesses;
CREATE POLICY businesses_delete_own ON public.businesses
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

-- 5. Policies: products
DROP POLICY IF EXISTS products_select_own ON public.products;
CREATE POLICY products_select_own ON public.products
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS products_insert_own ON public.products;
CREATE POLICY products_insert_own ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS products_update_own ON public.products;
CREATE POLICY products_update_own ON public.products
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS products_delete_own ON public.products;
CREATE POLICY products_delete_own ON public.products
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 6. Policies: customer_segments
DROP POLICY IF EXISTS customer_segments_select_own ON public.customer_segments;
CREATE POLICY customer_segments_select_own ON public.customer_segments
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS customer_segments_insert_own ON public.customer_segments;
CREATE POLICY customer_segments_insert_own ON public.customer_segments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS customer_segments_update_own ON public.customer_segments;
CREATE POLICY customer_segments_update_own ON public.customer_segments
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS customer_segments_delete_own ON public.customer_segments;
CREATE POLICY customer_segments_delete_own ON public.customer_segments
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 7. Policies: campaigns
DROP POLICY IF EXISTS campaigns_select_own ON public.campaigns;
CREATE POLICY campaigns_select_own ON public.campaigns
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaigns_insert_own ON public.campaigns;
CREATE POLICY campaigns_insert_own ON public.campaigns
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaigns_update_own ON public.campaigns;
CREATE POLICY campaigns_update_own ON public.campaigns
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaigns_delete_own ON public.campaigns;
CREATE POLICY campaigns_delete_own ON public.campaigns
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 8. Policies: campaign_products
DROP POLICY IF EXISTS campaign_products_select_own ON public.campaign_products;
CREATE POLICY campaign_products_select_own ON public.campaign_products
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_products_insert_own ON public.campaign_products;
CREATE POLICY campaign_products_insert_own ON public.campaign_products
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_products_update_own ON public.campaign_products;
CREATE POLICY campaign_products_update_own ON public.campaign_products
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_products_delete_own ON public.campaign_products;
CREATE POLICY campaign_products_delete_own ON public.campaign_products
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 9. Policies: campaign_activities
DROP POLICY IF EXISTS campaign_activities_select_own ON public.campaign_activities;
CREATE POLICY campaign_activities_select_own ON public.campaign_activities
  FOR SELECT TO authenticated
  USING (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS campaign_activities_insert_own ON public.campaign_activities;
CREATE POLICY campaign_activities_insert_own ON public.campaign_activities
  FOR INSERT TO authenticated
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS campaign_activities_update_own ON public.campaign_activities;
CREATE POLICY campaign_activities_update_own ON public.campaign_activities
  FOR UPDATE TO authenticated
  USING (public.is_campaign_owner(campaign_id))
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS campaign_activities_delete_own ON public.campaign_activities;
CREATE POLICY campaign_activities_delete_own ON public.campaign_activities
  FOR DELETE TO authenticated
  USING (public.is_campaign_owner(campaign_id));

-- 10. Policies: generated_contents
DROP POLICY IF EXISTS generated_contents_select_own ON public.generated_contents;
CREATE POLICY generated_contents_select_own ON public.generated_contents
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS generated_contents_insert_own ON public.generated_contents;
CREATE POLICY generated_contents_insert_own ON public.generated_contents
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS generated_contents_update_own ON public.generated_contents;
CREATE POLICY generated_contents_update_own ON public.generated_contents
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS generated_contents_delete_own ON public.generated_contents;
CREATE POLICY generated_contents_delete_own ON public.generated_contents
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 11. Policies: offers
DROP POLICY IF EXISTS offers_select_own ON public.offers;
CREATE POLICY offers_select_own ON public.offers
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS offers_insert_own ON public.offers;
CREATE POLICY offers_insert_own ON public.offers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS offers_update_own ON public.offers;
CREATE POLICY offers_update_own ON public.offers
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS offers_delete_own ON public.offers;
CREATE POLICY offers_delete_own ON public.offers
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 12. Policies: performance_records
DROP POLICY IF EXISTS performance_records_select_own ON public.performance_records;
CREATE POLICY performance_records_select_own ON public.performance_records
  FOR SELECT TO authenticated
  USING (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS performance_records_insert_own ON public.performance_records;
CREATE POLICY performance_records_insert_own ON public.performance_records
  FOR INSERT TO authenticated
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS performance_records_update_own ON public.performance_records;
CREATE POLICY performance_records_update_own ON public.performance_records
  FOR UPDATE TO authenticated
  USING (public.is_campaign_owner(campaign_id))
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS performance_records_delete_own ON public.performance_records;
CREATE POLICY performance_records_delete_own ON public.performance_records
  FOR DELETE TO authenticated
  USING (public.is_campaign_owner(campaign_id));

-- 13. Policies: recommendations
DROP POLICY IF EXISTS recommendations_select_own ON public.recommendations;
CREATE POLICY recommendations_select_own ON public.recommendations
  FOR SELECT TO authenticated
  USING (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS recommendations_insert_own ON public.recommendations;
CREATE POLICY recommendations_insert_own ON public.recommendations
  FOR INSERT TO authenticated
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS recommendations_update_own ON public.recommendations;
CREATE POLICY recommendations_update_own ON public.recommendations
  FOR UPDATE TO authenticated
  USING (public.is_campaign_owner(campaign_id))
  WITH CHECK (public.is_campaign_owner(campaign_id));

DROP POLICY IF EXISTS recommendations_delete_own ON public.recommendations;
CREATE POLICY recommendations_delete_own ON public.recommendations
  FOR DELETE TO authenticated
  USING (public.is_campaign_owner(campaign_id));

-- Refresh PostgREST schema cache immediately after applying grants & policies
NOTIFY pgrst, 'reload schema';



-- ==================== 0003_atomic_campaign_bundle.sql ====================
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


-- ==================== 0004_live_marketing_tracking.sql ====================
-- MarketMate AI - Migration 0004: First-Party Live Marketing Tracking & Indexes
-- Adds:
--   1. public.campaign_links       (unique tracking links + public promo page configuration)
--   2. public.campaign_events      (privacy-safe first-party page visits, CTA clicks, inquiries)
--   3. public.campaign_redemptions (owner-confirmed completed purchases, distinct from clicks)
--   4. Composite performance indexes on analytics and tracking tables
--   5. Safe public SECURITY DEFINER RPCs:
--      - public.get_public_promo_page(p_slug text)
--      - public.record_public_campaign_event(p_slug text, p_event_type text, p_dedupe_hash text, p_referrer_domain text)
--   6. Updates public.marketmate_schema_status() to schema_version '0004' (13 tables)
--
-- Apply after 0001_initial_schema.sql, 0002_rls_and_grants.sql, and 0003_atomic_campaign_bundle.sql.
-- Never disable RLS. Never grant direct anon table access.

-- 1. Campaign Tracking Links
CREATE TABLE IF NOT EXISTS public.campaign_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  offer_id uuid NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{3,47}$'),
  channel text NOT NULL CHECK (char_length(trim(channel)) BETWEEN 1 AND 50),
  headline text NOT NULL CHECK (char_length(trim(headline)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  cta_label text NOT NULL DEFAULT 'Message on WhatsApp' CHECK (char_length(trim(cta_label)) BETWEEN 1 AND 60),
  cta_type text NOT NULL DEFAULT 'whatsapp' CHECK (cta_type IN ('whatsapp', 'call', 'visit', 'website')),
  destination_url text NOT NULL DEFAULT '' CHECK (
    destination_url = ''
    OR destination_url ~* '^https://'
    OR destination_url ~* '^tel:\+?[0-9\-\s]{7,20}$'
  ),
  promo_code text NOT NULL DEFAULT '' CHECK (char_length(promo_code) <= 32),
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_campaign_links_campaign_same_business
    FOREIGN KEY (campaign_id, business_id) REFERENCES public.campaigns(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_campaign_links_offer
    FOREIGN KEY (offer_id) REFERENCES public.offers(id) ON DELETE SET NULL,
  UNIQUE (id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_links_business_campaign
  ON public.campaign_links(business_id, campaign_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_campaign_links_updated_at ON public.campaign_links;
CREATE TRIGGER trg_campaign_links_updated_at
  BEFORE UPDATE ON public.campaign_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. First-Party Campaign Events (Visits, CTA Clicks, Inquiry Intents — zero raw PII)
CREATE TABLE IF NOT EXISTS public.campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL,
  campaign_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('page_visit', 'cta_click', 'inquiry_intent')),
  dedupe_hash text NOT NULL CHECK (char_length(dedupe_hash) BETWEEN 16 AND 128),
  referrer_domain text NOT NULL DEFAULT '' CHECK (char_length(referrer_domain) <= 120),
  data_source text NOT NULL DEFAULT 'tracked' CHECK (data_source IN ('tracked', 'demo')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_campaign_events_link_same_business
    FOREIGN KEY (link_id, business_id) REFERENCES public.campaign_links(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_campaign_events_campaign_same_business
    FOREIGN KEY (campaign_id, business_id) REFERENCES public.campaigns(id, business_id) ON DELETE CASCADE,
  CONSTRAINT uq_campaign_events_dedupe
    UNIQUE (link_id, event_type, dedupe_hash)
);

CREATE INDEX IF NOT EXISTS idx_campaign_events_business_campaign_time
  ON public.campaign_events(business_id, campaign_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_campaign_events_link_type
  ON public.campaign_events(link_id, event_type);

-- 3. Owner-Confirmed Redemptions / Completed Purchases (explicitly separate from CTA clicks)
CREATE TABLE IF NOT EXISTS public.campaign_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  link_id uuid NULL,
  product_id uuid NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 10000),
  sale_amount_paise bigint NOT NULL CHECK (sale_amount_paise >= 0),
  unit_cost_snapshot_paise bigint NOT NULL DEFAULT 0 CHECK (unit_cost_snapshot_paise >= 0),
  redemption_code text NOT NULL DEFAULT '' CHECK (char_length(redemption_code) <= 40),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 300),
  data_source text NOT NULL DEFAULT 'tracked' CHECK (data_source IN ('tracked', 'manual', 'demo')),
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_campaign_redemptions_campaign_same_business
    FOREIGN KEY (campaign_id, business_id) REFERENCES public.campaigns(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_campaign_redemptions_link_same_business
    FOREIGN KEY (link_id, business_id) REFERENCES public.campaign_links(id, business_id) ON DELETE SET NULL (link_id),
  CONSTRAINT fk_campaign_redemptions_product_same_business
    FOREIGN KEY (product_id, business_id) REFERENCES public.products(id, business_id) ON DELETE SET NULL (product_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_redemptions_business_campaign
  ON public.campaign_redemptions(business_id, campaign_id, redeemed_at DESC);

-- 4. Additional composite analytics performance index
CREATE INDEX IF NOT EXISTS idx_performance_records_campaign_source_date
  ON public.performance_records(campaign_id, data_source, date DESC);

-- 5. Grants & strict Row Level Security (anon has ZERO direct table access)
REVOKE ALL ON TABLE
  public.campaign_links,
  public.campaign_events,
  public.campaign_redemptions
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.campaign_links,
  public.campaign_redemptions
TO authenticated;

-- Authenticated owners can read/delete their own tracked events; public writes happen only via RPC
GRANT SELECT, DELETE ON TABLE public.campaign_events TO authenticated;

ALTER TABLE public.campaign_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS campaign_links_select_own ON public.campaign_links;
CREATE POLICY campaign_links_select_own ON public.campaign_links
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_links_insert_own ON public.campaign_links;
CREATE POLICY campaign_links_insert_own ON public.campaign_links
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_links_update_own ON public.campaign_links;
CREATE POLICY campaign_links_update_own ON public.campaign_links
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_links_delete_own ON public.campaign_links;
CREATE POLICY campaign_links_delete_own ON public.campaign_links
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_events_select_own ON public.campaign_events;
CREATE POLICY campaign_events_select_own ON public.campaign_events
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_events_delete_own ON public.campaign_events;
CREATE POLICY campaign_events_delete_own ON public.campaign_events
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_redemptions_select_own ON public.campaign_redemptions;
CREATE POLICY campaign_redemptions_select_own ON public.campaign_redemptions
  FOR SELECT TO authenticated
  USING (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_redemptions_insert_own ON public.campaign_redemptions;
CREATE POLICY campaign_redemptions_insert_own ON public.campaign_redemptions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_redemptions_update_own ON public.campaign_redemptions;
CREATE POLICY campaign_redemptions_update_own ON public.campaign_redemptions
  FOR UPDATE TO authenticated
  USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS campaign_redemptions_delete_own ON public.campaign_redemptions;
CREATE POLICY campaign_redemptions_delete_own ON public.campaign_redemptions
  FOR DELETE TO authenticated
  USING (public.is_business_owner(business_id));

-- 6. Safe Public Promotional Landing Page Lookup (exposes ZERO private costs/budgets/owner data)
CREATE OR REPLACE FUNCTION public.get_public_promo_page(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT jsonb_build_object(
    'slug', cl.slug,
    'channel', cl.channel,
    'headline', cl.headline,
    'description', cl.description,
    'cta_label', cl.cta_label,
    'cta_type', cl.cta_type,
    'destination_url', cl.destination_url,
    'promo_code', cl.promo_code,
    'expires_at', cl.expires_at,
    'business_name', b.name,
    'business_industry', b.industry,
    'business_location', b.location,
    'campaign_name', c.name,
    'offer', CASE
      WHEN o.id IS NOT NULL THEN jsonb_build_object(
        'offer_type', o.offer_type,
        'original_price_paise', o.original_price_paise,
        'discount_basis_points', o.discount_basis_points,
        'final_price_paise', o.final_price_paise,
        'product_name', coalesce(p.name, '')
      )
      ELSE NULL
    END
  )
  FROM public.campaign_links cl
  INNER JOIN public.businesses b ON b.id = cl.business_id
  INNER JOIN public.campaigns c ON c.id = cl.campaign_id AND c.business_id = cl.business_id
  LEFT JOIN public.offers o ON o.id = cl.offer_id AND o.business_id = cl.business_id
  LEFT JOIN public.products p ON p.id = o.product_id AND p.business_id = cl.business_id
  WHERE cl.slug = lower(trim(coalesce(p_slug, '')))
    AND cl.is_active = true
    AND (cl.expires_at IS NULL OR cl.expires_at > now())
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_promo_page(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_promo_page(text) TO anon, authenticated;

-- 7. Safe Public First-Party Event Ingestion (deduped at DB level; never records confirmed sales)
CREATE OR REPLACE FUNCTION public.record_public_campaign_event(
  p_slug text,
  p_event_type text,
  p_dedupe_hash text,
  p_referrer_domain text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_link RECORD;
  v_inserted_id uuid;
BEGIN
  IF p_event_type NOT IN ('page_visit', 'cta_click', 'inquiry_intent') THEN
    RAISE EXCEPTION 'Unsupported public event type.' USING ERRCODE = '22023';
  END IF;

  IF p_dedupe_hash IS NULL OR char_length(trim(p_dedupe_hash)) < 16 OR char_length(trim(p_dedupe_hash)) > 128 THEN
    RAISE EXCEPTION 'Invalid event deduplication token.' USING ERRCODE = '22023';
  END IF;

  SELECT cl.id, cl.campaign_id, cl.business_id
  INTO v_link
  FROM public.campaign_links cl
  WHERE cl.slug = lower(trim(coalesce(p_slug, '')))
    AND cl.is_active = true
    AND (cl.expires_at IS NULL OR cl.expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Promotional link not found or expired.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.campaign_events (
    link_id,
    campaign_id,
    business_id,
    event_type,
    dedupe_hash,
    referrer_domain,
    data_source
  )
  VALUES (
    v_link.id,
    v_link.campaign_id,
    v_link.business_id,
    p_event_type,
    trim(p_dedupe_hash),
    left(trim(coalesce(p_referrer_domain, '')), 120),
    'tracked'
  )
  ON CONFLICT (link_id, event_type, dedupe_hash) DO NOTHING
  RETURNING id INTO v_inserted_id;

  RETURN jsonb_build_object(
    'recorded', v_inserted_id IS NOT NULL,
    'deduplicated', v_inserted_id IS NULL,
    'event_type', p_event_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_public_campaign_event(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_public_campaign_event(text, text, text, text) TO anon, authenticated;

-- 8. Update Schema Readiness Probe to Version 0004 (13 tables)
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
      ('recommendations'),
      ('campaign_links'),
      ('campaign_events'),
      ('campaign_redemptions')
  )
  SELECT jsonb_build_object(
    'schema_version', '0004',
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

REVOKE ALL ON FUNCTION public.marketmate_schema_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketmate_schema_status() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
