-- MarketMate AI - Post-Migration Verification Query (Read-Only)
-- Run this in the Supabase SQL Editor after executing 0001_initial_schema.sql
-- and 0002_rls_and_grants.sql to verify all 10 tables, RLS flags, policies, and grants.

-- 1. Verify all 10 tables exist and have Row Level Security (rowsecurity = true)
SELECT
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'businesses',
    'products',
    'customer_segments',
    'campaigns',
    'campaign_products',
    'campaign_activities',
    'generated_contents',
    'offers',
    'performance_records',
    'recommendations'
  )
ORDER BY tablename;

-- 2. Verify policy counts per table (expect 4 policies per table = 40 total)
SELECT
  tablename,
  COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- 3. Verify authenticated grants and absence of anon table grants
SELECT
  grantee,
  table_name,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
GROUP BY grantee, table_name
ORDER BY grantee, table_name;
