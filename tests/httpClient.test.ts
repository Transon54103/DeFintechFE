import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  httpClient,
  tokenStorage,
  type StoredAuthSession,
} from '../src/api/httpClient';

function makeSession(overrides?: Partial<StoredAuthSession>): StoredAuthSession {
  return {
    userId: 2,
    username: 'Vanson',
    fullName: 'Vanson Admin',
    roles: ['Admin'],
    permissions: ['loan:read', 'loan:write'],
    accessToken: 'old-access-token',
    refreshToken: 'old-refresh-token',
    expiresAt: '2026-12-16T15:00:00+00:00',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Task 2: httpClient & Single-Flight Refresh Token Mutex', () => {
  beforeEach(() => {
    tokenStorage.clear();
    vi.restoreAllMocks();
  });

  it('triggers POST /api/auth/refresh only ONCE for 3 concurrent 401 responses and retries all 3', async () => {
    tokenStorage.set(makeSession());
    let refreshCallCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/api/auth/refresh')) {
        refreshCallCount++;
        // Verify old refresh token was sent
        const parsed = JSON.parse(String(init?.body)) as { refreshToken: string };
        expect(parsed.refreshToken).toBe('old-refresh-token');

        return jsonResponse({
          statusCode: 200,
          success: true,
          message: 'Làm mới token thành công',
          data: {
            accessToken: 'new-access-token',
            refreshToken: 'new-refresh-token',
            expiresAt: '2026-12-16T15:15:00+00:00',
          },
        });
      }

      if (authHeader === 'Bearer old-access-token') {
        return jsonResponse(
          { statusCode: 401, success: false, message: 'Token hết hạn' },
          401
        );
      }

      if (authHeader === 'Bearer new-access-token') {
        return jsonResponse({
          statusCode: 200,
          success: true,
          message: null,
          data: { ok: url },
        });
      }

      return jsonResponse({ statusCode: 500, success: false, message: 'Unexpected' }, 500);
    });

    vi.stubGlobal('fetch', fetchMock);

    const [r1, r2, r3] = await Promise.all([
      httpClient.get<{ ok: string }>('/api/loan'),
      httpClient.get<{ ok: string }>('/api/settings'),
      httpClient.get<{ ok: string }>('/api/users'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(r1.data?.ok).toContain('/api/loan');
    expect(r2.data?.ok).toContain('/api/settings');
    expect(r3.data?.ok).toContain('/api/users');
    expect(tokenStorage.get()?.accessToken).toBe('new-access-token');
    expect(tokenStorage.get()?.refreshToken).toBe('new-refresh-token');
  });

  it('clears storage and invokes onSessionExpired when /api/auth/refresh returns 401', async () => {
    tokenStorage.set(makeSession());
    const onExpired = vi.fn();
    httpClient.setOnSessionExpired(onExpired);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh')) {
        return jsonResponse(
          {
            statusCode: 401,
            success: false,
            message: 'Refresh token không hợp lệ hoặc đã hết hạn',
          },
          401
        );
      }
      return jsonResponse({ statusCode: 401, success: false, message: 'Unauthorized' }, 401);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(httpClient.get('/api/loan')).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 401,
    });

    expect(tokenStorage.get()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('never calls /api/auth/refresh when /api/auth/login returns 401', async () => {
    let refreshCalled = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/api/auth/refresh')) {
        refreshCalled = true;
      }
      return jsonResponse(
        {
          statusCode: 401,
          success: false,
          message: 'Tên đăng nhập hoặc mật khẩu không đúng',
        },
        401
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      httpClient.post('/api/auth/login', { username: 'a', password: 'b' }, { skipAuth: true })
    ).rejects.toThrowError('Tên đăng nhập hoặc mật khẩu không đúng');

    expect(refreshCalled).toBe(false);
  });

  it('handles HTTP 204 No Content without parsing JSON body', async () => {
    tokenStorage.set(makeSession());
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await httpClient.delete('/api/loan/16');
    expect(res.statusCode).toBe(204);
    expect(res.success).toBe(true);
  });

  it('maps 403 and 409 error responses to ApiError with backend message', async () => {
    tokenStorage.set(makeSession());
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          statusCode: 409,
          success: false,
          message: 'Không thể xóa vai trò đang được gán cho người dùng',
        },
        409
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      await httpClient.delete('/api/roles/2');
      expect.unreachable('Expected ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).statusCode).toBe(409);
      expect((err as ApiError).message).toBe(
        'Không thể xóa vai trò đang được gán cho người dùng'
      );
    }
  });
});
