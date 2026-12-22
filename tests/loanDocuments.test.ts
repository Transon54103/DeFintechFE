import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loanApi } from '../src/api/loanApi';
import { tokenStorage } from '../src/api/httpClient';
import {
  LOAN_DOC_MAX_BYTES,
  buildLoanDocumentsPayload,
  createInitialLoanDocSlots,
  formatFileSize,
  hasAllRequiredDocuments,
  uploadFileToR2,
  validateLoanDocumentFile,
} from '../src/features/loans/loanDocuments';

describe('Task 19: loanDocuments helpers & presign API', () => {
  beforeEach(() => {
    tokenStorage.set({
      userId: 1,
      username: 'son',
      fullName: 'Trần Văn Sơn',
      roles: ['Admin'],
      permissions: ['loan:read', 'loan:write'],
      accessToken: 'jwt-secret-token',
      refreshToken: 'refresh-token',
      expiresAt: '2026-12-30T00:00:00+00:00',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('validates allowed image MIME types and 1B..5MB size limits', () => {
    expect(validateLoanDocumentFile({ type: 'image/jpeg', size: 1 })).toBeNull();
    expect(
      validateLoanDocumentFile({ type: 'image/png', size: LOAN_DOC_MAX_BYTES })
    ).toBeNull();
    expect(validateLoanDocumentFile({ type: 'image/webp', size: 250000 })).toBeNull();

    expect(validateLoanDocumentFile({ type: 'application/pdf', size: 1000 })).toMatch(
      /JPEG, PNG hoặc WEBP/
    );
    expect(validateLoanDocumentFile({ type: 'image/svg+xml', size: 1000 })).toMatch(
      /JPEG, PNG hoặc WEBP/
    );
    expect(validateLoanDocumentFile({ type: 'image/jpeg', size: 0 })).toMatch(/rỗng/);
    expect(
      validateLoanDocumentFile({ type: 'image/jpeg', size: LOAN_DOC_MAX_BYTES + 1 })
    ).toMatch(/5 MB/);
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB');
  });

  it('requires all 3 document types and strips uploadUrl/viewUrl from payload', () => {
    const slots = createInitialLoanDocSlots();
    expect(hasAllRequiredDocuments(slots)).toBe(false);

    const mockFile = new File(['abc'], 'a.jpg', { type: 'image/jpeg' });
    slots.SELFIE = {
      ...slots.SELFIE,
      file: mockFile,
      contentType: 'image/jpeg',
      fileSize: 100,
      objectKey: 'temp/2026/12/selfie.jpg',
      status: 'uploaded',
    };
    slots.CCCD_FRONT = {
      ...slots.CCCD_FRONT,
      file: mockFile,
      contentType: 'image/png',
      fileSize: 200,
      objectKey: 'temp/2026/12/front.png',
      status: 'uploaded',
    };
    expect(hasAllRequiredDocuments(slots)).toBe(false);

    slots.CCCD_BACK = {
      ...slots.CCCD_BACK,
      file: mockFile,
      contentType: 'image/webp',
      fileSize: 300,
      objectKey: 'temp/2026/12/back.webp',
      status: 'uploaded',
    };
    expect(hasAllRequiredDocuments(slots)).toBe(true);

    const payload = buildLoanDocumentsPayload(slots);
    expect(payload).toEqual([
      {
        docType: 'SELFIE',
        objectKey: 'temp/2026/12/selfie.jpg',
        contentType: 'image/jpeg',
        fileSize: 100,
      },
      {
        docType: 'CCCD_FRONT',
        objectKey: 'temp/2026/12/front.png',
        contentType: 'image/png',
        fileSize: 200,
      },
      {
        docType: 'CCCD_BACK',
        objectKey: 'temp/2026/12/back.webp',
        contentType: 'image/webp',
        fileSize: 300,
      },
    ]);
  });

  it('calls POST /api/loan/upload-urls with Bearer token and exact files payload', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedBody: unknown = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedAuth = new Headers(init?.headers).get('Authorization') ?? '';
        capturedBody = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            statusCode: 200,
            success: true,
            message: 'Tạo upload URL thành công',
            data: [
              {
                docType: 'SELFIE',
                objectKey: 'temp/selfie.jpg',
                uploadUrl: 'https://example.r2.cloudflarestorage.com/put',
                expiresAt: '2026-12-22T17:10:00+00:00',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const res = await loanApi.presignUploadUrls([
      { docType: 'SELFIE', contentType: 'image/jpeg', fileSize: 245120 },
    ]);

    expect(capturedUrl).toMatch(/\/api\/loan\/upload-urls$/);
    expect(capturedAuth).toBe('Bearer jwt-secret-token');
    expect(capturedBody).toEqual({
      files: [
        { docType: 'SELFIE', contentType: 'image/jpeg', fileSize: 245120 },
      ],
    });
    expect(res.data?.[0].objectKey).toBe('temp/selfie.jpg');
  });

  it('uploads raw binary to R2 with exact Content-Type and NEVER sends Authorization header', async () => {
    const capturedHeaders: Record<string, string> = {};
    let capturedMethod = '';
    let capturedUrl = '';
    let capturedBody: unknown = null;
    const progressValues: number[] = [];

    class MockXHR {
      status = 200;
      upload: { onprogress: ((e: ProgressEvent) => void) | null } = {
        onprogress: null,
      };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;

      open(method: string, url: string) {
        capturedMethod = method;
        capturedUrl = url;
      }
      setRequestHeader(name: string, value: string) {
        capturedHeaders[name] = value;
      }
      send(body: unknown) {
        capturedBody = body;
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 50,
          total: 100,
        } as ProgressEvent);
        this.onload?.();
      }
      abort() {
        this.onabort?.();
      }
    }

    vi.stubGlobal('XMLHttpRequest', MockXHR);
    const blob = new Blob(['raw-image-bytes'], { type: 'image/png' });

    await uploadFileToR2('https://r2.example.com/presigned', blob, {
      contentType: 'image/png',
      onProgress: (p) => progressValues.push(p),
    });

    expect(capturedMethod).toBe('PUT');
    expect(capturedUrl).toBe('https://r2.example.com/presigned');
    expect(capturedHeaders).toEqual({ 'Content-Type': 'image/png' });
    expect(capturedHeaders.Authorization).toBeUndefined();
    expect(capturedBody).toBe(blob);
    expect(progressValues).toEqual([50, 100]);
  });
});
