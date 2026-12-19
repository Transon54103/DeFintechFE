import type {
  ApiResponse,
  AssignUserRolesRequest,
  CreateUserRequest,
  PaginationResponse,
  UpdateUserRequest,
  UserDetail,
  UserSummary,
} from '../types/api';
import { httpClient } from './httpClient';
import { clampPageSize } from '../utils/iamGuards';

export const usersApi = {
  getList(
    pageNumber = 1,
    pageSize = 20,
    signal?: AbortSignal
  ): Promise<ApiResponse<PaginationResponse<UserSummary>>> {
    const safePage = Math.max(1, Math.floor(pageNumber));
    const safeSize = clampPageSize(pageSize);
    return httpClient.get<PaginationResponse<UserSummary>>(
      `/api/users?pageNumber=${safePage}&pageSize=${safeSize}`,
      { signal }
    );
  },

  getById(id: number, signal?: AbortSignal): Promise<ApiResponse<UserDetail>> {
    return httpClient.get<UserDetail>(`/api/users/${id}`, { signal });
  },

  create(payload: CreateUserRequest): Promise<ApiResponse<UserDetail>> {
    return httpClient.post<UserDetail>('/api/users', payload);
  },

  update(
    id: number,
    payload: UpdateUserRequest
  ): Promise<ApiResponse<UserDetail>> {
    return httpClient.put<UserDetail>(`/api/users/${id}`, payload);
  },

  assignRoles(
    id: number,
    payload: AssignUserRolesRequest
  ): Promise<ApiResponse<UserDetail>> {
    return httpClient.put<UserDetail>(`/api/users/${id}/roles`, payload);
  },
};
