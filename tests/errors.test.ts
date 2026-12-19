import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/api/httpClient';
import { getErrorMessage, isAbortError } from '../src/utils/errors';

describe('Task 12: errors helper', () => {
  it('extracts message from ApiError, Error, and string values', () => {
    expect(getErrorMessage(new ApiError(409, 'Trùng mã requestId'))).toBe(
      'Trùng mã requestId'
    );
    expect(getErrorMessage(new Error('Network down'))).toBe('Network down');
    expect(getErrorMessage('  Lỗi thủ công  ')).toBe('Lỗi thủ công');
  });

  it('falls back cleanly when error has no message or is unknown', () => {
    expect(getErrorMessage(new ApiError(500, '   '), 'Lỗi mặc định')).toBe(
      'Lỗi mặc định'
    );
    expect(getErrorMessage(null, 'Lỗi mặc định')).toBe('Lỗi mặc định');
    expect(getErrorMessage({ code: 123 }, 'Lỗi mặc định')).toBe('Lỗi mặc định');
  });

  it('detects AbortError instances accurately', () => {
    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    expect(isAbortError(abortErr)).toBe(true);
    expect(isAbortError(new Error('Other'))).toBe(false);
    expect(isAbortError(new ApiError(401, 'Unauthorized'))).toBe(false);
  });
});
