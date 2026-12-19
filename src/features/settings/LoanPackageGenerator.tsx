import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Columns,
  Copy,
  CopyPlus,
  Download,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { DeCheckRuleItem } from '../../types/api';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  buildPureMatrixJson,
  parseJsonToPureMatrix,
  type ConditionColumnMode,
  type MatrixConditionColumn,
  type MatrixTargetBinding,
  type PureMatrixRow,
} from './matrixEngine';

interface LoanPackageGeneratorProps {
  flow: string[];
  ruleConfig: DeCheckRuleItem[];
  canWrite: boolean;
  targetBinding?: MatrixTargetBinding;
  onApplyToNodeRule: (
    nodeName: string,
    ruleKey: string,
    cleanJson: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface PendingApplyState {
  nodeName: string;
  ruleKey: string;
  cleanJson: string;
  existingJson: string | undefined;
  isOverwrite: boolean;
}

const INITIAL_COLS: MatrixConditionColumn[] = [
  { id: 'col-init-1', mode: 'range' },
  { id: 'col-init-2', mode: 'range' },
];

const INITIAL_ROWS: PureMatrixRow[] = [
  {
    id: 'row-init-1',
    cells: {
      'col-init-1': { from: '500', to: '600', value: '' },
      'col-init-2': { from: '5000000', to: '20000000', value: '' },
    },
    options: ['3', '6', '12'],
  },
  {
    id: 'row-init-2',
    cells: {
      'col-init-1': { from: '601', to: '800', value: '' },
      'col-init-2': { from: '5000000', to: '50000000', value: '' },
    },
    options: ['6', '12', '24'],
  },
];

export const LoanPackageGenerator: React.FC<LoanPackageGeneratorProps> = ({
  flow,
  ruleConfig,
  canWrite,
  targetBinding,
  onApplyToNodeRule,
  onNotify,
}) => {
  const [columns, setColumns] = useState<MatrixConditionColumn[]>(INITIAL_COLS);
  const [rows, setRows] = useState<PureMatrixRow[]>(INITIAL_ROWS);
  const [optionInputs, setOptionInputs] = useState<Record<string, string>>({});
  const { copied: copiedEscaped, copy: copyToClipboard } =
    useCopyToClipboard(2000);

  // Target Node & RuleKey for 1-click Apply
  const allNodes = useMemo(() => {
    const s = new Set<string>(flow);
    ruleConfig.forEach((r) => s.add(r.NodeName));
    if (s.size === 0) s.add('CheckMatrixLoanPackage');
    return Array.from(s);
  }, [flow, ruleConfig]);

  const [targetNode, setTargetNode] = useState<string>(
    targetBinding?.nodeName || 'CheckMatrixLoanPackage'
  );
  const [targetRuleKey, setTargetRuleKey] = useState<string>(
    targetBinding?.ruleKey || 'LoanPackage'
  );

  // Import Reverse Modal
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);

  // Apply Confirmation Modal
  const [pendingApply, setPendingApply] = useState<PendingApplyState | null>(
    null
  );

  const hasOverlay = pendingApply !== null || isImportOpen;
  useBodyScrollLock(hasOverlay);
  useEscapeKey(hasOverlay, () => {
    if (pendingApply) setPendingApply(null);
    else if (isImportOpen) setIsImportOpen(false);
  });

  useEffect(() => {
    if (!targetBinding) return;
    setTargetNode(targetBinding.nodeName);
    setTargetRuleKey(targetBinding.ruleKey);

    if (targetBinding.seedJson && targetBinding.seedJson.trim()) {
      const parsed = parseJsonToPureMatrix(targetBinding.seedJson);
      if (parsed.columns.length > 0 && parsed.rows.length > 0) {
        setColumns(parsed.columns);
        setRows(parsed.rows);
      }
    }
  }, [targetBinding]);

  const existingKeysOnTargetNode = useMemo(() => {
    const entry = ruleConfig.find((r) => r.NodeName === targetNode);
    return Object.keys(entry?.Rules ?? {});
  }, [ruleConfig, targetNode]);

  // Tập hợp các option đã xuất hiện trên bảng để gợi ý bấm chọn lại nhanh (không fix cứng)
  const discoveredOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      for (const opt of r.options) {
        if (opt.trim()) set.add(opt.trim());
      }
    }
    return Array.from(set).slice(0, 12);
  }, [rows]);

  const matrixResult = useMemo(
    () => buildPureMatrixJson(columns, rows),
    [columns, rows]
  );

  // ==========================================================================
  // Column Actions (Add / Toggle Mode / Remove)
  // ==========================================================================

  const addConditionColumn = (mode: ConditionColumnMode = 'single') => {
    const newColId = `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setColumns((prev) => [...prev, { id: newColId, mode }]);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        cells: {
          ...r.cells,
          [newColId]: { from: '', to: '', value: '' },
        },
      }))
    );
  };

  const toggleColumnMode = (colId: string, nextMode: ConditionColumnMode) => {
    setColumns((prev) =>
      prev.map((c) => (c.id === colId ? { ...c, mode: nextMode } : c))
    );
    setRows((prev) =>
      prev.map((r) => {
        const cur = r.cells[colId] ?? { from: '', to: '', value: '' };
        if (
          nextMode === 'single' &&
          !cur.value.trim() &&
          cur.from.trim() &&
          cur.to.trim()
        ) {
          return {
            ...r,
            cells: {
              ...r.cells,
              [colId]: { ...cur, value: `${cur.from.trim()}_${cur.to.trim()}` },
            },
          };
        }
        if (
          nextMode === 'range' &&
          !cur.from.trim() &&
          !cur.to.trim() &&
          cur.value.includes('_')
        ) {
          const [f = '', t = ''] = cur.value.split('_');
          return {
            ...r,
            cells: {
              ...r.cells,
              [colId]: { ...cur, from: f.trim(), to: t.trim() },
            },
          };
        }
        return r;
      })
    );
  };

  const updateColumnLabel = (colId: string, label: string) => {
    setColumns((prev) =>
      prev.map((c) => (c.id === colId ? { ...c, label } : c))
    );
  };

  const removeConditionColumn = (colId: string) => {
    if (columns.length <= 1) {
      onNotify('error', 'Cần giữ ít nhất 1 cột điều kiện.');
      return;
    }
    setColumns((prev) => prev.filter((c) => c.id !== colId));
  };

  // ==========================================================================
  // Row Actions
  // ==========================================================================

  const addRow = () => {
    const emptyCells: PureMatrixRow['cells'] = {};
    for (const c of columns) {
      emptyCells[c.id] = { from: '', to: '', value: '' };
    }
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cells: emptyCells,
        options: [],
      },
    ]);
  };

  const duplicateRow = (row: PureMatrixRow) => {
    const idx = rows.findIndex((r) => r.id === row.id);
    const clone: PureMatrixRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cells: structuredClone(row.cells),
      options: [...row.options],
    };
    const next = [...rows];
    next.splice(idx + 1, 0, clone);
    setRows(next);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const updateCell = (
    rowId: string,
    colId: string,
    field: 'from' | 'to' | 'value',
    val: string
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const cur = r.cells[colId] ?? { from: '', to: '', value: '' };
        return {
          ...r,
          cells: {
            ...r.cells,
            [colId]: { ...cur, [field]: val },
          },
        };
      })
    );
  };

  const addOptionToRow = (rowId: string, rawText?: string) => {
    const source = rawText ?? optionInputs[rowId] ?? '';
    const tokens = source
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const merged = Array.from(new Set([...r.options, ...tokens]));
        return { ...r, options: merged };
      })
    );
    if (rawText === undefined) {
      setOptionInputs((prev) => ({ ...prev, [rowId]: '' }));
    }
  };

  const toggleOptionOnRow = (rowId: string, opt: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const exists = r.options.includes(opt);
        return {
          ...r,
          options: exists
            ? r.options.filter((item) => item !== opt)
            : [...r.options, opt],
        };
      })
    );
  };

  // ==========================================================================
  // Export / Import / Direct Apply
  // ==========================================================================

  const handleCopyEscapedJson = async () => {
    if (!matrixResult.isValid) {
      onNotify(
        'error',
        'Vui lòng điền đủ điều kiện và option trên bảng trước khi Copy JSON.'
      );
      return;
    }
    const ok = await copyToClipboard(matrixResult.escapedJson);
    if (ok) {
      onNotify('success', 'Đã Copy chuỗi Matrix JSON escaped vào clipboard.');
    } else {
      onNotify(
        'error',
        'Trình duyệt chặn thao tác Copy. Vui lòng bôi đen chuỗi JSON để sao chép thủ công.'
      );
    }
  };

  const handleDirectApply = () => {
    if (!matrixResult.isValid || !canWrite) return;
    const cleanNode = targetNode.trim();
    const cleanKey = targetRuleKey.trim();
    if (!cleanNode || !cleanKey) {
      onNotify('error', 'Vui lòng chọn Node và nhập tên Rule Key đích.');
      return;
    }
    const existingNode = ruleConfig.find((r) => r.NodeName === cleanNode);
    const hasKey =
      existingNode?.Rules !== undefined &&
      Object.prototype.hasOwnProperty.call(existingNode.Rules, cleanKey);
    const existingJson = hasKey ? existingNode?.Rules?.[cleanKey] : undefined;

    setPendingApply({
      nodeName: cleanNode,
      ruleKey: cleanKey,
      cleanJson: matrixResult.cleanJson,
      existingJson,
      isOverwrite: hasKey,
    });
  };

  const confirmDirectApply = () => {
    if (!pendingApply) return;
    onApplyToNodeRule(
      pendingApply.nodeName,
      pendingApply.ruleKey,
      pendingApply.cleanJson
    );
    setPendingApply(null);
  };

  const openImportModal = () => {
    const nodeObj = ruleConfig.find((r) => r.NodeName === targetNode);
    const currentJson = nodeObj?.Rules?.[targetRuleKey.trim()] ?? '';
    setImportText(currentJson);
    setImportErrors([]);
    setIsImportOpen(true);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportErrors([]);
    const parsed = parseJsonToPureMatrix(importText);
    if (parsed.columns.length === 0 || parsed.rows.length === 0) {
      setImportErrors(
        parsed.errors.length > 0
          ? parsed.errors
          : ['Không đọc được dữ liệu từ chuỗi JSON đã dán.']
      );
      return;
    }
    setColumns(parsed.columns);
    setRows(parsed.rows);
    setIsImportOpen(false);
    setImportText('');
    onNotify(
      'success',
      `Đã nạp ${parsed.rows.length} dòng (${parsed.columns.length} cột điều kiện).`
    );
  };

  return (
    <div className="vc-section">
      {/* Header */}
      <div className="vc-sub-header">
        <div>
          <h2 className="vc-sub-title">Công cụ Tạo Matrix JSON</h2>
          <p className="vc-page-desc">
            Thêm số cột điều kiện tùy ý (chọn nhập <strong>Từ _ Đến</strong>{' '}
            hoặc <strong>Giá trị đơn</strong> như <code>A1</code>,{' '}
            <code>B1</code>...) và thêm các <strong>Options</strong> trả về để
            sinh chuỗi <code>Dictionary&lt;string, string&gt;</code>.
          </p>
        </div>

        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => addConditionColumn('range')}
          >
            <Columns size={15} aria-hidden="true" />
            Thêm cột Từ_Đến
          </button>
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => addConditionColumn('single')}
          >
            <Plus size={15} aria-hidden="true" />
            Thêm cột Giá trị
          </button>
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={openImportModal}
          >
            <Download size={15} aria-hidden="true" />
            Nhập từ JSON cũ
          </button>
          <button
            type="button"
            className="vc-btn vc-btn-primary"
            onClick={addRow}
          >
            <Plus size={15} aria-hidden="true" />
            Thêm dòng
          </button>
        </div>
      </div>

      {/* Duplicate Key Warning */}
      {matrixResult.duplicateKeys.length > 0 && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            Trùng Key <code>{matrixResult.duplicateKeys.join(' | ')}</code> giữa
            2 dòng — vui lòng chỉnh lại giá trị để không bị ghi đè trong{' '}
            <code>Dictionary</code>.
          </span>
        </div>
      )}

      {/* Pure Direct Matrix Table */}
      <div className="vc-panel">
        <div className="vc-table-wrap">
          <table className="vc-table vc-matrix-table">
            <thead>
              <tr>
                <th style={{ width: '42px' }}>#</th>
                {columns.map((col, idx) => {
                  const colDisplayName =
                    col.label?.trim() || `Điều kiện ${idx + 1}`;
                  return (
                    <th key={col.id}>
                      <div className="vc-pure-col-head">
                        <div className="vc-pure-col-head-top">
                          <span className="vc-pure-col-title">
                            Điều kiện {idx + 1}
                          </span>
                          <div className="vc-pure-col-actions">
                            <div
                              className="vc-col-mode-toggle"
                              role="group"
                              aria-label={`Kiểu nhập ${colDisplayName}`}
                            >
                              <button
                                type="button"
                                className={`vc-col-mode-btn ${
                                  col.mode === 'range' ? 'is-active' : ''
                                }`}
                                onClick={() =>
                                  toggleColumnMode(col.id, 'range')
                                }
                              >
                                Từ_Đến
                              </button>
                              <button
                                type="button"
                                className={`vc-col-mode-btn ${
                                  col.mode === 'single' ? 'is-active' : ''
                                }`}
                                onClick={() =>
                                  toggleColumnMode(col.id, 'single')
                                }
                              >
                                Giá trị
                              </button>
                            </div>
                            {columns.length > 1 && (
                              <button
                                type="button"
                                className="vc-col-del-btn"
                                onClick={() => removeConditionColumn(col.id)}
                                title={`Xóa cột ${colDisplayName}`}
                                aria-label={`Xóa cột ${colDisplayName}`}
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          className="vc-col-alias-input"
                          placeholder="Gợi nhớ (tuỳ chọn)..."
                          value={col.label ?? ''}
                          onChange={(e) =>
                            updateColumnLabel(col.id, e.target.value)
                          }
                          title="Nhãn gợi nhớ cục bộ — chỉ hiển thị tại đây, không đưa vào chuỗi JSON"
                          aria-label={`Nhãn gợi nhớ cho Điều kiện ${idx + 1} (chỉ hiển thị cục bộ)`}
                        />
                      </div>
                    </th>
                  );
                })}
                <th>Giá trị trả về (Options)</th>
                <th>Key sinh ra</th>
                <th className="vc-text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 4}>
                    <div className="vc-empty-state">
                      <p className="vc-empty-title">Chưa có dòng dữ liệu nào</p>
                      <button
                        type="button"
                        className="vc-btn vc-btn-primary"
                        onClick={addRow}
                      >
                        <Plus size={15} />
                        Thêm dòng mới
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((row, rIdx) => {
                  const errs = matrixResult.rowErrors[row.id] ?? [];
                  const genKey = matrixResult.rowKeys[row.id] ?? '';
                  const isDup =
                    genKey !== '' &&
                    matrixResult.duplicateKeys.includes(genKey);

                  return (
                    <React.Fragment key={row.id}>
                      <tr
                        className={
                          errs.length > 0 || isDup ? 'vc-row-has-error' : ''
                        }
                      >
                        <td className="vc-tabular vc-muted vc-mono">
                          {rIdx + 1}
                        </td>

                        {columns.map((col, cIdx) => {
                          const cell = row.cells[col.id] ?? {
                            from: '',
                            to: '',
                            value: '',
                          };
                          const colDisplayName =
                            col.label?.trim() || `Điều kiện ${cIdx + 1}`;

                          if (col.mode === 'range') {
                            return (
                              <td key={col.id}>
                                <div className="vc-range-inputs">
                                  <input
                                    type="text"
                                    className="vc-input vc-input-compact vc-mono vc-tabular"
                                    placeholder="Từ"
                                    value={cell.from}
                                    onChange={(e) =>
                                      updateCell(
                                        row.id,
                                        col.id,
                                        'from',
                                        e.target.value
                                      )
                                    }
                                    aria-label={`Dòng ${rIdx + 1} ${colDisplayName} Từ`}
                                  />
                                  <span
                                    className="vc-range-sep vc-muted vc-mono"
                                    aria-hidden="true"
                                  >
                                    _
                                  </span>
                                  <input
                                    type="text"
                                    className="vc-input vc-input-compact vc-mono vc-tabular"
                                    placeholder="Đến"
                                    value={cell.to}
                                    onChange={(e) =>
                                      updateCell(
                                        row.id,
                                        col.id,
                                        'to',
                                        e.target.value
                                      )
                                    }
                                    aria-label={`Dòng ${rIdx + 1} ${colDisplayName} Đến`}
                                  />
                                </div>
                              </td>
                            );
                          }

                          return (
                            <td key={col.id}>
                              <input
                                type="text"
                                className="vc-input vc-input-compact vc-mono"
                                placeholder="Nhập giá trị (vd: A1, B1, 30...)"
                                value={cell.value}
                                onChange={(e) =>
                                  updateCell(
                                    row.id,
                                    col.id,
                                    'value',
                                    e.target.value
                                  )
                                }
                                aria-label={`Dòng ${rIdx + 1} ${colDisplayName}`}
                              />
                            </td>
                          );
                        })}

                        {/* Options Cell */}
                        <td>
                          <div className="vc-terms-cell">
                            {row.options.length > 0 && (
                              <div className="vc-term-chips-row">
                                {row.options.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    className="vc-term-chip is-selected vc-mono vc-tabular"
                                    onClick={() =>
                                      toggleOptionOnRow(row.id, opt)
                                    }
                                    title="Nhấn để xóa option này"
                                    aria-label={`Xóa option ${opt} ở dòng ${rIdx + 1}`}
                                  >
                                    {opt} ×
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="vc-custom-term-add">
                              <input
                                type="text"
                                className="vc-input vc-input-xs vc-mono"
                                placeholder="Nhập option (vd: 3, 6, A1...) + Enter"
                                aria-label={`Nhập option mới cho dòng ${rIdx + 1}`}
                                value={optionInputs[row.id] ?? ''}
                                onChange={(e) =>
                                  setOptionInputs((prev) => ({
                                    ...prev,
                                    [row.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addOptionToRow(row.id);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                className="vc-btn vc-btn-secondary vc-btn-xs"
                                onClick={() => addOptionToRow(row.id)}
                              >
                                + Thêm
                              </button>
                            </div>

                            {discoveredOptions.some(
                              (d) => !row.options.includes(d)
                            ) && (
                              <div className="vc-discovered-opts">
                                {discoveredOptions
                                  .filter((d) => !row.options.includes(d))
                                  .map((sug) => (
                                    <button
                                      key={sug}
                                      type="button"
                                      className="vc-sug-opt-btn vc-mono"
                                      onClick={() =>
                                        addOptionToRow(row.id, sug)
                                      }
                                      title="Chọn nhanh option đã dùng"
                                    >
                                      + {sug}
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Live Key Preview */}
                        <td className="vc-nowrap">
                          {genKey ? (
                            <code className="vc-code-pill">{genKey}</code>
                          ) : (
                            <span className="vc-text-xs vc-muted">—</span>
                          )}
                        </td>

                        {/* Row Actions */}
                        <td className="vc-text-right vc-nowrap">
                          <div className="vc-row-actions">
                            <button
                              type="button"
                              className="vc-icon-btn"
                              onClick={() => duplicateRow(row)}
                              title="Nhân bản dòng"
                              aria-label={`Nhân bản dòng ${rIdx + 1}`}
                            >
                              <CopyPlus size={15} />
                            </button>
                            <button
                              type="button"
                              className="vc-icon-btn vc-icon-btn-danger"
                              onClick={() => removeRow(row.id)}
                              title="Xóa dòng"
                              aria-label={`Xóa dòng ${rIdx + 1}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {errs.length > 0 && (
                        <tr className="vc-row-error-detail">
                          <td />
                          <td colSpan={columns.length + 3}>
                            <div className="vc-inline-err">
                              <AlertTriangle size={13} />
                              <span>{errs.join(' · ')}</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Output & Direct Apply to ANY Node.RuleKey */}
      <div className="vc-generator-bottom-grid">
        <div className="vc-panel vc-output-panel">
          <div className="vc-output-header">
            <div className="vc-output-status">
              {matrixResult.isValid ? (
                <span className="vc-badge vc-badge-success">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  Hợp lệ ({rows.length} dòng · {columns.length} cột điều kiện)
                </span>
              ) : (
                <span className="vc-badge vc-badge-danger">
                  <AlertTriangle size={13} aria-hidden="true" />
                  Chưa đủ dữ kiện sinh JSON
                </span>
              )}
              <span className="vc-output-title">
                Chuỗi JSON Escaped (<code>Dictionary&lt;string, string&gt;</code>)
              </span>
            </div>

            <button
              type="button"
              className="vc-btn vc-btn-primary vc-btn-sm"
              disabled={!matrixResult.isValid}
              onClick={() => void handleCopyEscapedJson()}
            >
              {copiedEscaped ? <Check size={14} /> : <Copy size={14} />}
              {copiedEscaped ? 'Đã Copy!' : 'Copy JSON'}
            </button>
          </div>

          <pre className="vc-code-block vc-code-output">
            {matrixResult.isValid
              ? matrixResult.escapedJson
              : '// Nhập đủ các cột điều kiện và thêm ít nhất 1 option ở mỗi dòng để sinh chuỗi JSON...'}
          </pre>
        </div>

        {/* Apply Directly to ANY Node & ANY Rule Key */}
        <div className="vc-panel vc-target-apply-panel">
          <div className="vc-ref-title">
            <ArrowUpRight size={16} aria-hidden="true" />
            <span>Gán Matrix vào Cấu hình Node bất kỳ</span>
          </div>

          <div className="vc-field">
            <label htmlFor="matrix-target-node" className="vc-label vc-text-xs">
              Node đích (<code>NodeName</code>)
            </label>
            <select
              id="matrix-target-node"
              className="vc-select vc-input-compact vc-mono"
              value={targetNode}
              onChange={(e) => {
                const nextN = e.target.value;
                setTargetNode(nextN);
                const existing = Object.keys(
                  ruleConfig.find((r) => r.NodeName === nextN)?.Rules ?? {}
                );
                if (existing.length > 0 && !existing.includes(targetRuleKey)) {
                  setTargetRuleKey(existing[0]);
                }
              }}
            >
              {allNodes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="vc-field">
            <label htmlFor="matrix-target-key" className="vc-label vc-text-xs">
              Tên chỉ số nhận Matrix (<code>Rule Key</code>)
            </label>
            <input
              id="matrix-target-key"
              type="text"
              className="vc-input vc-input-compact vc-mono"
              placeholder="Nhập tên Rule Key bất kỳ..."
              value={targetRuleKey}
              onChange={(e) => setTargetRuleKey(e.target.value)}
            />
            {existingKeysOnTargetNode.length > 0 && (
              <div className="vc-existing-keys-pills">
                {existingKeysOnTargetNode.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`vc-quick-tag-item ${
                      targetRuleKey === k ? 'is-active' : ''
                    }`}
                    onClick={() => setTargetRuleKey(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!canWrite && (
            <div className="vc-alert vc-alert-info" role="note">
              <span>
                Chế độ chỉ đọc (<code>settings:read</code>): bạn vẫn có thể dựng
                bảng xem trước và <strong>Copy JSON</strong> cục bộ, nhưng không
                thể ghi đè cấu hình máy chủ.
              </span>
            </div>
          )}

          <button
            type="button"
            className="vc-btn vc-btn-primary"
            disabled={!canWrite || !matrixResult.isValid || !targetRuleKey.trim()}
            onClick={handleDirectApply}
            title={
              canWrite
                ? undefined
                : 'Tài khoản chỉ có quyền settings:read (không thể ghi cấu hình)'
            }
          >
            <ArrowUpRight size={15} aria-hidden="true" />
            Gán vào {targetNode}.{targetRuleKey.trim() || '...'}
          </button>
        </div>
      </div>

      {/* Confirm Direct Apply Modal */}
      {pendingApply && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-apply-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingApply(null);
          }}
        >
          <div className="vc-modal">
            <div className="vc-modal-header">
              <div>
                <h2 id="confirm-apply-title" className="vc-modal-title">
                  Xác nhận gán Matrix vào cấu hình
                </h2>
                <p className="vc-modal-subtitle">
                  Đích:{' '}
                  <code className="vc-code-pill">
                    {pendingApply.nodeName}.{pendingApply.ruleKey}
                  </code>
                </p>
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setPendingApply(null)}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="vc-modal-body">
              <div className="vc-detail-status-bar">
                <span
                  className={`vc-badge ${
                    pendingApply.isOverwrite
                      ? 'vc-badge-warning'
                      : 'vc-badge-info'
                  }`}
                >
                  {pendingApply.isOverwrite
                    ? 'Ghi đè cấu hình hiện có'
                    : 'Tạo chỉ số mới'}
                </span>
                <span className="vc-text-xs vc-muted">
                  {rows.length} dòng · {columns.length} cột điều kiện
                </span>
              </div>

              {pendingApply.isOverwrite && (
                <div className="vc-alert vc-alert-warning" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>
                    Giá trị hiện tại của{' '}
                    <code>
                      {pendingApply.nodeName}.{pendingApply.ruleKey}
                    </code>{' '}
                    sẽ được thay thế trong bản nháp Rule Config. Kiểm tra kỹ
                    trước khi xác nhận.
                  </span>
                </div>
              )}

              {pendingApply.isOverwrite && (
                <div className="vc-field">
                  <span className="vc-label vc-text-xs">
                    Giá trị hiện tại (trước khi ghi đè)
                  </span>
                  <pre className="vc-code-block">
                    {pendingApply.existingJson && pendingApply.existingJson.trim()
                      ? pendingApply.existingJson
                      : '(chuỗi rỗng)'}
                  </pre>
                </div>
              )}

              <div className="vc-field">
                <span className="vc-label vc-text-xs">
                  Giá trị Matrix JSON mới sẽ áp dụng
                </span>
                <pre className="vc-code-block">{pendingApply.cleanJson}</pre>
              </div>
            </div>

            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setPendingApply(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-primary"
                onClick={confirmDirectApply}
              >
                <ArrowUpRight size={15} aria-hidden="true" />
                {pendingApply.isOverwrite
                  ? 'Xác nhận ghi đè'
                  : 'Xác nhận thêm chỉ số'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Import Modal */}
      {isImportOpen && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-json-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsImportOpen(false);
          }}
        >
          <div className="vc-modal">
            <div className="vc-modal-header">
              <div>
                <h2 id="import-json-title" className="vc-modal-title">
                  Nhập từ chuỗi Matrix JSON có sẵn
                </h2>
                <p className="vc-modal-subtitle">
                  Dán chuỗi JSON (escaped hoặc thuần) — hệ thống tự tách thành
                  các cột <code>Từ_Đến</code> / <code>Giá trị</code> và danh
                  sách <code>Options</code>.
                </p>
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setIsImportOpen(false)}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleImportSubmit}>
              <div className="vc-modal-body">
                {importErrors.length > 0 && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div>
                      <ul className="vc-error-list">
                        {importErrors.map((er, i) => (
                          <li key={i}>{er}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="vc-field">
                  <label htmlFor="import-json-textarea" className="vc-label">
                    Chuỗi JSON <code>Dictionary&lt;string, string&gt;</code>:
                  </label>
                  <textarea
                    id="import-json-textarea"
                    rows={5}
                    className="vc-textarea vc-mono"
                    placeholder='Ví dụ: {\"18_35,A1\":\"OPT_1,OPT_2\"}'
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>

              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setIsImportOpen(false)}
                >
                  Đóng
                </button>
                <button type="submit" className="vc-btn vc-btn-primary">
                  <Download size={15} aria-hidden="true" />
                  Tách ra bảng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
