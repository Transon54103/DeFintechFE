import {
  LoanDocType,
  type LoanDocTypeValue,
  type LoanDocumentInput,
} from '../../types/api';

export const LOAN_DOC_ORDER: readonly LoanDocTypeValue[] = [
  LoanDocType.Selfie,
  LoanDocType.CccdFront,
  LoanDocType.CccdBack,
];

export const LOAN_DOC_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const LOAN_DOC_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const LOAN_DOC_META: Record<
  LoanDocTypeValue,
  {
    label: string;
    shortLabel: string;
    hint: string;
    capture: 'user' | 'environment';
  }
> = {
  SELFIE: {
    label: 'Ảnh chân dung cá nhân',
    shortLabel: 'Ảnh cá nhân',
    hint: 'Rõ mặt, đủ sáng',
    capture: 'user',
  },
  CCCD_FRONT: {
    label: 'CCCD mặt trước',
    shortLabel: 'CCCD trước',
    hint: 'Đủ 4 góc, rõ số CCCD',
    capture: 'environment',
  },
  CCCD_BACK: {
    label: 'CCCD mặt sau',
    shortLabel: 'CCCD sau',
    hint: 'Rõ mã MRZ & ngày cấp',
    capture: 'environment',
  },
};

export type LoanDocSlotStatus =
  | 'empty'
  | 'ready'
  | 'uploading'
  | 'uploaded'
  | 'error';

export interface LoanDocSlotState {
  file: File | null;
  previewUrl: string | null;
  contentType: string;
  fileSize: number;
  status: LoanDocSlotStatus;
  progress: number;
  objectKey: string | null;
  error: string | null;
}

export type LoanDocSlotsMap = Record<LoanDocTypeValue, LoanDocSlotState>;

export function createEmptyLoanDocSlot(): LoanDocSlotState {
  return {
    file: null,
    previewUrl: null,
    contentType: '',
    fileSize: 0,
    status: 'empty',
    progress: 0,
    objectKey: null,
    error: null,
  };
}

export function createInitialLoanDocSlots(): LoanDocSlotsMap {
  return {
    SELFIE: createEmptyLoanDocSlot(),
    CCCD_FRONT: createEmptyLoanDocSlot(),
    CCCD_BACK: createEmptyLoanDocSlot(),
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Validate định dạng và dung lượng file ảnh theo đúng quy tắc FRONTEND-GUIDE.md.
 */
export function validateLoanDocumentFile(file: {
  type: string;
  size: number;
}): string | null {
  const normalizedType = file.type.trim().toLowerCase();
  if (
    !(LOAN_DOC_ALLOWED_TYPES as readonly string[]).includes(normalizedType)
  ) {
    return 'Chỉ chấp nhận ảnh định dạng JPEG, PNG hoặc WEBP.';
  }
  if (!Number.isFinite(file.size) || file.size < 1) {
    return 'Tệp ảnh rỗng hoặc không đọc được. Vui lòng chọn ảnh khác.';
  }
  if (file.size > LOAN_DOC_MAX_BYTES) {
    return `Ảnh vượt quá 5 MB (${formatFileSize(file.size)}). Vui lòng nén hoặc chọn ảnh nhỏ hơn.`;
  }
  return null;
}

export function hasAllRequiredDocuments(slots: LoanDocSlotsMap): boolean {
  return LOAN_DOC_ORDER.every((docType) => slots[docType].file !== null);
}

/**
 * Chỉ xuất đúng 4 trường metadata gửi lên POST /api/loan (tuyệt đối không kèm uploadUrl/viewUrl).
 */
export function buildLoanDocumentsPayload(
  slots: LoanDocSlotsMap
): LoanDocumentInput[] {
  return LOAN_DOC_ORDER.map((docType) => {
    const slot = slots[docType];
    if (!slot.objectKey) {
      throw new Error(
        `Thiếu objectKey cho ${LOAN_DOC_META[docType].label}. Vui lòng tải lại ảnh.`
      );
    }
    return {
      docType,
      objectKey: slot.objectKey,
      contentType: slot.contentType,
      fileSize: slot.fileSize,
    };
  });
}

export interface UploadToR2Options {
  contentType: string;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

/**
 * Upload nhị phân trực tiếp lên Presigned PUT URL của Cloudflare R2.
 * Dùng XMLHttpRequest thuần để hỗ trợ tiến trình % và tuyệt đối KHÔNG gửi Authorization header.
 */
export function uploadFileToR2(
  uploadUrl: string,
  file: Blob,
  options: UploadToR2Options
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      const abortErr = new Error('Đã hủy tải ảnh lên.');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    // Header Content-Type phải khớp 100% với giá trị đã khai báo ở POST /api/loan/upload-urls
    xhr.setRequestHeader('Content-Type', options.contentType);

    const onAbort = () => {
      xhr.abort();
      const abortErr = new Error('Đã hủy tải ảnh lên.');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    options.signal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      options.signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        options.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve();
      } else {
        reject(
          new Error(
            `Tải ảnh lên Cloudflare R2 thất bại (HTTP ${xhr.status}). Vui lòng thử lại.`
          )
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error(
          'Không thể kết nối tới Cloudflare R2 (kiểm tra mạng hoặc cấu hình CORS của bucket).'
        )
      );
    };

    xhr.onabort = () => {
      cleanup();
      const abortErr = new Error('Đã hủy tải ảnh lên.');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    xhr.send(file);
  });
}

export function revokeAllSlotPreviews(slots: LoanDocSlotsMap): void {
  for (const docType of LOAN_DOC_ORDER) {
    const url = slots[docType].previewUrl;
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}
