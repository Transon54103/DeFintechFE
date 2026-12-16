import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loanApi } from '../src/api/loanApi';
import { tokenStorage } from '../src/api/httpClient';

describe('Task 5: loanApi (/api/loan)', () => {
  beforeEach(() => {
    tokenStorage.set({
      userId: 2,
      username: 'Vanson',
      fullName: 'Vanson Admin',
      roles: ['Admin'],
      permissions: ['loan:read', 'loan:write', 'loan:delete'],
      accessToken: 'test-token',
      refreshToken: 'test-refresh',
      expiresAt: '2026-12-16T15:00:00+00:00',
    });
    vi.restoreAllMocks();
  });

  it('sends exact CreateLoanOrderRequest fields (request_Id, term) and handles 201 without data', async () => {
    let capturedBody: unknown = null;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          statusCode: 201,
          success: true,
          message: 'Thành công thêm khoản vay mã 16',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await loanApi.create({
      request_Id: 'REQ-2026-002',
      cicScore: 750,
      fullName: 'Trần Thị B',
      loanAmount: 8000000,
      term: 6,
    });

    expect(capturedBody).toEqual({
      request_Id: 'REQ-2026-002',
      cicScore: 750,
      fullName: 'Trần Thị B',
      loanAmount: 8000000,
      term: 6,
    });
    expect(res.statusCode).toBe(201);
    expect(res.message).toBe('Thành công thêm khoản vay mã 16');
  });

  it('calls DELETE /api/loan/{id} with integer id and handles 204 No Content', async () => {
    let calledUrl = '';
    let calledMethod = '';
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(url);
      calledMethod = init?.method ?? '';
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await loanApi.remove(16);

    expect(calledMethod).toBe('DELETE');
    expect(calledUrl).toMatch(/\/api\/loan\/16$/);
  });
});
