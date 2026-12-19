import type {
  ApiResponse,
  AssignRolePermissionsRequest,
  CreateRoleRequest,
  PermissionItem,
  RoleDetail,
  UpdateRoleRequest,
} from '../types/api';
import { httpClient } from './httpClient';

export const rolesApi = {
  getAll(signal?: AbortSignal): Promise<ApiResponse<RoleDetail[]>> {
    return httpClient.get<RoleDetail[]>('/api/roles', { signal });
  },

  getSystemPermissions(
    signal?: AbortSignal
  ): Promise<ApiResponse<PermissionItem[]>> {
    return httpClient.get<PermissionItem[]>('/api/roles/permissions', {
      signal,
    });
  },

  create(payload: CreateRoleRequest): Promise<ApiResponse<RoleDetail>> {
    return httpClient.post<RoleDetail>('/api/roles', payload);
  },

  update(
    id: number,
    payload: UpdateRoleRequest
  ): Promise<ApiResponse<RoleDetail>> {
    return httpClient.put<RoleDetail>(`/api/roles/${id}`, payload);
  },

  remove(id: number): Promise<ApiResponse<undefined>> {
    return httpClient.delete<undefined>(`/api/roles/${id}`);
  },

  assignPermissions(
    id: number,
    payload: AssignRolePermissionsRequest
  ): Promise<ApiResponse<RoleDetail>> {
    return httpClient.put<RoleDetail>(`/api/roles/${id}/permissions`, payload);
  },
};
