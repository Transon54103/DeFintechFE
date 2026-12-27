import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, tokenStorage } from '../src/api/httpClient';
import { isContractUrlExpired, loanApi } from '../src/api/loanApi';
import { queryKeys } from '../src/api/queryKeys';
import {
  DEFAULT_LOAN_CONTRACT_CONFIG,
  buildUpdateLoanContractConfigPayload,
  parseLoanContractConfigSetting,
  validateLoanContractConfig,
} from '../src/api/settingsApi';

describe('Task 25: Loan Contract PDF API & LoanContractConfig Serializers', () => {
  beforeEach(() => {
    tokenStorage.set({
      userId: 1,
      username: 'son',
      fullName: 'Trần Văn Sơn',
      roles: ['Admin'],
      permissions: ['loan:read', 'loan:write', 'settings:read', 'settings:write'],
      accessToken: 'jwt-contract-token',
      refreshToken: 'refresh-token',
      expiresAt: '2026-12-30T00:00:00+00:00',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('nests loans.contract(id) under loans.all query key', () => {
    expect(queryKeys.loans.contract(16)).toEqual(['loans', 'contract', 16]);
    expect(queryKeys.loans.contract(16)[0]).toBe(queryKeys.loans.all[0]);
  });

  it('returns LoanContract on 200 OK and returns null on 404 Not Found', async () => {
    const sample = {
      id: 1,
      loanOrderId: 16,
      contractCode: 'HD-202612-000016',
      fullName: 'Nguyễn Văn A',
      loanAmount: 10000000,
      term: 12,
      interestRate: 18.0,
      templateVersion: 'v1',
      pdfStatus: 'READY',
      pdfFileSize: 48215,
      pdfSha256: 'a'.repeat(64),
      generatedAt: '2026-12-26T06:45:00Z',
      errorMessage: null,
      viewUrl: 'https://r2.example.com/view.pdf',
      downloadUrl: 'https://r2.example.com/dl.pdf',
      urlExpiresAt: '2026-12-26T07:00:00+00:00',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            statusCode: 200,
            success: true,
            message: 'OK',
            data: sample,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const ok = await loanApi.getContract(16);
    expect(ok).toEqual(sample);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            statusCode: 404,
            success: false,
            message: 'Chưa có hợp đồng',
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const missing = await loanApi.getContract(99);
    expect(missing).toBeNull();
  });

  it('still throws ApiError for 403 / 500 on getContract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            statusCode: 403,
            success: false,
            message: 'Thiếu quyền loan:read',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    await expect(loanApi.getContract(16)).rejects.toBeInstanceOf(ApiError);
  });

  it('sends POST /api/loan/{id}/contract/generate with forceRegenerate flag', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: unknown = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedMethod = init?.method ?? '';
        capturedBody = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            statusCode: 200,
            success: true,
            message: 'Đã tạo hợp đồng',
            data: { id: 1, loanOrderId: 16, pdfStatus: 'READY' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    await loanApi.generateContract(16, { forceRegenerate: true });
    expect(capturedMethod).toBe('POST');
    expect(capturedUrl).toMatch(/\/api\/loan\/16\/contract\/generate$/);
    expect(capturedBody).toEqual({ forceRegenerate: true });
  });

  it('parses, validates, and serializes LoanContractConfig in exact PascalCase', () => {
    const emptyParsed = parseLoanContractConfigSetting('');
    expect(emptyParsed.exists).toBe(false);
    expect(emptyParsed.config).toEqual(DEFAULT_LOAN_CONTRACT_CONFIG);

    const camelParsed = parseLoanContractConfigSetting(
      JSON.stringify({
        lenderName: '  VietCredit  ',
        defaultAnnualInterestRate: 21.5,
        templateVersion: 'v2',
      })
    );
    expect(camelParsed.exists).toBe(true);
    expect(camelParsed.config.LenderName).toBe('  VietCredit  ');
    expect(camelParsed.config.DefaultAnnualInterestRate).toBe(21.5);
    expect(camelParsed.config.TemplateVersion).toBe('v2');

    const payload = buildUpdateLoanContractConfigPayload(camelParsed.config);
    const parsedOut = JSON.parse(payload.settingValue);
    expect(Object.keys(parsedOut)).toEqual([
      'LenderName',
      'LenderTaxCode',
      'LenderAddress',
      'LenderRepresentative',
      'LenderRepresentativeTitle',
      'DefaultAnnualInterestRate',
      'LatePenaltyRatePercent',
      'TemplateVersion',
      'ContractCity',
    ]);
    expect(parsedOut.LenderName).toBe('VietCredit');

    const invalid = validateLoanContractConfig({
      ...DEFAULT_LOAN_CONTRACT_CONFIG,
      LenderName: '   ',
      DefaultAnnualInterestRate: 120,
      LatePenaltyRatePercent: -10,
      TemplateVersion: '',
    });
    expect(invalid.LenderName).toBeTruthy();
    expect(invalid.DefaultAnnualInterestRate).toBeTruthy();
    expect(invalid.LatePenaltyRatePercent).toBeTruthy();
    expect(invalid.TemplateVersion).toBeTruthy();
    expect(validateLoanContractConfig(DEFAULT_LOAN_CONTRACT_CONFIG)).toEqual({});
  });

  it('detects expired or soon-to-expire presigned contract URLs accurately', () => {
    const now = Date.parse('2026-12-26T07:00:00Z');
    expect(isContractUrlExpired(null, 30_000, now)).toBe(true);
    expect(isContractUrlExpired('invalid-date', 30_000, now)).toBe(true);
    expect(isContractUrlExpired('2026-12-26T06:59:00Z', 30_000, now)).toBe(true);
    expect(isContractUrlExpired('2026-12-26T07:00:20Z', 30_000, now)).toBe(true);
    expect(isContractUrlExpired('2026-12-26T07:05:00Z', 30_000, now)).toBe(false);
  });
});
