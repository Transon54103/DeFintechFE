import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ImageOff,
  Maximize2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import type { LoanDocTypeValue, LoanDocumentView } from '../../types/api';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  LOAN_DOC_META,
  LOAN_DOC_ORDER,
  formatFileSize,
} from './loanDocuments';

interface KycDocumentViewerProps {
  documents?: LoanDocumentView[];
  isRefreshing?: boolean;
  onRefresh: () => void;
  onLightboxOpenChange?: (isOpen: boolean) => void;
}

export const KycDocumentViewer: React.FC<KycDocumentViewerProps> = ({
  documents,
  isRefreshing = false,
  onRefresh,
  onLightboxOpenChange,
}) => {
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});
  const [activeDoc, setActiveDoc] = useState<LoanDocumentView | null>(null);
  const [rotation, setRotation] = useState<number>(0);

  // Reset trạng thái lỗi ảnh mỗi khi backend cấp viewUrl mới
  useEffect(() => {
    setFailedMap({});
  }, [documents]);

  useEffect(() => {
    onLightboxOpenChange?.(activeDoc !== null);
  }, [activeDoc, onLightboxOpenChange]);

  useEffect(() => {
    return () => {
      onLightboxOpenChange?.(false);
    };
  }, [onLightboxOpenChange]);

  const closeLightbox = () => {
    setActiveDoc(null);
    setRotation(0);
  };

  useBodyScrollLock(activeDoc !== null);
  useEscapeKey(activeDoc !== null, closeLightbox);

  const orderedDocs: LoanDocumentView[] = React.useMemo(() => {
    if (!documents || documents.length === 0) return [];
    const byType = new Map<LoanDocTypeValue, LoanDocumentView>();
    for (const d of documents) byType.set(d.docType, d);
    return LOAN_DOC_ORDER.map((t) => byType.get(t)).filter(
      (d): d is LoanDocumentView => Boolean(d)
    );
  }, [documents]);

  const hasAnyError = orderedDocs.some((d) => failedMap[d.viewUrl]);

  return (
    <section
      className="vc-kyc-viewer"
      aria-labelledby="kyc-viewer-heading"
    >
      <div className="vc-kyc-viewer-head">
        <h3 id="kyc-viewer-heading" className="vc-kyc-title">
          Ảnh hồ sơ định danh (R2)
        </h3>
        {orderedDocs.length > 0 && (
          <button
            type="button"
            className="vc-btn vc-btn-secondary vc-btn-xs"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              size={12}
              className={isRefreshing ? 'vc-spin' : ''}
              aria-hidden="true"
            />
            {hasAnyError ? 'Làm mới liên kết ảnh' : 'Cập nhật link'}
          </button>
        )}
      </div>

      {orderedDocs.length === 0 ? (
        <div className="vc-kyc-empty">
          <ImageOff size={18} aria-hidden="true" />
          <span>Hồ sơ này chưa có ảnh đính kèm.</span>
        </div>
      ) : (
        <>
          {hasAnyError && (
            <div className="vc-alert vc-alert-warning" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                Một số liên kết ảnh tạm thời (15 phút) đã hết hạn. Bấm{' '}
                <strong>Làm mới liên kết ảnh</strong> để tải lại.
              </span>
            </div>
          )}

          <div className="vc-kyc-viewer-grid">
            {orderedDocs.map((doc) => {
              const meta = LOAN_DOC_META[doc.docType] ?? {
                label: doc.docType,
                shortLabel: doc.docType,
              };
              const isFailed = Boolean(failedMap[doc.viewUrl]);

              return (
                <div key={doc.docType} className="vc-kyc-thumb-card">
                  <div className="vc-kyc-thumb-head">
                    <span>{meta.shortLabel}</span>
                    <span className="vc-muted vc-tabular">
                      {formatFileSize(doc.fileSize)}
                    </span>
                  </div>

                  {isFailed ? (
                    <div className="vc-kyc-thumb-error">
                      <ImageOff size={18} aria-hidden="true" />
                      <span>Không tải được ảnh</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="vc-kyc-thumb-btn"
                      onClick={() => {
                        setRotation(0);
                        setActiveDoc(doc);
                      }}
                      aria-label={`Phóng to ${meta.label}`}
                    >
                      <img
                        src={doc.viewUrl}
                        alt={meta.label}
                        loading="lazy"
                        className="vc-kyc-thumb-img"
                        onError={() =>
                          setFailedMap((prev) => ({
                            ...prev,
                            [doc.viewUrl]: true,
                          }))
                        }
                      />
                      <span className="vc-kyc-thumb-zoom" aria-hidden="true">
                        <Maximize2 size={13} />
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="vc-field-hint">
            Liên kết ảnh bảo mật từ Private Bucket có hiệu lực 15 phút. Bấm vào
            ảnh để phóng to hoặc xoay khi đối chiếu CCCD.
          </p>
        </>
      )}

      {activeDoc && (
        <div
          className="vc-overlay vc-lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kyc-lightbox-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLightbox();
          }}
        >
          <div className="vc-lightbox">
            <div className="vc-lightbox-header">
              <div>
                <h2 id="kyc-lightbox-title" className="vc-lightbox-title">
                  {LOAN_DOC_META[activeDoc.docType]?.label ?? activeDoc.docType}
                </h2>
                <span className="vc-text-xs vc-muted vc-tabular">
                  {activeDoc.contentType} · {formatFileSize(activeDoc.fileSize)}
                </span>
              </div>
              <div className="vc-lightbox-actions">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary vc-btn-sm"
                  onClick={() => setRotation((r) => (r - 90) % 360)}
                  aria-label="Xoay trái 90 độ"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Xoay trái
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary vc-btn-sm"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Xoay phải 90 độ"
                >
                  <RotateCw size={14} aria-hidden="true" />
                  Xoay phải
                </button>
                <button
                  type="button"
                  className="vc-icon-btn"
                  onClick={closeLightbox}
                  aria-label="Đóng xem ảnh lớn"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="vc-lightbox-stage">
              <img
                src={activeDoc.viewUrl}
                alt={
                  LOAN_DOC_META[activeDoc.docType]?.label ?? activeDoc.docType
                }
                className="vc-lightbox-img"
                style={{ transform: `rotate(${rotation}deg)` }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
