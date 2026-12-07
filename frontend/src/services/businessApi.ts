import { apiRequest } from "@/services/apiClient";
import type {
  BusinessCreatePayload,
  BusinessRecord,
  BusinessUpdatePayload,
  ProductCreatePayload,
  ProductRecord,
  ProductUpdatePayload,
} from "@/types/api";

export async function listBusinesses(
  token: string,
  signal?: AbortSignal,
): Promise<BusinessRecord[]> {
  return apiRequest<BusinessRecord[]>("/businesses", { token, signal });
}

export async function createBusiness(
  token: string,
  payload: BusinessCreatePayload,
): Promise<BusinessRecord> {
  return apiRequest<BusinessRecord>("/businesses", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateBusiness(
  token: string,
  businessId: string,
  payload: BusinessUpdatePayload,
): Promise<BusinessRecord> {
  return apiRequest<BusinessRecord>(`/businesses/${businessId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function listProducts(
  token: string,
  businessId: string,
  options: { activeOnly?: boolean; signal?: AbortSignal } = {},
): Promise<ProductRecord[]> {
  const query = new URLSearchParams({ business_id: businessId });
  if (options.activeOnly) {
    query.set("active_only", "true");
  }
  return apiRequest<ProductRecord[]>(`/products?${query.toString()}`, {
    token,
    signal: options.signal,
  });
}

export async function createProduct(
  token: string,
  payload: ProductCreatePayload,
): Promise<ProductRecord> {
  return apiRequest<ProductRecord>("/products", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateProduct(
  token: string,
  productId: string,
  payload: ProductUpdatePayload,
): Promise<ProductRecord> {
  return apiRequest<ProductRecord>(`/products/${productId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function deleteProduct(
  token: string,
  productId: string,
): Promise<{ deleted_id: string }> {
  return apiRequest<{ deleted_id: string }>(`/products/${productId}`, {
    method: "DELETE",
    token,
  });
}
