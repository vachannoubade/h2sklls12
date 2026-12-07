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
  auth_verification_mode: "jwks_asymmetric" | "hs256_secret" | "unconfigured";
  live_connectivity: "connected" | "unconfigured" | "unreachable";
  schema_ready?: boolean | null;
  detail: string;
}

export interface AIHealthStatus {
  configured: boolean;
  provider: string;
  model: string;
  mode: "live_ready" | "fallback_only";
  detail: string;
}

export interface HealthPayload {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  stage: string;
  python_version: string;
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
