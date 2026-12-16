import type { ApiResponse, PermissionCode, TokenResponse } from '../types/api';

export class ApiError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export interface StoredAuthSession {
  userId: number;
  username: string;
  fullName: string;
  roles: string[];
  permissions: PermissionCode[];
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export const AUTH_STORAGE_KEY = 'vc_de_auth_session_v1';

// In-memory fallback for non-DOM test environments
let memoryStore: string | null = null;

function readStorageRaw(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return memoryStore;
}

function writeStorageRaw(val: string | null): void {
  memoryStore = val;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (val === null) {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      } else {
        window.localStorage.setItem(AUTH_STORAGE_KEY, val);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export const tokenStorage = {
  get(): StoredAuthSession | null {
    const raw = readStorageRaw();
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredAuthSession;
    } catch {
      return null;
    }
  },

  set(session: StoredAuthSession): void {
    writeStorageRaw(JSON.stringify(session));
  },

  updateTokens(tokens: TokenResponse): StoredAuthSession | null {
    const current = tokenStorage.get();
    if (!current) return null;
    const updated: StoredAuthSession = {
      ...current,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
    };
    tokenStorage.set(updated);
    return updated;
  },

  clear(): void {
    writeStorageRaw(null);
  },
};

function resolveApiBaseUrl(): string {
  try {
    const envBase = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env?.VITE_API_BASE_URL;
    if (envBase) return envBase.trim().replace(/\/+$/, '');
  } catch {
    // ignore
  }
  return '';
}

export function buildApiUrl(path: string): string {
  const base = resolveApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export interface RequestOptions {
  skipAuth?: boolean;
  signal?: AbortSignal;
}

type SessionListener = () => void;
let onSessionExpiredCallback: SessionListener | null = null;
let onTokensRotatedCallback: ((session: StoredAuthSession) => void) | null =
  null;

let refreshInFlight: Promise<boolean> | null = null;

async function executeRefreshToken(): Promise<boolean> {
  const session = tokenStorage.get();
  if (!session?.refreshToken) {
    tokenStorage.clear();
    onSessionExpiredCallback?.();
    return false;
  }

  try {
    const res = await fetch(buildApiUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });

    if (!res.ok) {
      tokenStorage.clear();
      onSessionExpiredCallback?.();
      return false;
    }

    const body = (await res.json()) as ApiResponse<TokenResponse>;
    if (!body.success || !body.data?.accessToken || !body.data?.refreshToken) {
      tokenStorage.clear();
      onSessionExpiredCallback?.();
      return false;
    }

    const updated = tokenStorage.updateTokens(body.data);
    if (updated) {
      onTokensRotatedCallback?.(updated);
      return true;
    }
    return false;
  } catch {
    tokenStorage.clear();
    onSessionExpiredCallback?.();
    return false;
  }
}

async function tryRefreshSession(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  refreshInFlight = executeRefreshToken().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

function defaultMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Dữ liệu đầu vào không hợp lệ.';
    case 401:
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 403:
      return 'Bạn không có quyền thực hiện thao tác này.';
    case 404:
      return 'Không tìm thấy dữ liệu yêu cầu.';
    case 409:
      return 'Dữ liệu bị xung đột hoặc vi phạm ràng buộc hệ thống.';
    default:
      return 'Lỗi hệ thống máy chủ. Vui lòng thử lại sau.';
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const text = await res.text();
    if (text) {
      const parsed = JSON.parse(text) as ApiResponse<unknown>;
      if (parsed?.message) {
        return new ApiError(parsed.statusCode || res.status, parsed.message);
      }
    }
  } catch {
    // ignore JSON parse errors on non-JSON error pages
  }
  return new ApiError(res.status, defaultMessageForStatus(res.status));
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  options: RequestOptions = {},
  hasRetried = false
): Promise<ApiResponse<T>> {
  const headers = new Headers({
    Accept: 'application/json',
  });

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (!options.skipAuth) {
    const session = tokenStorage.get();
    if (session?.accessToken) {
      headers.set('Authorization', `Bearer ${session.accessToken}`);
    }
  }

  const res = await fetch(buildApiUrl(path), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: options.signal,
  });

  // Never refresh for auth/login or auth/refresh endpoints themselves
  const isAuthEndpoint =
    path.includes('/api/auth/login') || path.includes('/api/auth/refresh');

  if (
    res.status === 401 &&
    !options.skipAuth &&
    !isAuthEndpoint &&
    !hasRetried
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return request<T>(method, path, body, options, true);
    }
    throw new ApiError(401, defaultMessageForStatus(401));
  }

  if (res.status === 204) {
    return {
      statusCode: 204,
      success: true,
      message: null,
      data: undefined,
    };
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  const text = await res.text();
  if (!text) {
    return {
      statusCode: res.status,
      success: true,
      message: null,
      data: undefined,
    };
  }

  const parsed = JSON.parse(text) as ApiResponse<T>;
  if (parsed.success === false) {
    throw new ApiError(
      parsed.statusCode || res.status,
      parsed.message || defaultMessageForStatus(res.status)
    );
  }
  return parsed;
}

export const httpClient = {
  get<T>(path: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return request<T>('GET', path, undefined, options);
  },

  post<T>(
    path: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return request<T>('POST', path, body, options);
  },

  put<T>(
    path: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return request<T>('PUT', path, body, options);
  },

  delete<T = undefined>(
    path: string,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return request<T>('DELETE', path, undefined, options);
  },

  setOnSessionExpired(cb: SessionListener | null): void {
    onSessionExpiredCallback = cb;
  },

  setOnTokensRotated(cb: ((session: StoredAuthSession) => void) | null): void {
    onTokensRotatedCallback = cb;
  },
};
