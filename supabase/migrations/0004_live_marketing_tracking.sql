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
