import { ApiError } from '../api/httpClient';

/**
 * Chuẩn hóa mọi lỗi (ApiError, Error chuẩn, chuỗi, giá trị lạ) thành thông điệp tiếng Việt ngắn gọn.
 */
export function getErrorMessage(
  err: unknown,
  fallback = 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
): string {
  if (err instanceof ApiError) {
    return err.message.trim() || fallback;
  }
  if (err instanceof Error) {
    return err.message.trim() || fallback;
  }
  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }
  return fallback;
}

/**
 * Nhận diện lỗi hủy request do AbortController / AbortSignal (không nên hiện toast lỗi).
 */
export function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }
  return false;
}
