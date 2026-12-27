import type {
  ApiResponse,
  CreateLoanOrderRequest,
  GenerateLoanContractRequest,
  LoanContract,
  LoanDocumentPresignItem,
  LoanDocumentUploadRequestItem,
  LoanOrder,
  PaginationResponse,
} from '../types/api';
import { ApiError, httpClient } from './httpClient';
import { clampPageSize } from '../utils/iamGuards';

/**
 * Kiểm tra liên kết Presigned URL hợp đồng PDF (15 phút) đã hết hạn hoặc sắp hết hạn chưa.
 */
export function isContractUrlExpired(
  urlExpiresAt: string | null | undefined,
  bufferMs = 30_000,
  nowMs = Date.now()
): boolean {
  if (!urlExpiresAt) return true;
  const expiresMs = Date.parse(urlExpiresAt);
  if (Number.isNaN(expiresMs)) return true;
  return expiresMs - bufferMs <= nowMs;
}

export const loanApi = {
  getAll(
    pageNumber = 1,
    pageSize = 20,
    signal?: AbortSignal
  ): Promise<ApiResponse<PaginationResponse<LoanOrder>>> {
    const safePage = Math.max(1, Math.floor(pageNumber));
    const safeSize = clampPageSize(pageSize);
    return httpClient.get<PaginationResponse<LoanOrder>>(
      `/api/loan?pageNumber=${safePage}&pageSize=${safeSize}`,
      { signal }
    );
  },

  getById(id: number, signal?: AbortSignal): Promise<ApiResponse<LoanOrder>> {
    return httpClient.get<LoanOrder>(`/api/loan/${id}`, { signal });
  },

  presignUploadUrls(
    files: LoanDocumentUploadRequestItem[],
    signal?: AbortSignal
  ): Promise<ApiResponse<LoanDocumentPresignItem[]>> {
    return httpClient.post<LoanDocumentPresignItem[]>(
      '/api/loan/upload-urls',
      { files },
      { signal }
    );
  },

  create(payload: CreateLoanOrderRequest): Promise<ApiResponse<undefined>> {
    return httpClient.post<undefined>('/api/loan', payload);
  },

  async remove(id: number): Promise<void> {
    await httpClient.delete<undefined>(`/api/loan/${id}`);
  },

  /**
   * Lấy thông tin hợp đồng & link PDF. Trả về `null` khi Backend báo 404 (chưa có bản ghi hợp đồng).
   */
  async getContract(
    id: number,
    signal?: AbortSignal
  ): Promise<LoanContract | null> {
    try {
      const res = await httpClient.get<LoanContract>(
        `/api/loan/${id}/contract`,
        { signal }
      );
      return res.data ?? null;
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  },

  generateContract(
    id: number,
    payload: GenerateLoanContractRequest = { forceRegenerate: false }
  ): Promise<ApiResponse<LoanContract>> {
    return httpClient.post<LoanContract>(
      `/api/loan/${id}/contract/generate`,
      payload
    );
  },
};
