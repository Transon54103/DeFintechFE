import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ContractPdfStatus,
  type LoanContract,
  type LoanResultCode,
} from '../../types/api';
import { isContractUrlExpired, loanApi } from '../../api/loanApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { getErrorMessage } from '../../utils/errors';
import { formatFileSize } from './loanDocuments';

interface LoanContractPanelProps {
  loanOrderId: number;
  loanResult: LoanResultCode | null;
  onOverlayOpenChange?: (isOpen: boolean) => void;
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function truncateSha(hash: string): string {
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

export const LoanContractPanel: React.FC<LoanContractPanelProps> = ({
  loanOrderId,
  loanResult,
  onOverlayOpenChange,
}) => {
  const { hasPermission } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canWrite = hasPermission('loan:write');
  const { copied: copiedSha, copy: copySha } = useCopyToClipboard(2000);

  const normalizedResult = (loanResult ?? '').trim().toUpperCase();
  const isApproved = normalizedResult === 'APPROVE';
  const shouldShowSection =
    isApproved || normalizedResult === 'CONTRACT_INT_FAIL';

  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] =
    useState<boolean>(false);

  const hasSubOverlay = pdfPreviewUrl !== null || confirmRegenerateOpen;

  useEffect(() => {
    onOverlayOpenChange?.(hasSubOverlay);
  }, [hasSubOverlay, onOverlayOpenChange]);

  useEffect(() => {
    return () => {
      onOverlayOpenChange?.(false);
    };
  }, [onOverlayOpenChange]);

  useBodyScrollLock(hasSubOverlay);
  useEscapeKey(hasSubOverlay, () => {
    if (confirmRegenerateOpen) setConfirmRegenerateOpen(false);
    else if (pdfPreviewUrl !== null) setPdfPreviewUrl(null);
  });

  const contractQuery = useQuery({
    queryKey: queryKeys.loans.contract(loanOrderId),
    queryFn: ({ signal }) => loanApi.getContract(loanOrderId, signal),
    enabled: shouldShowSection,
    staleTime: 60_000,
    refetchInterval: (query) => {
      const status = query.state.data?.pdfStatus;
      if (
        status === ContractPdfStatus.Pending ||
        status === ContractPdfStatus.Generating
      ) {
        return 4_000;
      }
      return false;
    },
    refetchIntervalInBackground: false,
  });

  const contract = contractQuery.data ?? null;

  const generateMutation = useMutation({
    mutationFn: (forceRegenerate: boolean) =>
      loanApi.generateContract(loanOrderId, { forceRegenerate }),
    onSuccess: (res, forceRegenerate) => {
      setConfirmRegenerateOpen(false);
      if (res.data) {
        queryClient.setQueryData(
          queryKeys.loans.contract(loanOrderId),
          res.data
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.loans.contract(loanOrderId),
        });
      }
      notify(
        'success',
        res.message ??
          (forceRegenerate
            ? 'Đã yêu cầu tạo lại file PDF hợp đồng mới.'
            : 'Đã tạo file PDF hợp đồng thành công.')
      );
    },
    onError: (err) => {
      setConfirmRegenerateOpen(false);
      notify(
        'error',
        getErrorMessage(err, 'Không thể tạo file PDF hợp đồng.')
      );
    },
  });

  if (!shouldShowSection) {
    return null;
  }

  const ensureFreshContract = async (): Promise<LoanContract | null> => {
    if (contract && !isContractUrlExpired(contract.urlExpiresAt)) {
      return contract;
    }
    const refreshed = await contractQuery.refetch();
    return refreshed.data ?? null;
  };

  const handleOpenPreview = async () => {
    const fresh = await ensureFreshContract();
    if (!fresh?.viewUrl) {
      notify(
        'error',
        'Chưa lấy được đường dẫn xem trước PDF. Vui lòng thử làm mới.'
      );
      return;
    }
    setPdfPreviewUrl(fresh.viewUrl);
  };

