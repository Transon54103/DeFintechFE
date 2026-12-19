import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  LOAN_STATUS_META,
  type LoanResultCode,
  type LoanStatusCode,
} from '../../types/api';

/* ============================================================================
   1. Lifecycle Status Badge (0: Pending, 1: Processing, 2: Finishing)
   ============================================================================ */
export const StatusBadge: React.FC<{
  status: LoanStatusCode;
  showCode?: boolean;
}> = ({ status, showCode = false }) => {
  const meta = LOAN_STATUS_META[status] ?? {
    code: status,
    key: 'Unknown',
    label: `Mã ${status}`,
  };

  const variantClass =
    status === 2
      ? 'is-finishing'
      : status === 1
        ? 'is-processing'
        : 'is-pending';

  return (
    <span
      className={`vc-status-pill ${variantClass}`}
      title={`Status ${meta.code} (${meta.key}) — ${meta.label}`}
    >
      <span className="vc-status-indicator" aria-hidden="true" />
      {showCode && <code className="vc-badge-code">{meta.code}</code>}
      <span className="vc-status-text">{meta.label}</span>
    </span>
  );
};

/* ============================================================================
   2. Decision Result Badge (APPROVE, REJECT, MANUAL, CONTRACT_INT_FAIL, ERROR, INIT)
   ============================================================================ */
export const ResultBadge: React.FC<{
  result: LoanResultCode | null | undefined;
  showEnumKey?: boolean;
}> = ({ result, showEnumKey = false }) => {
  const code = (result ?? '').trim().toUpperCase();

  let variantClass = 'is-init';
  let label = 'Chờ thẩm định';

  if (code === 'APPROVE') {
    variantClass = 'is-approve';
    label = 'Phê duyệt';
  } else if (code === 'REJECT') {
    variantClass = 'is-reject';
    label = 'Từ chối';
  } else if (code === 'MANUAL') {
    variantClass = 'is-manual';
    label = 'Thẩm định thủ công';
  } else if (code === 'CONTRACT_INT_FAIL') {
    variantClass = 'is-fail';
    label = 'Lỗi khởi tạo HĐ';
  } else if (code === 'ERROR') {
    variantClass = 'is-reject';
    label = 'Lỗi xử lý';
  } else if (code === 'INIT') {
    variantClass = 'is-init';
    label = 'Khởi tạo';
  } else if (code) {
    variantClass = 'is-init';
    label = code;
  }

  return (
    <span
      className={`vc-verdict-badge ${variantClass}`}
      title={code ? `Kết quả thẩm định: ${code}` : 'Đang chờ Hangfire thẩm định'}
    >
      <span className="vc-verdict-label">{label}</span>
      {showEnumKey && code && <code className="vc-verdict-code">{code}</code>}
    </span>
  );
};

/* ============================================================================
   3. CIC Score Credit Tier Badge
   ============================================================================ */
export const CicScoreBadge: React.FC<{ score: number }> = ({ score }) => {
  const tier =
    score >= 680
      ? { cls: 'is-prime', label: 'Tốt' }
      : score >= 600
        ? { cls: 'is-standard', label: 'Đạt' }
        : { cls: 'is-subprime', label: 'Thấp' };

  return (
    <span
      className={`vc-cic-badge vc-tabular ${tier.cls}`}
      title={`Điểm tín dụng CIC: ${score} (${tier.label})`}
    >
      <span className="vc-cic-num">{score}</span>
    </span>
  );
};

/* ============================================================================
   4. Custom Rich Filter Dropdown (replaces ugly OS <select>)
   ============================================================================ */
export interface FilterOption {
  value: string;
  label: string;
  codeHint?: string;
  badge?: React.ReactNode;
  count?: number;
}

interface FilterDropdownProps {
  prefixLabel: string;
  ariaLabel: string;
  value: string;
  options: FilterOption[];
  onChange: (nextVal: string) => void;
  leadingIcon?: React.ReactNode;
}

export const FilterDropdown: React.FC<FilterDropdownProps> = ({
  prefixLabel,
  ariaLabel,
  value,
  options,
  onChange,
  leadingIcon,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const selectedOpt =
    options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className={`vc-dropdown ${open ? 'is-open' : ''} ${
        value !== 'ALL' ? 'has-filter' : ''
      }`}
    >
      <button
        type="button"
        className="vc-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
      >
        {leadingIcon && (
          <span className="vc-dropdown-icon" aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <span className="vc-dropdown-prefix">{prefixLabel}:</span>
        {value !== 'ALL' && selectedOpt?.badge ? (
          <span className="vc-dropdown-active-badge">{selectedOpt.badge}</span>
        ) : (
          <span className="vc-dropdown-value">{selectedOpt?.label}</span>
        )}
        <ChevronDown
          size={15}
          className={`vc-dropdown-chevron ${open ? 'is-rotated' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="vc-dropdown-menu"
          role="listbox"
          aria-label={ariaLabel}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`vc-dropdown-option ${
                  isSelected ? 'is-selected' : ''
                }`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <div className="vc-dropdown-opt-main">
                  {opt.badge ? (
                    opt.badge
                  ) : (
                    <span className="vc-dropdown-opt-label">{opt.label}</span>
                  )}
                  {opt.codeHint && (
                    <code className="vc-dropdown-opt-code">{opt.codeHint}</code>
                  )}
                </div>

                <div className="vc-dropdown-opt-right">
                  {opt.count !== undefined && (
                    <span className="vc-dropdown-opt-count vc-tabular">
                      {opt.count}
                    </span>
                  )}
                  {isSelected && (
                    <Check
                      size={14}
                      className="vc-dropdown-check"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
