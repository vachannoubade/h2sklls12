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

