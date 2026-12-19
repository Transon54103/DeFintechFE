import type {
  ApiResponse,
  CreateLoanOrderRequest,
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

  create(payload: CreateLoanOrderRequest): Promise<ApiResponse<undefined>> {
    return httpClient.post<undefined>('/api/loan', payload);
  },

  async remove(id: number): Promise<void> {
    await httpClient.delete<undefined>(`/api/loan/${id}`);
  },
};
