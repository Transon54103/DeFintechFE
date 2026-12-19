import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi } from '../api/authApi';
import { queryClient } from '../api/queryClient';
import {
  AUTH_STORAGE_KEY,
  httpClient,
  tokenStorage,
  type StoredAuthSession,
} from '../api/httpClient';
import type { LoginRequest, PermissionCode } from '../types/api';
import { getDefaultAuthorizedRoute, hasPermission } from '../utils/rbac';

interface AuthContextValue {
  session: StoredAuthSession | null;
  isAuthenticated: boolean;
  login: (credentials: LoginRequest) => Promise<StoredAuthSession>;
  logout: () => Promise<void>;
  clearSession: () => void;
  hasPermission: (code: PermissionCode) => boolean;
  isAdmin: boolean;
  defaultRoute: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [session, setSession] = useState<StoredAuthSession | null>(() =>
    tokenStorage.get()
  );

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    queryClient.clear();
    setSession(null);
  }, []);

  useEffect(() => {
    httpClient.setOnSessionExpired(() => {
      queryClient.clear();
      setSession(null);
    });
    httpClient.setOnTokensRotated((updated) => {
      setSession(updated);
    });

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== AUTH_STORAGE_KEY) return;
      const next = tokenStorage.get();
      if (!next) queryClient.clear();
      setSession(next);
    };
    window.addEventListener('storage', handleStorageSync);

    return () => {
      httpClient.setOnSessionExpired(null);
      httpClient.setOnTokensRotated(null);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);

  const login = useCallback(
    async (credentials: LoginRequest): Promise<StoredAuthSession> => {
      const res = await authApi.login(credentials);
      if (!res.data) {
        throw new Error('Không nhận được thông tin phiên đăng nhập từ máy chủ.');
      }
      const nextSession: StoredAuthSession = {
        userId: res.data.userId,
        username: res.data.username,
        fullName: res.data.fullName,
        roles: res.data.roles ?? [],
        permissions: res.data.permissions ?? [],
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
        expiresAt: res.data.expiresAt,
      };
      tokenStorage.set(nextSession);
      setSession(nextSession);
      return nextSession;
    },
    []
  );

  const logout = useCallback(async () => {
    const current = tokenStorage.get();
    try {
      if (current?.refreshToken) {
        await authApi.logout({ refreshToken: current.refreshToken });
      }
    } catch {
      // Clear local session regardless of server logout response
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const checkPermission = useCallback(
    (code: PermissionCode) => hasPermission(session?.permissions, code),
    [session?.permissions]
  );

  const isAdmin = useMemo(
    () => (session?.roles ?? []).some((r) => r.toLowerCase() === 'admin'),
    [session?.roles]
  );

  const defaultRoute = useMemo(
    () => getDefaultAuthorizedRoute(session?.permissions),
    [session?.permissions]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session?.accessToken),
      login,
      logout,
      clearSession,
      hasPermission: checkPermission,
      isAdmin,
      defaultRoute,
    }),
    [
      session,
      login,
      logout,
      clearSession,
      checkPermission,
      isAdmin,
      defaultRoute,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.');
  }
  return ctx;
}
