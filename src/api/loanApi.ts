import type {
  ApiResponse,
  CreateLoanOrderRequest,
  LoanDocumentPresignItem,
  LoanDocumentUploadRequestItem,
  LoanOrder,
} from '../types/api';
import { httpClient } from './httpClient';

export const loanApi = {
  getAll(signal?: AbortSignal): Promise<ApiResponse<LoanOrder[]>> {
    return httpClient.get<LoanOrder[]>('/api/loan', { signal });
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
};
