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
