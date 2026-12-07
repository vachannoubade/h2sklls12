export interface ResponseMeta {
  request_id: string;
  timestamp: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta: ResponseMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  ok: false;
  error: ApiErrorBody;
  meta: ResponseMeta;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorResponse;

export interface SupabaseHealthStatus {
  configured: boolean;
  auth_verification_mode: "jwks_asymmetric" | "hs256_secret" | "unconfigured" | "redacted";
  live_connectivity: "connected" | "unconfigured" | "unreachable" | "invalid_credentials";
  schema_status:
    | "unconfigured"
    | "unknown"
    | "unverified"
    | "unavailable"
    | "incomplete"
    | "ready";
  schema_ready?: boolean | null;
  schema_version?: string | null;
  authenticated_crud: "unconfigured" | "unverified" | "verified" | "failed";
  detail: string;
}

export interface AIHealthStatus {
  configured: boolean;
  provider: string;
  model: string;
  mode: "live_verified" | "configured_unverified" | "fallback_only";
  detail: string;
}

export interface HealthPayload {
  status: "ok" | "degraded";
  readiness: "ready" | "degraded" | "blocked";
  readiness_reasons: string[];
  service: string;
  version: string;
  environment: string;
  stage: string;
  python_version: string | null;
  uptime_seconds: number;
  supabase: SupabaseHealthStatus;
  ai: AIHealthStatus;
}

export interface AuthenticatedUserDTO {
  user_id: string;
  email: string | null;
  role: string;
}

export type SupportedLanguage = "en" | "hi" | "mr";
export type CampaignStatus = "draft" | "planned" | "active" | "completed" | "archived";
export type ContentType = "instagram_caption" | "whatsapp_message" | "reel_hook";

export interface BusinessRecord {
  id: string;
  owner_id: string;
  name: string;
  industry: string;
  description: string;
  location: string;
  target_geography: string;
  business_goal: string;
  marketing_budget_paise: number;
  preferred_language: SupportedLanguage;
  created_at: string;
  updated_at: string;
}

export interface BusinessCreatePayload {
  name: string;
  industry: string;
  description: string;
  location: string;
  target_geography: string;
  business_goal: string;
  marketing_budget_paise: number;
  preferred_language: SupportedLanguage;
}

export type BusinessUpdatePayload = Partial<BusinessCreatePayload>;

export interface ProductRecord {
  id: string;
  business_id: string;
  name: string;
  description: string;
  category: string;
  selling_price_paise: number;
  variable_cost_paise: number;
  is_active: boolean;
  unit_gross_profit_paise: number;
  unit_gross_margin_pct: number | null;
  created_at: string;
  updated_at: string;
}

export interface ProductCreatePayload {
  business_id: string;
  name: string;
  description: string;
  category: string;
  selling_price_paise: number;
  variable_cost_paise: number;
  is_active: boolean;
}

export type ProductUpdatePayload = Partial<Omit<ProductCreatePayload, "business_id">>;

export interface GeneratedSegmentDraft {
  name: string;
  description: string;
  customer_needs: string;
  recommended_channels: string[];
  rationale: string;
}

export interface GeneratedActivityDraft {
  day_offset: number;
  scheduled_date: string;
  platform: string;
  activity_type: string;
  description: string;
}

export interface GeneratedContentDraft {
  platform: string;
  content_type: ContentType;
  language: SupportedLanguage;
  content_body: string;
  call_to_action: string;
  hashtags: string[];
}

export interface CampaignGeneratePayload {
  business_id: string;
  campaign_name: string;
  product_ids: string[];
  objective: string;
  budget_paise: number;
  duration_days: number;
  start_date?: string;
  preferred_platforms: string[];
  language: SupportedLanguage;
}

export interface CampaignPlanPreview {
  campaign_name: string;
  objective: string;
  budget_paise: number;
  duration_days: number;
  start_date: string;
  end_date: string;
  selected_channels: string[];
  target_audience_summary: string;
  strategy: string;
  marketing_rationale: string;
  segments: GeneratedSegmentDraft[];
  activities: GeneratedActivityDraft[];
  contents: GeneratedContentDraft[];
  generation_source: "ai_generated" | "fallback_template";
  source_detail: string;
}

export interface CampaignSavePayload {
  business_id: string;
  product_ids: string[];
  name: string;
  objective: string;
  start_date: string;
  end_date: string;
  budget_paise: number;
  target_audience: string;
  selected_channels: string[];
  strategy: string;
  status: CampaignStatus;
  generation_source: "user_created" | "ai_generated" | "fallback_template";
  segments: GeneratedSegmentDraft[];
  activities: GeneratedActivityDraft[];
  contents: GeneratedContentDraft[];
}

export interface CampaignActivityRecord {
  id: string;
  campaign_id: string;
  scheduled_date: string;
  platform: string;
  activity_type: string;
  description: string;
  completion_status: "pending" | "in_progress" | "completed" | "skipped";
  created_at: string;
}

export interface CampaignRecord {
  id: string;
  business_id: string;
  name: string;
  objective: string;
  start_date: string | null;
  end_date: string | null;
  budget_paise: number;
  target_audience: string;
  selected_channels: string[];
  strategy: string;
  status: CampaignStatus;
  generation_source: "user_created" | "ai_generated" | "fallback_template";
  product_ids: string[];
  activities: CampaignActivityRecord[];
  created_at: string;
  updated_at: string;
}

export interface CustomerSegmentRecord {
  id: string;
  business_id: string;
  name: string;
  description: string;
  customer_needs: string;
  recommended_channels: string[];
  rationale: string;
  source: "ai_inferred" | "user_provided" | "fallback_template";
  created_at: string;
}

export interface ContentGeneratePayload {
  business_id: string;
  campaign_id?: string | null;
  product_ids: string[];
  platform: "Instagram" | "WhatsApp" | "Facebook";
  content_type: ContentType;
  language: SupportedLanguage;
  custom_focus: string;
}

export interface ContentPreviewResponse {
  draft: GeneratedContentDraft;
  generation_source: "ai_generated" | "fallback_template";
  source_detail: string;
}

export interface ContentSavePayload {
  business_id: string;
  campaign_id?: string | null;
  platform: string;
  content_type: ContentType;
  language: SupportedLanguage;
  content_body: string;
  call_to_action: string;
  hashtags: string[];
  generation_source: "ai_generated" | "fallback_template" | "user_edited";
}

export interface GeneratedContentRecord {
  id: string;
  business_id: string;
  campaign_id: string | null;
  platform: string;
  content_type: string;
  language: SupportedLanguage;
  content_body: string;
  call_to_action: string;
  hashtags: string[];
  generation_source: "ai_generated" | "fallback_template" | "user_edited";
  created_at: string;
}

export interface OfferSuggestionItem {
  offer_type: string;
  title: string;
  discount_basis_points: number;
  final_price_paise: number;
  gross_profit_paise: number;
  gross_margin_pct: number | null;
  headline: string;
  rationale: string;
}

export interface OfferSimulationResponse {
  product_id: string;
  product_name: string;
  original_price_paise: number;
  variable_cost_paise: number;
  current_gross_profit_paise: number;
  current_gross_margin_pct: number | null;
  discount_basis_points: number;
  discount_pct: number;
  target_min_margin_basis_points: number;
  target_min_margin_pct: number;
  final_price_paise: number;
  gross_profit_after_discount_paise: number;
  gross_margin_after_discount_pct: number | null;
  max_breakeven_discount_basis_points: number;
  max_breakeven_discount_pct: number;
  min_safe_offer_price_paise: number | null;
  max_safe_discount_basis_points: number | null;
  max_safe_discount_pct: number | null;
  safety_status: "safe" | "below_target_margin" | "loss_making" | "invalid_pricing";
  is_safe_to_save: boolean;
  warning_message: string | null;
  scope_disclaimer: string;
  suggestions: OfferSuggestionItem[];
}

export interface OfferSavePayload {
  business_id: string;
  campaign_id: string;
  product_id: string;
  offer_type:
    | "percentage_discount"
    | "fixed_price_offer"
    | "limited_time_offer"
    | "value_highlight";
  discount_basis_points: number;
  target_min_margin_basis_points: number;
}

export interface OfferRecord {
  id: string;
  business_id: string;
  campaign_id: string;
  product_id: string;
  offer_type: string;
  original_price_paise: number;
  cost_snapshot_paise: number;
  discount_basis_points: number;
  final_price_paise: number;
  gross_profit_paise: number;
  gross_margin_pct: number | null;
  created_at: string;
}

export interface PerformanceCreatePayload {
  campaign_id: string;
  record_date: string;
  platform: string;
  reach: number;
  impressions: number | null;
  engagements: number;
  clicks: number;
  conversions: number;
  spend_paise: number;
  attributed_revenue_paise: number;
  data_source?: "manual" | "csv_import";
}

export type PerformanceUpdatePayload = Partial<
  Omit<PerformanceCreatePayload, "campaign_id" | "record_date" | "platform" | "data_source">
>;

export interface PerformanceRecord {
  id: string;
  campaign_id: string;
  date: string;
  platform: string;
  reach: number;
  impressions: number | null;
  engagements: number;
  clicks: number;
  conversions: number;
  spend_paise: number;
  attributed_revenue_paise: number;
  data_source: "manual" | "csv_import" | "demo";
  created_at: string;
  updated_at: string;
}

export interface AnalyticsKpiSummary {
  record_count: number;
  demo_record_count: number;
  excluded_demo_count: number;
  duplicate_record_count: number;
  included_data_sources: string[];
  total_recorded_reach: number;
  reach_aggregation: "summed_daily_reach";
  unique_reach_available: boolean;
  reach_aggregation_note: string;
  total_impressions: number | null;
  impressions_record_count: number;
  impressions_coverage_pct: number | null;
  ctr_coverage: "complete" | "partial" | "unavailable";
  total_engagements: number;
  total_clicks: number;
  total_conversions: number;
  total_spend_paise: number;
  total_attributed_revenue_paise: number;
  engagement_rate_pct: number | null;
  ctr_pct: number | null;
  conversion_rate_pct: number | null;
  conversion_rate_denominator: string;
  cost_per_conversion_paise: number | null;
  roas: number | null;
}

export interface DailyChartPoint {
  date: string;
  reach: number;
  engagements: number;
  clicks: number;
  conversions: number;
  spend_paise: number;
  attributed_revenue_paise: number;
  spend_inr: number;
  attributed_revenue_inr: number;
}

export interface PlatformChartPoint {
  platform: string;
  reach: number;
  engagements: number;
  clicks: number;
  conversions: number;
  spend_paise: number;
  attributed_revenue_paise: number;
  spend_inr: number;
  attributed_revenue_inr: number;
  cost_per_conversion_paise: number | null;
  roas: number | null;
}

export interface RecommendationItem {
  id?: string | null;
  campaign_id?: string | null;
  priority: "high" | "medium" | "info";
  supporting_metrics: Record<string, unknown>;
  observation: string;
  suggested_action: string;
  rationale: string;
  success_metric?: string;
  limitations: string;
  generation_source: "ai_generated" | "rule_based" | "fallback_template";
  created_at?: string | null;
}

export interface AnalyticsDashboardResponse {
  business_id: string;
  campaign_id: string | null;
  data_scope: "genuine_only" | "include_demo";
  active_products_count: number;
  saved_campaigns_count: number;
  active_campaigns_count: number;
  summary: AnalyticsKpiSummary;
  daily_series: DailyChartPoint[];
  platform_series: PlatformChartPoint[];
  recommendations: RecommendationItem[];
  records: PerformanceRecord[];
}

export interface DemoSeedResponse {
  business_id: string;
  business_name: string;
  campaign_id: string;
  product_ids: string[];
  records_created: number;
  notice: string;
}

export type CtaType = "whatsapp" | "call" | "visit" | "website";
export type PublicEventType = "page_visit" | "cta_click" | "inquiry_intent";

export interface CampaignLinkCreatePayload {
  business_id: string;
  campaign_id: string;
  offer_id?: string | null;
  custom_slug?: string | null;
  channel: string;
  headline: string;
  description: string;
  cta_label: string;
  cta_type: CtaType;
  destination_url: string;
  promo_code: string;
}

export interface CampaignLinkRecord {
  id: string;
  business_id: string;
  campaign_id: string;
  offer_id: string | null;
  slug: string;
  channel: string;
  headline: string;
  description: string;
  cta_label: string;
  cta_type: CtaType;
  destination_url: string;
  promo_code: string;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  page_visits: number;
  cta_clicks: number;
  inquiry_intents: number;
  confirmed_redemptions: number;
  confirmed_revenue_paise: number;
}

export interface RedemptionCreatePayload {
  business_id: string;
  campaign_id: string;
  link_id?: string | null;
  product_id?: string | null;
  quantity: number;
  sale_amount_paise: number;
  unit_cost_snapshot_paise?: number | null;
  redemption_code: string;
  notes: string;
  data_source?: "tracked" | "manual";
}

export interface RedemptionRecord {
  id: string;
  business_id: string;
  campaign_id: string;
  link_id: string | null;
  product_id: string | null;
  quantity: number;
  sale_amount_paise: number;
  unit_cost_snapshot_paise: number;
  redemption_code: string;
  notes: string;
  data_source: "tracked" | "manual" | "demo";
  redeemed_at: string;
  created_at: string;
}

export interface TrackingFunnelSummary {
  business_id: string;
  campaign_id: string | null;
  active_links_count: number;
  page_visits: number;
  cta_clicks: number;
  inquiry_intents: number;
  confirmed_redemptions: number;
  confirmed_units_sold: number;
  confirmed_revenue_paise: number;
  confirmed_variable_cost_paise: number;
  confirmed_contribution_paise: number;
  visit_to_cta_pct: number | null;
  cta_to_redemption_pct: number | null;
  visit_to_redemption_pct: number | null;
  data_scope: "genuine_only" | "include_demo";
  excluded_demo_redemptions: number;
  attribution_disclosure: string;
  links: CampaignLinkRecord[];
  recent_redemptions: RedemptionRecord[];
}

export interface PublicPromoOffer {
  offer_type: string;
  original_price_paise: number;
  discount_basis_points: number;
  final_price_paise: number;
  product_name: string;
}

export interface PublicPromoPage {
  slug: string;
  channel: string;
  headline: string;
  description: string;
  cta_label: string;
  cta_type: CtaType;
  destination_url: string;
  promo_code: string;
  expires_at: string | null;
  business_name: string;
  business_industry: string;
  business_location: string;
  campaign_name: string;
  offer: PublicPromoOffer | null;
  is_demo: boolean;
}

export interface PublicEventRecordResponse {
  recorded: boolean;
  deduplicated: boolean;
  event_type: PublicEventType;
  note: string;
}

export interface CampaignEconomicsPayload {
  product_id?: string | null;
  selling_price_paise?: number | null;
  variable_cost_paise?: number | null;
  discount_basis_points: number;
  ad_spend_paise: number;
  expected_units_sold: number;
}

export interface CampaignEconomicsResponse {
  original_price_paise: number;
  variable_cost_paise: number;
  discount_basis_points: number;
  offer_price_paise: number;
  unit_contribution_paise: number;
  unit_contribution_margin_pct: number | null;
  ad_spend_paise: number;
  expected_units_sold: number;
  gross_revenue_paise: number;
  total_variable_cost_paise: number;
  total_contribution_paise: number;
  net_contribution_profit_paise: number;
  break_even_units: number | null;
  break_even_revenue_paise: number | null;
  contribution_roas: number | null;
  profit_status: "profitable" | "breakeven" | "net_loss" | "unviable_unit_margin";
  explanation: string;
}

export interface AIRecommendationsResponse {
  generation_source: string;
  source_detail: string;
  recommendations: RecommendationItem[];
}

export interface PublicDemoWorkspace {
  is_demo: boolean;
  data_source: "demo";
  notice: string;
  business: {
    id: string;
    name: string;
    industry: string;
    location: string;
    target_geography: string;
    business_goal: string;
    preferred_language: SupportedLanguage;
  };
  products: Array<{
    id: string;
    name: string;
    category: string;
    selling_price_paise: number;
    variable_cost_paise: number;
  }>;
  promo_page: PublicPromoPage;
  sample_funnel: {
    data_source: "demo";
    page_visits: number;
    cta_clicks: number;
    inquiry_intents: number;
    confirmed_redemptions: number;
    confirmed_revenue_paise: number;
    disclosure: string;
  };
  offer_simulation: OfferSimulationResponse;
  campaign_economics: CampaignEconomicsResponse;
  analytics: {
    summary: AnalyticsKpiSummary;
    daily_series: DailyChartPoint[];
    platform_series: PlatformChartPoint[];
    recommendations: RecommendationItem[];
  };
}
