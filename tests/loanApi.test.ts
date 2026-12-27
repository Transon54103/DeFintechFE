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

  it('sends exact CreateLoanOrderRequest fields (requestId, term) and handles 201 without data', async () => {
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
      requestId: 'REQ-2026-002',
      cicScore: 750,
      fullName: 'Trần Thị B',
      loanAmount: 8000000,
      term: 6,
    });

    expect(capturedBody).toEqual({
      requestId: 'REQ-2026-002',
      cicScore: 750,
      fullName: 'Trần Thị B',
      loanAmount: 8000000,
      term: 6,
    });
    expect(res.statusCode).toBe(201);
    expect(res.message).toBe('Thành công thêm khoản vay mã 16');
  });

  it('fetches paginated loans with clamped pageNumber & pageSize query params', async () => {
    let capturedUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        capturedUrl = String(url);
        return new Response(
          JSON.stringify({
            statusCode: 200,
            success: true,
            message: null,
            data: {
              data: [],
              totalRecords: 45,
              pageNumber: 2,
              pageSize: 50,
              totalPages: 1,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const res = await loanApi.getAll(2, 50);
    expect(capturedUrl).toMatch(/\/api\/loan\?pageNumber=2&pageSize=50$/);
    expect(res.data?.totalRecords).toBe(45);
    expect(res.data?.totalPages).toBe(1);

    await loanApi.getAll(-3, 500);
    expect(capturedUrl).toMatch(/\/api\/loan\?pageNumber=1&pageSize=100$/);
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