  const handleDownloadPdf = async () => {
    const fresh = await ensureFreshContract();
    if (!fresh?.downloadUrl) {
      notify(
        'error',
        'Chưa lấy được đường dẫn tải xuống PDF. Vui lòng thử làm mới.'
      );
      return;
    }
    const link = document.createElement('a');
    link.href = fresh.downloadUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.download = `${fresh.contractCode}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopySha = async (sha: string) => {
    const ok = await copySha(sha);
    if (ok) {
      notify('success', 'Đã sao chép mã kiểm tra SHA-256.');
    } else {
      notify(
        'error',
        'Trình duyệt chặn thao tác sao chép. Vui lòng sao chép thủ công.'
      );
    }
  };

  const urlExpired =
    contract?.pdfStatus === ContractPdfStatus.Ready &&
    isContractUrlExpired(contract.urlExpiresAt);

  return (
    <section
      className="vc-contract-section"
      aria-labelledby="loan-contract-heading"
    >
      <div className="vc-contract-head">
        <div className="vc-contract-head-title">
          <FileText size={16} aria-hidden="true" />
          <h3 id="loan-contract-heading" className="vc-kyc-title">
            Hợp đồng vay PDF
          </h3>
        </div>

        <button
          type="button"
          className="vc-btn vc-btn-secondary vc-btn-xs"
          onClick={() => void contractQuery.refetch()}
          disabled={contractQuery.isFetching}
        >
          <RefreshCw
            size={12}
            className={contractQuery.isFetching ? 'vc-spin' : ''}
            aria-hidden="true"
          />
          {urlExpired ? 'Làm mới link' : 'Cập nhật'}
        </button>
      </div>

      {contractQuery.isPending ? (
        <div className="vc-contract-state" role="status">
          <Loader2 size={16} className="vc-spin" aria-hidden="true" />
          <span>Đang kiểm tra hợp đồng PDF...</span>
        </div>
      ) : contractQuery.error ? (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div className="vc-alert-content">
            <strong>Không tải được thông tin hợp đồng</strong>
            <div>
              {getErrorMessage(
                contractQuery.error,
                'Lỗi kết nối GET /api/loan/{id}/contract.'
              )}
            </div>
          </div>
        </div>
      ) : !contract ? (
        <div className="vc-contract-empty">
          <p className="vc-contract-empty-text">
            Đơn vay chưa có bản ghi hợp đồng PDF.
          </p>
          {isApproved && canWrite && (
            <button
              type="button"
              className="vc-btn vc-btn-primary vc-btn-sm"
              onClick={() => generateMutation.mutate(false)}
              disabled={generateMutation.isPending}
            >
              {generateMutation.isPending ? (
                <>
                  <Loader2 size={14} className="vc-spin" aria-hidden="true" />
                  Đang tạo PDF...
                </>
              ) : (
                <>
                  <FileText size={14} aria-hidden="true" />
                  Tạo hợp đồng PDF
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <div className="vc-contract-body">
          <div className="vc-contract-status-row">
            <span className="vc-code-pill">{contract.contractCode}</span>
            <span className="vc-badge vc-badge-neutral">
              {contract.templateVersion}
            </span>
            {contract.pdfStatus === ContractPdfStatus.Ready && (
              <span className="vc-badge vc-badge-success">PDF sẵn sàng</span>
            )}
            {(contract.pdfStatus === ContractPdfStatus.Pending ||
              contract.pdfStatus === ContractPdfStatus.Generating) && (
              <span className="vc-badge vc-badge-info" role="status">
                <Loader2 size={12} className="vc-spin" aria-hidden="true" />
                {contract.pdfStatus === ContractPdfStatus.Pending
                  ? 'Đang chờ tạo PDF'
                  : 'Đang render & tải lên R2'}
              </span>
            )}
            {contract.pdfStatus === ContractPdfStatus.Failed && (
              <span className="vc-badge vc-badge-danger">Tạo PDF thất bại</span>
            )}
          </div>

          <div className="vc-contract-meta-grid">
            <div className="vc-kv-item">
              <span className="vc-kv-label">Lãi suất năm</span>
              <strong className="vc-contract-meta-val vc-tabular">
                {contract.interestRate}% / năm
              </strong>
            </div>
            <div className="vc-kv-item">
              <span className="vc-kv-label">Dung lượng PDF</span>
              <strong className="vc-contract-meta-val vc-tabular">
                {contract.pdfFileSize
                  ? formatFileSize(contract.pdfFileSize)
                  : '—'}
              </strong>
            </div>
            <div className="vc-kv-item">
              <span className="vc-kv-label">Thời điểm xuất</span>
              <span className="vc-contract-meta-sub vc-tabular">
                {formatDateTimeShort(contract.generatedAt)}
              </span>
            </div>
            <div className="vc-kv-item">
              <span className="vc-kv-label">Hạn link tạm (15p)</span>
              <span className="vc-contract-meta-sub vc-tabular">
                {contract.urlExpiresAt
                  ? urlExpired
                    ? 'Đã hết hạn'
                    : formatDateTimeShort(contract.urlExpiresAt)
                  : '—'}
              </span>
            </div>
          </div>

          {contract.pdfSha256 && (
            <div className="vc-sha-row">
              <span className="vc-kv-label">SHA-256</span>
              <code className="vc-sha-code" title={contract.pdfSha256}>
                {truncateSha(contract.pdfSha256)}
              </code>
              <button
                type="button"
                className="vc-btn vc-btn-secondary vc-btn-xs"
                onClick={() => void handleCopySha(contract.pdfSha256!)}
                aria-label="Sao chép mã băm SHA-256"
              >
                {copiedSha ? (
                  <Check size={12} aria-hidden="true" />
                ) : (
                  <Copy size={12} aria-hidden="true" />
                )}
                {copiedSha ? 'Đã chép' : 'Sao chép'}
              </button>
            </div>
          )}

          {contract.pdfStatus === ContractPdfStatus.Failed && (
            <div className="vc-alert vc-alert-danger" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <div className="vc-alert-content">
                <strong>Chi tiết lỗi sinh hợp đồng</strong>
                <div>
                  {contract.errorMessage ||
                    'Render PDF hoặc tải lên Cloudflare R2 thất bại.'}
                </div>
                {isApproved && canWrite && (
                  <div className="vc-alert-actions">
                    <button
                      type="button"
                      className="vc-btn vc-btn-secondary vc-btn-sm"
                      onClick={() => generateMutation.mutate(false)}
                      disabled={generateMutation.isPending}
                    >
                      <RefreshCw
                        size={13}
                        className={generateMutation.isPending ? 'vc-spin' : ''}
                        aria-hidden="true"
                      />
                      Thử tạo lại PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {(contract.pdfStatus === ContractPdfStatus.Pending ||
            contract.pdfStatus === ContractPdfStatus.Generating) && (
            <p className="vc-field-hint">
              Hệ thống đang tự động kiểm tra trạng thái mỗi 4 giây cho tới khi
              file PDF sẵn sàng.
            </p>
          )}

          {contract.pdfStatus === ContractPdfStatus.Ready && (
            <div className="vc-contract-actions">
              <button
                type="button"
                className="vc-btn vc-btn-primary vc-btn-sm"
                onClick={() => void handleOpenPreview()}
                disabled={contractQuery.isFetching}
              >
                <Eye size={14} aria-hidden="true" />
                Xem hợp đồng PDF
              </button>

              <button
                type="button"
                className="vc-btn vc-btn-secondary vc-btn-sm"
                onClick={() => void handleDownloadPdf()}
                disabled={contractQuery.isFetching}
              >
                <Download size={14} aria-hidden="true" />
                Tải xuống PDF
              </button>

              {isApproved && canWrite && (
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary vc-btn-sm"
                  onClick={() => setConfirmRegenerateOpen(true)}
                  disabled={generateMutation.isPending}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Tạo lại PDF
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* PDF Inline Preview Modal */}
      {pdfPreviewUrl && contract && (
        <div
          className="vc-overlay vc-pdf-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-preview-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPdfPreviewUrl(null);
          }}
        >
          <div className="vc-pdf-modal">
            <div className="vc-pdf-modal-header">
              <div>
                <h2 id="pdf-preview-title" className="vc-lightbox-title">
                  Hợp đồng {contract.contractCode}
                </h2>
                <span className="vc-text-xs vc-muted">
                  {contract.fullName} · Phiên bản {contract.templateVersion}
                </span>
              </div>
              <div className="vc-lightbox-actions">
                <a
                  href={pdfPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vc-btn vc-btn-secondary vc-btn-sm"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Mở tab mới
                </a>
                <button
                  type="button"
                  className="vc-btn vc-btn-primary vc-btn-sm"
                  onClick={() => void handleDownloadPdf()}
                >
                  <Download size={14} aria-hidden="true" />
                  Tải xuống
                </button>
                <button
                  type="button"
                  className="vc-icon-btn"
                  onClick={() => setPdfPreviewUrl(null)}
                  aria-label="Đóng xem trước hợp đồng PDF"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="vc-pdf-stage">
              <iframe
                src={pdfPreviewUrl}
                title={`Xem trước hợp đồng ${contract.contractCode}`}
                className="vc-pdf-iframe"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirm Force Regenerate Modal */}
      {confirmRegenerateOpen && contract && (
        <div
          className="vc-overlay vc-pdf-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="regen-contract-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !generateMutation.isPending) {
              setConfirmRegenerateOpen(false);
            }
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="regen-contract-title" className="vc-modal-title">
                Xác nhận tạo lại PDF hợp đồng
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setConfirmRegenerateOpen(false)}
                disabled={generateMutation.isPending}
                aria-label="Đóng hộp thoại xác nhận tạo lại PDF"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <div className="vc-alert vc-alert-warning" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  Thao tác này gửi <code>forceRegenerate: true</code> để render
                  lại file PDF mới theo cấu hình <code>LoanContractConfig</code>{' '}
                  hiện tại và cập nhật mã <code>SHA-256</code> của hợp đồng{' '}
                  <code>{contract.contractCode}</code>.
                </span>
              </div>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setConfirmRegenerateOpen(false)}
                disabled={generateMutation.isPending}
              >
                Giữ bản hiện tại
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-primary"
                onClick={() => generateMutation.mutate(true)}
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2 size={14} className="vc-spin" aria-hidden="true" />
                    Đang tạo lại...
                  </>
                ) : (
                  <>
                    <RefreshCw size={14} aria-hidden="true" />
                    Xác nhận tạo lại
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
