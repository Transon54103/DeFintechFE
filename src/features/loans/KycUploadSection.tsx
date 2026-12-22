import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { LoanDocType, type LoanDocTypeValue } from '../../types/api';
import {
  LOAN_DOC_ALLOWED_TYPES,
  LOAN_DOC_META,
  LOAN_DOC_ORDER,
  formatFileSize,
  type LoanDocSlotsMap,
} from './loanDocuments';

export type SubmitStep = 'idle' | 'presigning' | 'uploading' | 'creating';

interface KycUploadSectionProps {
  slots: LoanDocSlotsMap;
  disabled?: boolean;
  submitStep: SubmitStep;
  sectionError?: string | null;
  onSelectFile: (docType: LoanDocTypeValue, file: File) => void;
  onRemoveFile: (docType: LoanDocTypeValue) => void;
  onRetryUpload?: (docType: LoanDocTypeValue) => void;
}

const STEP_LABELS: Record<Exclude<SubmitStep, 'idle'>, string> = {
  presigning: 'Đang xin đường dẫn tải ảnh bảo mật...',
  uploading: 'Đang tải ảnh ngầm lên Cloudflare R2 — bạn vẫn có thể tiếp tục nhập form...',
  creating: 'Đang xác minh ảnh và khởi tạo hồ sơ vay...',
};

