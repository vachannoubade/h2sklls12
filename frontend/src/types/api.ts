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
