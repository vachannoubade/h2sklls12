import { apiRequest } from "@/services/apiClient";
import type {
  AIRecommendationsResponse,
  AnalyticsDashboardResponse,
  CampaignEconomicsPayload,
  CampaignEconomicsResponse,
  CampaignGeneratePayload,
  CampaignLinkCreatePayload,
  CampaignLinkRecord,
  CampaignPlanPreview,
  CampaignRecord,
  CampaignSavePayload,
  CampaignStatus,
  ContentGeneratePayload,
  ContentPreviewResponse,
  ContentSavePayload,
  ContentType,
  CustomerSegmentRecord,
  DemoSeedResponse,
  GeneratedContentRecord,
  OfferRecord,
  OfferSavePayload,
  OfferSimulationResponse,
  PerformanceCreatePayload,
  PerformanceRecord,
  PerformanceUpdatePayload,
  PublicDemoWorkspace,
  PublicEventRecordResponse,
  PublicEventType,
  PublicPromoPage,
  RecommendationItem,
  RedemptionCreatePayload,
  RedemptionRecord,
  SupportedLanguage,
  TrackingFunnelSummary,
} from "@/types/api";

export async function generateCampaignPreview(
  token: string,
  payload: CampaignGeneratePayload,
): Promise<CampaignPlanPreview> {
  return apiRequest<CampaignPlanPreview>("/campaigns/generate", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function listCampaigns(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<CampaignRecord[]> {
  return apiRequest<CampaignRecord[]>(`/campaigns?business_id=${businessId}`, {
    token,
    signal,
  });
}

export async function saveCampaign(
  token: string,
  payload: CampaignSavePayload,
): Promise<CampaignRecord> {
  return apiRequest<CampaignRecord>("/campaigns", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateCampaign(
  token: string,
  campaignId: string,
  payload: {
    name?: string;
    objective?: string;
    budget_paise?: number;
    status?: CampaignStatus;
    strategy?: string;
  },
): Promise<CampaignRecord> {
  return apiRequest<CampaignRecord>(`/campaigns/${campaignId}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function listCustomerSegments(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<CustomerSegmentRecord[]> {
  return apiRequest<CustomerSegmentRecord[]>(
    `/customer-segments?business_id=${businessId}`,
    { token, signal },
  );
}

export async function generateContentPreview(
  token: string,
  payload: ContentGeneratePayload,
): Promise<ContentPreviewResponse> {
  return apiRequest<ContentPreviewResponse>("/contents/generate", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function listSavedContents(
  token: string,
  businessId: string,
  campaignId?: string,
  signal?: AbortSignal,
): Promise<GeneratedContentRecord[]> {
  const params = new URLSearchParams({ business_id: businessId });
  if (campaignId) params.set("campaign_id", campaignId);
  return apiRequest<GeneratedContentRecord[]>(`/contents?${params.toString()}`, {
    token,
    signal,
  });
}

export async function saveContentItem(
  token: string,
  payload: ContentSavePayload,
): Promise<GeneratedContentRecord> {
  return apiRequest<GeneratedContentRecord>("/contents", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function simulateSmartOffer(
  token: string,
  payload: {
    product_id: string;
    discount_basis_points: number;
    target_min_margin_basis_points: number;
  },
  signal?: AbortSignal,
): Promise<OfferSimulationResponse> {
  return apiRequest<OfferSimulationResponse>("/offers/simulate", {
    method: "POST",
    token,
    body: payload,
    signal,
  });
}

export async function listSavedOffers(
  token: string,
  businessId: string,
  signal?: AbortSignal,
): Promise<OfferRecord[]> {
  return apiRequest<OfferRecord[]>(`/offers?business_id=${businessId}`, {
    token,
    signal,
  });
}

export async function saveSmartOffer(
  token: string,
  payload: OfferSavePayload,
): Promise<OfferRecord> {
  return apiRequest<OfferRecord>("/offers", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function fetchAnalyticsDashboard(
  token: string,
  businessId: string,
  campaignId?: string,
  includeDemo = false,
  signal?: AbortSignal,
): Promise<AnalyticsDashboardResponse> {
  const params = new URLSearchParams({ business_id: businessId });
  if (campaignId) params.set("campaign_id", campaignId);
  if (includeDemo) params.set("include_demo", "true");
  return apiRequest<AnalyticsDashboardResponse>(
    `/analytics/dashboard?${params.toString()}`,
    { token, signal },
  );
}

export async function createPerformanceEntry(
  token: string,
  payload: PerformanceCreatePayload,
): Promise<PerformanceRecord> {
  return apiRequest<PerformanceRecord>("/performance", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updatePerformanceEntry(
  token: string,
  recordId: string,
  payload: PerformanceUpdatePayload,
): Promise<PerformanceRecord> {
  return apiRequest<PerformanceRecord>(`/performance/${recordId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function saveCampaignRecommendations(
  token: string,
  campaignId: string,
  includeDemo = false,
): Promise<RecommendationItem[]> {
  const suffix = includeDemo ? "?include_demo=true" : "";
  return apiRequest<RecommendationItem[]>(`/recommendations/save/${campaignId}${suffix}`, {
    method: "POST",
    token,
  });
}

export async function seedSampleCafeWorkspace(
  token: string,
): Promise<DemoSeedResponse> {
  return apiRequest<DemoSeedResponse>("/demo/seed-sample-cafe", {
    method: "POST",
    token,
    body: { confirm_sample_data: true },
  });
}

export async function calculateCampaignEconomics(
  token: string,
  payload: CampaignEconomicsPayload,
  signal?: AbortSignal,
): Promise<CampaignEconomicsResponse> {
  return apiRequest<CampaignEconomicsResponse>("/offers/campaign-economics", {
    method: "POST",
    token,
    body: payload,
    signal,
  });
}

export async function createTrackingLink(
  token: string,
  payload: CampaignLinkCreatePayload,
): Promise<CampaignLinkRecord> {
  return apiRequest<CampaignLinkRecord>("/tracking/links", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateTrackingLink(
  token: string,
  linkId: string,
  payload: { is_active?: boolean; headline?: string; cta_label?: string },
): Promise<CampaignLinkRecord> {
  return apiRequest<CampaignLinkRecord>(`/tracking/links/${linkId}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function deleteTrackingLink(
  token: string,
  linkId: string,
): Promise<{ deleted_link_id: string }> {
  return apiRequest<{ deleted_link_id: string }>(`/tracking/links/${linkId}`, {
    method: "DELETE",
    token,
  });
}

export async function recordConfirmedRedemption(
  token: string,
  payload: RedemptionCreatePayload,
): Promise<RedemptionRecord> {
  return apiRequest<RedemptionRecord>("/tracking/redemptions", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function fetchTrackingFunnelSummary(
  token: string,
  businessId: string,
  campaignId?: string,
  includeDemo = false,
  signal?: AbortSignal,
): Promise<TrackingFunnelSummary> {
  const params = new URLSearchParams({ business_id: businessId });
  if (campaignId) params.set("campaign_id", campaignId);
  if (includeDemo) params.set("include_demo", "true");
  return apiRequest<TrackingFunnelSummary>(`/tracking/summary?${params.toString()}`, {
    token,
    signal,
  });
}

export async function generateAiRecommendations(
  token: string,
  businessId: string,
  campaignId?: string,
  includeDemo = false,
): Promise<AIRecommendationsResponse> {
  const params = new URLSearchParams({ business_id: businessId });
  if (campaignId) params.set("campaign_id", campaignId);
  if (includeDemo) params.set("include_demo", "true");
  return apiRequest<AIRecommendationsResponse>(
    `/analytics/ai-recommendations?${params.toString()}`,
    {
      method: "POST",
      token,
    },
  );
}

export async function fetchPublicPromoPage(
  slug: string,
  signal?: AbortSignal,
): Promise<PublicPromoPage> {
  return apiRequest<PublicPromoPage>(`/public/promo/${encodeURIComponent(slug)}`, { signal });
}

export async function recordPublicPromoEvent(
  slug: string,
  payload: {
    event_type: PublicEventType;
    visitor_session_id: string;
    referrer_domain: string;
  },
): Promise<PublicEventRecordResponse> {
  return apiRequest<PublicEventRecordResponse>(
    `/public/promo/${encodeURIComponent(slug)}/events`,
    {
      method: "POST",
      body: payload,
    },
  );
}

export async function fetchPublicDemoWorkspace(
  signal?: AbortSignal,
): Promise<PublicDemoWorkspace> {
  return apiRequest<PublicDemoWorkspace>("/public/demo/workspace", { signal });
}

export async function simulatePublicDemoOffer(
  payload: {
    product_name: string;
    selling_price_paise: number;
    variable_cost_paise: number;
    discount_basis_points: number;
    target_min_margin_basis_points: number;
  },
  signal?: AbortSignal,
): Promise<OfferSimulationResponse> {
  return apiRequest<OfferSimulationResponse>("/public/demo/simulate-offer", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function calculatePublicDemoEconomics(
  payload: CampaignEconomicsPayload,
  signal?: AbortSignal,
): Promise<CampaignEconomicsResponse> {
  return apiRequest<CampaignEconomicsResponse>("/public/demo/campaign-economics", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function previewPublicDemoContent(payload: {
  platform: "Instagram" | "WhatsApp" | "Facebook";
  content_type: ContentType;
  language: SupportedLanguage;
  custom_focus: string;
}): Promise<ContentPreviewResponse> {
  return apiRequest<ContentPreviewResponse>("/public/demo/preview-content", {
    method: "POST",
    body: payload,
  });
}
