import { apiRequest } from "@/services/apiClient";
import type {
  AnalyticsDashboardResponse,
  CampaignGeneratePayload,
  CampaignPlanPreview,
  CampaignRecord,
  CampaignSavePayload,
  CampaignStatus,
  ContentGeneratePayload,
  ContentPreviewResponse,
  ContentSavePayload,
  CustomerSegmentRecord,
  DemoSeedResponse,
  GeneratedContentRecord,
  OfferRecord,
  OfferSavePayload,
  OfferSimulationResponse,
  PerformanceCreatePayload,
  PerformanceRecord,
  PerformanceUpdatePayload,
  RecommendationItem,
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