export const KycUploadSection: React.FC<KycUploadSectionProps> = ({
  slots,
  disabled = false,
  submitStep,
  sectionError,
  onSelectFile,
  onRemoveFile,
  onRetryUpload,
}) => {
  const inputRefs = useRef<Record<LoanDocTypeValue, HTMLInputElement | null>>({
    SELFIE: null,
    CCCD_FRONT: null,
    CCCD_BACK: null,
  });
  const [dragOverSlot, setDragOverSlot] = useState<LoanDocTypeValue | null>(
    null
  );

  const selectedCount = LOAN_DOC_ORDER.filter(
    (docType) => slots[docType].file !== null
  ).length;
  const uploadedCount = LOAN_DOC_ORDER.filter(
    (docType) => slots[docType].status === 'uploaded'
  ).length;

  const openPicker = (docType: LoanDocTypeValue) => {
    if (disabled) return;
    inputRefs.current[docType]?.click();
  };

  const handleDrop = (
    e: React.DragEvent<HTMLDivElement>,
    docType: LoanDocTypeValue
  ) => {
    e.preventDefault();
    setDragOverSlot(null);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onSelectFile(docType, file);
    }
  };

  return (
    <div className="vc-kyc-section" aria-labelledby="kyc-upload-heading">
      <div className="vc-kyc-head">
        <div>
          <h3 id="kyc-upload-heading" className="vc-kyc-title">
            Ảnh hồ sơ định danh (Bắt buộc đủ 3 ảnh) *
          </h3>
          <p className="vc-kyc-desc">
            Định dạng JPEG, PNG hoặc WEBP · Tối đa 5 MB mỗi ảnh · Lưu trữ riêng
            tư trên Cloudflare R2.
          </p>
        </div>
        <span
          className={`vc-badge vc-tabular ${
            uploadedCount === 3
              ? 'vc-badge-success'
              : selectedCount === 3
                ? 'vc-badge-info'
                : 'vc-badge-neutral'
          }`}
        >
          {uploadedCount === 3
            ? 'Đã tải 3/3 ảnh'
            : `Đã chọn ${selectedCount}/3 ảnh`}
        </span>
      </div>

      {submitStep !== 'idle' && (
        <div
          className="vc-kyc-stepper"
          role="status"
          aria-live="polite"
        >
          <Loader2 size={14} className="vc-spin" aria-hidden="true" />
          <span>{STEP_LABELS[submitStep]}</span>
        </div>
      )}

      {sectionError && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{sectionError}</span>
        </div>
      )}

      <div className="vc-kyc-grid">
        {LOAN_DOC_ORDER.map((docType) => {
          const meta = LOAN_DOC_META[docType];
          const slot = slots[docType];
          const isSelfie = docType === LoanDocType.Selfie;
          const isDragOver = dragOverSlot === docType;
          const isError = slot.status === 'error' || Boolean(slot.error);
          const isSlotBusy = disabled || slot.status === 'uploading';

          return (
            <div
              key={docType}
              className={`vc-kyc-slot ${slot.previewUrl ? 'has-file' : ''} ${
                isDragOver ? 'is-drag-over' : ''
              } ${isError ? 'is-error' : ''} ${
                slot.status === 'uploaded' ? 'is-uploaded' : ''
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                if (!disabled) setDragOverSlot(docType);
              }}
              onDragLeave={() => setDragOverSlot(null)}
              onDrop={(e) => handleDrop(e, docType)}
            >
              <input
                ref={(el) => {
                  inputRefs.current[docType] = el;
                }}
                type="file"
                accept={LOAN_DOC_ALLOWED_TYPES.join(',')}
                capture={meta.capture}
                className="vc-sr-only"
                tabIndex={-1}
                disabled={disabled}
                aria-label={`Chọn tệp cho ${meta.label}`}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onSelectFile(docType, file);
                  }
                  // Reset để chọn lại đúng cùng file vẫn kích hoạt onChange
                  e.target.value = '';
                }}
              />

              <div className="vc-kyc-slot-label">
                {isSelfie ? (
                  <Camera size={14} aria-hidden="true" />
                ) : (
                  <CreditCard size={14} aria-hidden="true" />
                )}
                <span>{meta.shortLabel}</span>
              </div>

              {slot.previewUrl ? (
                <div className="vc-kyc-preview-wrap">
                  <img
                    src={slot.previewUrl}
                    alt={`Xem trước ${meta.label}`}
                    className="vc-kyc-preview-img"
                  />

                  {slot.status === 'uploading' && (
                    <div className="vc-kyc-upload-overlay" aria-live="polite">
                      <span className="vc-tabular">{slot.progress}%</span>
                      <div className="vc-kyc-progress-track">
                        <div
                          className="vc-kyc-progress-fill"
                          style={{ width: `${slot.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {slot.status === 'uploaded' && (
                    <div className="vc-kyc-status-pill is-done">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      <span>Đã tải lên R2</span>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="vc-kyc-drop-btn"
                  disabled={disabled}
                  onClick={() => openPicker(docType)}
                  aria-label={`Tải lên ${meta.label}`}
                >
                  <Upload size={20} aria-hidden="true" />
                  <strong>Chọn hoặc kéo ảnh</strong>
                  <span>{meta.hint}</span>
                </button>
              )}

              {slot.file && (
                <div className="vc-kyc-slot-meta">
                  <span
                    className="vc-kyc-file-size vc-tabular"
                    title={slot.file.name}
                  >
                    {formatFileSize(slot.file.size)}
                  </span>
                  <div className="vc-kyc-slot-actions">
                    {slot.status === 'error' && slot.file && onRetryUpload && (
                      <button
                        type="button"
                        className="vc-btn vc-btn-secondary vc-btn-xs"
                        disabled={isSlotBusy}
                        onClick={() => onRetryUpload(docType)}
                        aria-label={`Thử tải lại ${meta.label}`}
                      >
                        <RefreshCw size={12} aria-hidden="true" />
                        Thử lại
                      </button>
                    )}
                    <button
                      type="button"
                      className="vc-btn vc-btn-secondary vc-btn-xs"
                      disabled={disabled}
                      onClick={() => openPicker(docType)}
                      aria-label={`Đổi ${meta.label}`}
                    >
                      Đổi
                    </button>
                    <button
                      type="button"
                      className="vc-icon-btn vc-icon-btn-danger vc-kyc-del-btn"
                      disabled={disabled}
                      onClick={() => onRemoveFile(docType)}
                      aria-label={`Xóa ${meta.label}`}
                      title={`Xóa ${meta.label}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {slot.error && (
                <p className="vc-kyc-slot-error" role="alert">
                  {slot.error}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
