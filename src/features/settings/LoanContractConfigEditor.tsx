import React, { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  Save,
} from 'lucide-react';
import type { LoanContractConfig } from '../../types/api';
import {
  buildUpdateLoanContractConfigPayload,
  settingsApi,
  validateLoanContractConfig,
  type LoanContractConfigErrors,
} from '../../api/settingsApi';
import { getErrorMessage } from '../../utils/errors';

interface LoanContractConfigEditorProps {
  initialConfig: LoanContractConfig;
  configExists: boolean;
  canWrite: boolean;
  onConfigSaved: (nextConfig: LoanContractConfig) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const LoanContractConfigEditor: React.FC<
  LoanContractConfigEditorProps
> = ({
  initialConfig,
  configExists,
  canWrite,
  onConfigSaved,
  onDirtyChange,
  onNotify,
}) => {
  const [draft, setDraft] = useState<LoanContractConfig>(initialConfig);
  const [touched, setTouched] = useState<
    Partial<Record<keyof LoanContractConfig, boolean>>
  >({});
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [showJsonPreview, setShowJsonPreview] = useState<boolean>(false);

  useEffect(() => {
    setDraft(initialConfig);
    setTouched({});
    setSubmitted(false);
  }, [initialConfig]);

  const isDirty = useMemo(
    () =>
      JSON.stringify(buildUpdateLoanContractConfigPayload(draft)) !==
      JSON.stringify(buildUpdateLoanContractConfigPayload(initialConfig)),
    [draft, initialConfig]
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  const errors: LoanContractConfigErrors = useMemo(
    () => validateLoanContractConfig(draft),
    [draft]
  );

  const previewJson = useMemo(() => {
    try {
      const payload = buildUpdateLoanContractConfigPayload(draft);
      return JSON.stringify(JSON.parse(payload.settingValue), null, 2);
    } catch {
      return '{}';
    }
  }, [draft]);

  const saveMutation = useMutation({
    mutationFn: (cfg: LoanContractConfig) => {
      const payload = buildUpdateLoanContractConfigPayload(cfg);
      return settingsApi.updateSetting('LoanContractConfig', payload);
    },
    onSuccess: (res, cfg) => {
      onConfigSaved(cfg);
      setTouched({});
      setSubmitted(false);
      onNotify(
        'success',
        res.message ??
          'Đã lưu cấu hình mẫu hợp đồng PDF (LoanContractConfig) và làm mới cache.'
      );
    },
    onError: (err) => {
      onNotify(
        'error',
        getErrorMessage(err, 'Không thể lưu cấu hình LoanContractConfig.')
      );
    },
  });

  const updateStrField = (key: keyof LoanContractConfig, val: string) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const updateNumField = (
    key: 'DefaultAnnualInterestRate' | 'LatePenaltyRatePercent',
    raw: string
  ) => {
    const parsed = raw === '' ? Number.NaN : Number(raw);
    setDraft((prev) => ({ ...prev, [key]: parsed }));
  };

  const markTouched = (key: keyof LoanContractConfig) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
  };

  const showError = (key: keyof LoanContractConfig): string | undefined =>
    touched[key] || submitted ? errors[key] : undefined;

  const handleReset = () => {
    setDraft(initialConfig);
    setTouched({});
    setSubmitted(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      onNotify(
        'error',
        'Vui lòng kiểm tra lại các trường cấu hình hợp đồng đang báo lỗi.'
      );
      return;
    }
    saveMutation.mutate(draft);
  };

  const isDisabled = !canWrite || saveMutation.isPending;

  return (
    <form className="vc-panel vc-contract-cfg-panel" onSubmit={handleSubmit}>
      <div className="vc-contract-cfg-head">
        <div>
          <h2 className="vc-sub-title">
            Cấu hình Mẫu Hợp đồng PDF (<code>LoanContractConfig</code>)
          </h2>
          <p className="vc-page-desc">
            Thông tin pháp nhân bên cho vay, lãi suất và phiên bản mẫu dùng khi
            render hợp đồng A4 qua QuestPDF. Áp dụng ngay sau khi lưu (không cần
            restart server).
          </p>
        </div>

        <div className="vc-header-actions">
          {!configExists && (
            <span className="vc-badge vc-badge-info">
              <Info size={12} aria-hidden="true" />
              Chưa lưu trên DB (giá trị mẫu)
            </span>
          )}
          {!canWrite && (
            <span className="vc-badge vc-badge-warning">
              <Lock size={12} aria-hidden="true" />
              Chỉ xem
            </span>
          )}
          {isDirty && canWrite && (
            <span className="vc-badge vc-badge-warning">Chưa lưu</span>
          )}
        </div>
      </div>

      <div className="vc-contract-cfg-body">
        <div className="vc-form-grid">
          <div className="vc-field vc-field-full">
            <label htmlFor="cfg-lender-name" className="vc-label">
              Tên pháp nhân bên cho vay (<code>LenderName</code>) *
            </label>
            <input
              id="cfg-lender-name"
              type="text"
              className="vc-input"
              value={draft.LenderName}
              onChange={(e) => updateStrField('LenderName', e.target.value)}
              onBlur={() => markTouched('LenderName')}
              disabled={isDisabled}
              aria-invalid={Boolean(showError('LenderName'))}
              required
            />
            {showError('LenderName') && (
              <span className="vc-inline-err" role="alert">
                <AlertTriangle size={13} aria-hidden="true" />
                {showError('LenderName')}
              </span>
            )}
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-tax-code" className="vc-label">
              Mã số thuế (<code>LenderTaxCode</code>)
            </label>
            <input
              id="cfg-tax-code"
              type="text"
              className="vc-input vc-mono"
              value={draft.LenderTaxCode}
              onChange={(e) => updateStrField('LenderTaxCode', e.target.value)}
              disabled={isDisabled}
            />
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-city" className="vc-label">
              Địa danh ký hợp đồng (<code>ContractCity</code>)
            </label>
            <input
              id="cfg-city"
              type="text"
              className="vc-input"
              value={draft.ContractCity}
              onChange={(e) => updateStrField('ContractCity', e.target.value)}
              disabled={isDisabled}
            />
          </div>

          <div className="vc-field vc-field-full">
            <label htmlFor="cfg-address" className="vc-label">
              Địa chỉ trụ sở (<code>LenderAddress</code>)
            </label>
            <input
              id="cfg-address"
              type="text"
              className="vc-input"
              value={draft.LenderAddress}
              onChange={(e) => updateStrField('LenderAddress', e.target.value)}
              disabled={isDisabled}
            />
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-rep-name" className="vc-label">
              Người đại diện (<code>LenderRepresentative</code>)
            </label>
            <input
              id="cfg-rep-name"
              type="text"
              className="vc-input"
              value={draft.LenderRepresentative}
              onChange={(e) =>
                updateStrField('LenderRepresentative', e.target.value)
              }
              disabled={isDisabled}
            />
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-rep-title" className="vc-label">
              Chức vụ người đại diện (<code>LenderRepresentativeTitle</code>)
            </label>
            <input
              id="cfg-rep-title"
              type="text"
              className="vc-input"
              value={draft.LenderRepresentativeTitle}
              onChange={(e) =>
                updateStrField('LenderRepresentativeTitle', e.target.value)
              }
              disabled={isDisabled}
            />
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-interest-rate" className="vc-label">
              Lãi suất mặc định %/năm (<code>DefaultAnnualInterestRate</code>) *
            </label>
            <input
              id="cfg-interest-rate"
              type="number"
              step="0.1"
              min={0}
              max={100}
              className="vc-input vc-tabular"
              value={
                Number.isNaN(draft.DefaultAnnualInterestRate)
                  ? ''
                  : draft.DefaultAnnualInterestRate
              }
              onChange={(e) =>
                updateNumField('DefaultAnnualInterestRate', e.target.value)
              }
              onBlur={() => markTouched('DefaultAnnualInterestRate')}
              disabled={isDisabled}
              aria-invalid={Boolean(showError('DefaultAnnualInterestRate'))}
              required
            />
            {showError('DefaultAnnualInterestRate') && (
              <span className="vc-inline-err" role="alert">
                <AlertTriangle size={13} aria-hidden="true" />
                {showError('DefaultAnnualInterestRate')}
              </span>
            )}
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-late-penalty" className="vc-label">
              Tỷ lệ lãi phạt quá hạn % (<code>LatePenaltyRatePercent</code>)
            </label>
            <input
              id="cfg-late-penalty"
              type="number"
              step="0.5"
              min={0}
              className="vc-input vc-tabular"
              value={
                Number.isNaN(draft.LatePenaltyRatePercent)
                  ? ''
                  : draft.LatePenaltyRatePercent
              }
              onChange={(e) =>
                updateNumField('LatePenaltyRatePercent', e.target.value)
              }
              onBlur={() => markTouched('LatePenaltyRatePercent')}
              disabled={isDisabled}
              aria-invalid={Boolean(showError('LatePenaltyRatePercent'))}
            />
            {showError('LatePenaltyRatePercent') && (
              <span className="vc-inline-err" role="alert">
                <AlertTriangle size={13} aria-hidden="true" />
                {showError('LatePenaltyRatePercent')}
              </span>
            )}
          </div>

          <div className="vc-field">
            <label htmlFor="cfg-template-version" className="vc-label">
              Phiên bản mẫu (<code>TemplateVersion</code>) *
            </label>
            <input
              id="cfg-template-version"
              type="text"
              className="vc-input vc-mono"
              placeholder="v1"
              value={draft.TemplateVersion}
              onChange={(e) =>
                updateStrField('TemplateVersion', e.target.value)
              }
              onBlur={() => markTouched('TemplateVersion')}
              disabled={isDisabled}
              aria-invalid={Boolean(showError('TemplateVersion'))}
              required
            />
            {showError('TemplateVersion') && (
              <span className="vc-inline-err" role="alert">
                <AlertTriangle size={13} aria-hidden="true" />
                {showError('TemplateVersion')}
              </span>
            )}
          </div>
        </div>

        {/* Collapsible JSON payload preview */}
        <div className="vc-contract-json-wrap">
          <button
            type="button"
            className="vc-btn vc-btn-secondary vc-btn-xs"
            onClick={() => setShowJsonPreview((prev) => !prev)}
            aria-expanded={showJsonPreview}
          >
            {showJsonPreview ? (
              <ChevronUp size={13} aria-hidden="true" />
            ) : (
              <ChevronDown size={13} aria-hidden="true" />
            )}
            {showJsonPreview
              ? 'Ẩn JSON payload (PascalCase)'
              : 'Xem JSON payload (PascalCase)'}
          </button>

          {showJsonPreview && (
            <pre className="vc-code-block">{previewJson}</pre>
          )}
        </div>
      </div>

      {canWrite && (
        <div className="vc-modal-footer">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={handleReset}
            disabled={!isDirty || saveMutation.isPending}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Khôi phục bản đang lưu
          </button>
          <button
            type="submit"
            className="vc-btn vc-btn-primary"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 size={14} className="vc-spin" aria-hidden="true" />
                Đang lưu...
              </>
            ) : (
              <>
                <Save size={14} aria-hidden="true" />
                Lưu cấu hình hợp đồng
              </>
            )}
          </button>
        </div>
      )}
    </form>
  );
};
