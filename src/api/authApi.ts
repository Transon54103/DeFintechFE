import type {
  ApiResponse,
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
} from '../types/api';
import { httpClient } from './httpClient';

export const authApi = {
  login(payload: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    return httpClient.post<LoginResponse>('/api/auth/login', payload, {
      skipAuth: true,
    });
  },

  logout(payload: LogoutRequest): Promise<ApiResponse<undefined>> {
    return httpClient.post<undefined>('/api/auth/logout', payload);
  },

  changePassword(
    payload: ChangePasswordRequest
  ): Promise<ApiResponse<undefined>> {
    return httpClient.post<undefined>('/api/auth/change-password', payload);
  },
};
