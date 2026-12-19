import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Grid,
  Plus,
  RotateCcw,
  Save,
  TableProperties,
  Trash2,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import type { DeCheckRuleItem } from '../../types/api';
import {
  SYSTEM_NODE_DESCRIPTIONS,
  buildUpdateRuleConfigPayload,
  settingsApi,
} from '../../api/settingsApi';
import { ApiError } from '../../api/httpClient';
import {
  isMatrixDictionaryString,
  parseGenericMatrixDictionary,
  type MatrixTargetBinding,
} from './matrixEngine';

interface DeCheckRuleEditorProps {
  flow: string[];
  registeredNodes: string[];
  ruleConfig: DeCheckRuleItem[];
  selectedNodeName: string;
  canWrite: boolean;
  onSelectNodeName: (nodeName: string) => void;
  onRulesSaved: (nextRules: DeCheckRuleItem[]) => void;
  onOpenMatrixBuilder: (binding: MatrixTargetBinding) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type RuleValueMode = 'scalar' | 'matrix';

interface EditableKvRow {
  id: string;
  key: string;
  value: string;
  mode: RuleValueMode;
}

function detectInitialMode(key: string, val: string): RuleValueMode {
  if (key.trim() === 'LoanPackage' || isMatrixDictionaryString(val)) {
    return 'matrix';
  }
  return 'scalar';
}

function toKvRows(rulesObj: Record<string, string>): EditableKvRow[] {
  return Object.entries(rulesObj).map(([k, v], idx) => ({
    id: `kv-${idx}-${k}`,
    key: k,
    value: v,
    mode: detectInitialMode(k, v),
  }));
}

export const DeCheckRuleEditor: React.FC<DeCheckRuleEditorProps> = ({
  flow,
  registeredNodes,
  ruleConfig,
  selectedNodeName,
  canWrite,
  onSelectNodeName,
  onRulesSaved,
  onOpenMatrixBuilder,
  onDirtyChange,
  onNotify,
}) => {
  const allNodeNames = useMemo(() => {
    const names = new Set<string>([
      ...flow,
      ...registeredNodes,
      ...ruleConfig.map((r) => r.NodeName),
    ]);
    return Array.from(names).filter(Boolean);
  }, [flow, registeredNodes, ruleConfig]);

  const activeNode = allNodeNames.includes(selectedNodeName)
    ? selectedNodeName
    : (allNodeNames[0] ?? 'CheckScoreCIC');

  const storedRuleEntry = useMemo(
    () => ruleConfig.find((r) => r.NodeName === activeNode),
    [ruleConfig, activeNode]
  );

  const [rows, setRows] = useState<EditableKvRow[]>(() =>
    toKvRows(storedRuleEntry?.Rules ?? {})
  );
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [requiredDeleteConfirm, setRequiredDeleteConfirm] =
    useState<EditableKvRow | null>(null);
  const [pendingSwitchNode, setPendingSwitchNode] = useState<string | null>(
    null
  );
  const [showFullJson, setShowFullJson] = useState<boolean>(false);

  useEffect(() => {
    const found = ruleConfig.find((r) => r.NodeName === activeNode);
    setRows(toKvRows(found?.Rules ?? {}));
    setIsDirty(false);
    setValidationErrors([]);
  }, [activeNode, ruleConfig]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (requiredDeleteConfirm) setRequiredDeleteConfirm(null);
        else if (pendingSwitchNode) setPendingSwitchNode(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [requiredDeleteConfirm, pendingSwitchNode]);

  const catalogMeta = SYSTEM_NODE_DESCRIPTIONS[activeNode];

  const requiredKeyNames = useMemo(
    () => new Set(catalogMeta?.requiredKeys.map((rk) => rk.key) ?? []),
    [catalogMeta]
  );

  const requestNodeSwitch = (nextNode: string) => {
    if (nextNode === activeNode) return;
    if (isDirty && canWrite) {
      setPendingSwitchNode(nextNode);
      return;
    }
    onSelectNodeName(nextNode);
  };

  const confirmDiscardAndSwitch = () => {
    if (!pendingSwitchNode) return;
    const target = pendingSwitchNode;
    setPendingSwitchNode(null);
    setIsDirty(false);
    onSelectNodeName(target);
  };

  const addEmptyRow = (
    prefillKey = '',
    prefillValue = '',
    mode?: RuleValueMode
  ) => {
    if (!canWrite) return;
    const resolvedMode = mode ?? detectInitialMode(prefillKey, prefillValue);
    setRows((prev) => [
      ...prev,
      {
        id: `kv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        key: prefillKey,
        value: prefillValue,
        mode: resolvedMode,
      },
    ]);
    setIsDirty(true);
  };

  const updateRow = (id: string, field: 'key' | 'value', val: string) => {
    if (!canWrite) return;
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextRow = { ...r, [field]: val };
        if (
          field === 'value' &&
          r.mode === 'scalar' &&
          isMatrixDictionaryString(val)
        ) {
          nextRow.mode = 'matrix';
        }
        return nextRow;
      })
    );
    setIsDirty(true);
    if (validationErrors.length > 0) {
      setValidationErrors([]);
    }
  };

  const updateRowMode = (id: string, nextMode: RuleValueMode) => {
    if (!canWrite) return;
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, mode: nextMode } : r))
    );
    setIsDirty(true);
    if (validationErrors.length > 0) {
      setValidationErrors([]);
    }
  };

  const handleRequestDeleteRow = (row: EditableKvRow) => {
    if (!canWrite) return;
    if (requiredKeyNames.has(row.key.trim())) {
      setRequiredDeleteConfirm(row);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    setIsDirty(true);
  };

  const confirmDeleteRequiredRow = () => {
    if (!requiredDeleteConfirm) return;
    setRows((prev) => prev.filter((r) => r.id !== requiredDeleteConfirm.id));
    setRequiredDeleteConfirm(null);
    setIsDirty(true);
  };

  const validateCurrentRows = (): {
    valid: boolean;
    errors: string[];
    normalizedDict: Record<string, string>;
  } => {
    const errors: string[] = [];
    const seen = new Set<string>();
    const normalizedDict: Record<string, string> = {};

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const trimmedKey = row.key.trim();
      let finalVal = row.value;

      if (!trimmedKey) {
        errors.push(`Dòng #${i + 1}: Rule Key không được để trống.`);
        continue;
      }
      if (seen.has(trimmedKey)) {
        errors.push(
          `Trùng lặp Rule Key "${trimmedKey}" trong cùng Node ${activeNode}.`
        );
        continue;
      }
      seen.add(trimmedKey);

      if (activeNode === 'CheckScoreCIC' && trimmedKey === 'MinCICScore') {
        const valTrim = finalVal.trim();
        if (!/^-?\d+$/.test(valTrim)) {
          errors.push(
            'CheckScoreCIC · MinCICScore phải là số nguyên hợp lệ (ví dụ: "650").'
          );
        } else {
          finalVal = valTrim;
        }
      }

      if (row.mode === 'matrix') {
        const genericMatrix = parseGenericMatrixDictionary(finalVal);
        if (!genericMatrix.valid) {
          errors.push(
            ...genericMatrix.errors.map((e) => `Chỉ số "${trimmedKey}": ${e}`)
          );
        } else {
          finalVal = genericMatrix.normalizedJson;
        }
      }

      normalizedDict[trimmedKey] = finalVal;
    }

    return {
      valid: errors.length === 0,
      errors,
      normalizedDict,
    };
  };

  const handleSaveNodeRules = async () => {
    if (!canWrite) return;
    const check = validateCurrentRows();
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }

    const exists = ruleConfig.some((r) => r.NodeName === activeNode);
    const nextConfig: DeCheckRuleItem[] = exists
      ? ruleConfig.map((r) =>
          r.NodeName === activeNode
            ? { NodeName: activeNode, Rules: check.normalizedDict }
            : r
        )
      : [...ruleConfig, { NodeName: activeNode, Rules: check.normalizedDict }];

    if (nextConfig.length === 0) {
      setValidationErrors(['DeCheckRuleConfig phải có ít nhất 1 Node rule.']);
      return;
    }

    setSaving(true);
    try {
      const payload = buildUpdateRuleConfigPayload(nextConfig);
      const res = await settingsApi.updateSetting('DeCheckRuleConfig', payload);
      onRulesSaved(nextConfig);
      setRows(toKvRows(check.normalizedDict));
      setIsDirty(false);
      setValidationErrors([]);
      onNotify(
        'success',
        res.message ?? `Đã lưu DeCheckRuleConfig cho Node "${activeNode}".`
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Lỗi khi lưu DeCheckRuleConfig.';
      setValidationErrors([msg]);
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDraft = () => {
    setRows(toKvRows(storedRuleEntry?.Rules ?? {}));
    setIsDirty(false);
    setValidationErrors([]);
  };

  const fullPayloadPreview = useMemo(() => {
    return JSON.stringify(ruleConfig, null, 2);
  }, [ruleConfig]);

  return (
    <div className="vc-section">
      <div className="vc-sub-header">
        <div>
          <h2 className="vc-sub-title">
            Chỉ số Kiểm tra Động từng Node (<code>DeCheckRuleConfig</code>)
          </h2>
          <p className="vc-page-desc">
            Mỗi chỉ số trong <code>Dictionary&lt;string, string&gt;</code> đều
            hỗ trợ chọn kiểu <strong>Giá trị đơn</strong> hoặc{' '}
            <strong>Matrix JSON</strong>. Payload gửi lên sử dụng khóa chuẩn{' '}
            <code>NodeName</code> và <code>Rules</code> (PascalCase).
          </p>
        </div>
        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => setShowFullJson(!showFullJson)}
          >
            {showFullJson ? 'Ẩn JSON tổng' : 'Xem JSON DeCheckRuleConfig'}
          </button>
        </div>
      </div>

      {showFullJson && (
        <div className="vc-panel vc-json-drawer-inline">
          <div className="vc-json-bar-label">
            <span>
              Toàn bộ cấu hình <code>DeCheckSetting.DeCheckRuleConfig</code>{' '}
              (PascalCase chuẩn <code>PUT /api/settings/DeCheckRuleConfig</code>):
            </span>
            <button
              type="button"
              className="vc-btn vc-btn-ghost vc-btn-sm"
              onClick={() => {
                void navigator.clipboard.writeText(
                  buildUpdateRuleConfigPayload(ruleConfig).settingValue
                );
                onNotify(
                  'info',
                  'Đã sao chép chuỗi JSON DeCheckRuleConfig (minified).'
                );
              }}
            >
              <Copy size={13} aria-hidden="true" />
              Copy Minified JSON
            </button>
          </div>
          <pre className="vc-code-block vc-code-block-tall">
            {fullPayloadPreview}
          </pre>
        </div>
      )}

      <div className="vc-rules-layout">
        <aside className="vc-panel vc-node-sidebar" aria-label="Danh sách Node">
          <div className="vc-sidebar-heading">Chọn Node cần chỉnh chỉ số</div>
          <ul className="vc-node-nav-list">
            {allNodeNames.map((nodeName) => {
              const stepIdx = flow.indexOf(nodeName);
              const inFlow = stepIdx !== -1;
              const entry = ruleConfig.find((r) => r.NodeName === nodeName);
              const count = Object.keys(entry?.Rules ?? {}).length;
              const isSelected = nodeName === activeNode;

              return (
                <li key={nodeName}>
                  <button
                    type="button"
                    className={`vc-node-nav-btn ${
                      isSelected ? 'is-active' : ''
                    }`}
                    onClick={() => requestNodeSwitch(nodeName)}
                  >
                    <div className="vc-node-nav-top">
                      <code className="vc-node-nav-code" title={nodeName}>
                        {nodeName}
                      </code>
                      <span className="vc-count-pill vc-tabular">
                        {count} key
                      </span>
                    </div>
                    <div className="vc-node-nav-sub">
                      {inFlow ? (
                        <span className="vc-flow-tag is-active vc-tabular">
                          Bước {stepIdx + 1} trong Flow
                        </span>
                      ) : (
                        <span className="vc-flow-tag">Ngoài Flow (Lưu trữ)</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <div className="vc-panel vc-rules-editor-main">
          <div className="vc-rules-editor-header">
            <div>
              <div className="vc-rules-title-row">
                <code className="vc-node-name-lg">{activeNode}</code>
                {flow.includes(activeNode) ? (
                  <span className="vc-badge vc-badge-success">
                    Đang chạy · Bước {flow.indexOf(activeNode) + 1}
                  </span>
                ) : (
                  <span className="vc-badge vc-badge-neutral">
                    Đang gỡ khỏi DeCheckFlow
                  </span>
                )}
                {isDirty && (
                  <span className="vc-badge vc-badge-warning">
                    Chưa lưu thay đổi
                  </span>
                )}
              </div>
              <p className="vc-pipeline-desc">
                {catalogMeta?.description ??
                  'Node mở rộng — nhận Dictionary<string, string> động từ DeCheckRuleConfig.'}
              </p>
            </div>

            {canWrite && (
              <div className="vc-header-actions">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => addEmptyRow('', '', 'scalar')}
                >
                  <Plus size={15} aria-hidden="true" />
                  Thêm chỉ số đơn
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => addEmptyRow('', '', 'matrix')}
                >
                  <Grid size={15} aria-hidden="true" />
                  Thêm chỉ số Matrix
                </button>
                {isDirty && (
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={handleResetDraft}
                    disabled={saving}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    Hoàn tác
                  </button>
                )}
                <button
                  type="button"
                  className="vc-btn vc-btn-primary"
                  onClick={() => void handleSaveNodeRules()}
                  disabled={saving}
                >
                  <Save size={15} aria-hidden="true" />
                  {saving ? 'Đang lưu...' : 'Lưu chỉ số'}
                </button>
              </div>
            )}
          </div>

          {catalogMeta && catalogMeta.requiredKeys.length > 0 && (
            <div className="vc-spec-hint-box">
              <div className="vc-spec-hint-title">
                Tham số chuẩn Backend cho <code>{activeNode}</code>:
              </div>
              {catalogMeta.requiredKeys.map((rk) => {
                const alreadyAdded = rows.some((r) => r.key.trim() === rk.key);
                return (
                  <div key={rk.key} className="vc-spec-hint-row">
                    <div>
                      <code>{rk.key}</code> —{' '}
                      <span className="vc-muted">{rk.note}</span>
                      <div className="vc-text-xs vc-mono vc-muted">
                        Parse: {rk.parseType}
                      </div>
                    </div>
                    {canWrite && !alreadyAdded && (
                      <button
                        type="button"
                        className="vc-btn vc-btn-secondary vc-btn-sm"
                        onClick={() => addEmptyRow(rk.key, rk.example)}
                      >
                        <Plus size={13} aria-hidden="true" />
                        Chèn {rk.key}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {validationErrors.length > 0 && (
            <div className="vc-alert vc-alert-danger" role="alert">
              <AlertTriangle size={17} aria-hidden="true" />
              <div className="vc-alert-content">
                <strong>Chưa thể lưu chỉ số do dữ liệu chưa hợp lệ:</strong>
                <ul className="vc-error-list">
                  {validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {rows.length === 0 ? (
            <div className="vc-empty-state">
              <p className="vc-empty-title">
                Node <code>{activeNode}</code> chưa khai báo chỉ số nào (
                <code>{'Rules: {}'}</code>)
              </p>
              <p className="vc-empty-desc">
                {canWrite
                  ? 'Thêm chỉ số đơn (chuỗi/số) hoặc chỉ số kiểu Ma trận (Dictionary<string, string>) cho Node này.'
                  : 'Node này hiện không sử dụng tham số nào.'}
              </p>
            </div>
          ) : (
            <div className="vc-kv-editor-list">
              {rows.map((row, idx) => {
                const trimmedKey = row.key.trim();
                const isMatrixMode = row.mode === 'matrix';
                const isRequired = requiredKeyNames.has(trimmedKey);

                const genericMatrixCheck =
                  isMatrixMode && row.value.trim()
                    ? parseGenericMatrixDictionary(row.value)
                    : null;

                return (
                  <div
                    key={row.id}
                    className={`vc-kv-editor-row ${
                      isMatrixMode ? 'is-matrix-row' : ''
                    }`}
                  >
                    <div className="vc-kv-key-col">
                      <label
                        htmlFor={`rk-${row.id}`}
                        className="vc-label vc-text-xs"
                      >
                        Rule Key #{idx + 1}
                        {isRequired && (
                          <span className="vc-req-tag">Bắt buộc</span>
                        )}
                      </label>
                      <input
                        id={`rk-${row.id}`}
                        type="text"
                        maxLength={100}
                        className="vc-input vc-mono"
                        readOnly={!canWrite}
                        placeholder={
                          isMatrixMode
                            ? 'Ví dụ: LoanPackage, AgeMatrix...'
                            : 'Ví dụ: MinCICScore, DedupDays...'
                        }
                        value={row.key}
                        onChange={(e) =>
                          updateRow(row.id, 'key', e.target.value)
                        }
                        onBlur={(e) =>
                          updateRow(row.id, 'key', e.target.value.trim())
                        }
                      />

                      {canWrite && (
                        <div
                          className="vc-value-mode-switch"
                          role="group"
                          aria-label={`Kiểu giá trị cho chỉ số ${trimmedKey || idx + 1}`}
                        >
                          <button
                            type="button"
                            className={`vc-mode-pill ${
                              !isMatrixMode ? 'is-active' : ''
                            }`}
                            onClick={() => updateRowMode(row.id, 'scalar')}
                          >
                            <Type size={12} aria-hidden="true" />
                            Giá trị đơn
                          </button>
                          <button
                            type="button"
                            className={`vc-mode-pill ${
                              isMatrixMode ? 'is-active' : ''
                            }`}
                            onClick={() => updateRowMode(row.id, 'matrix')}
                          >
                            <Grid size={12} aria-hidden="true" />
                            Matrix JSON
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="vc-kv-val-col">
                      <div className="vc-kv-val-header">
                        <label
                          htmlFor={`rv-${row.id}`}
                          className="vc-label vc-text-xs"
                        >
                          Rule Value (
                          <code>
                            {isMatrixMode
                              ? 'Matrix Dictionary<string, string>'
                              : 'string'}
                          </code>
                          )
                        </label>
                        {isMatrixMode && (
                          <button
                            type="button"
                            className="vc-btn vc-btn-secondary vc-btn-sm"
                            onClick={() =>
                              onOpenMatrixBuilder({
                                nodeName: activeNode,
                                ruleKey: trimmedKey || `MatrixRule_${idx + 1}`,
                                seedJson: row.value,
                              })
                            }
                          >
                            <Wand2 size={13} aria-hidden="true" />
                            {canWrite
                              ? 'Thiết kế bằng Matrix Builder'
                              : 'Xem trên Matrix Builder'}
                          </button>
                        )}
                      </div>

                      {isMatrixMode ? (
                        <>
                          <textarea
                            id={`rv-${row.id}`}
                            rows={3}
                            readOnly={!canWrite}
                            className="vc-textarea vc-mono"
                            placeholder='Dán chuỗi JSON Matrix hoặc nhấn "Thiết kế bằng Matrix Builder"...'
                            value={row.value}
                            onChange={(e) =>
                              updateRow(row.id, 'value', e.target.value)
                            }
                          />

                          {genericMatrixCheck && (
                            <div className="vc-pkg-live-feedback">
                              {genericMatrixCheck.valid ? (
                                <div className="vc-pkg-parsed-box">
                                  <div className="vc-pkg-parsed-head">
                                    <CheckCircle2
                                      size={14}
                                      className="vc-text-success"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Matrix hợp lệ (
                                      {genericMatrixCheck.entries.length} quy
                                      tắc) — Tự động chuẩn hóa JSON 2 lớp khi
                                      Lưu:
                                    </span>
                                  </div>
                                  <div className="vc-pkg-mini-chips">
                                    {genericMatrixCheck.entries.map((ent) => (
                                      <span
                                        key={ent.key}
                                        className="vc-rule-chip vc-tabular"
                                      >
                                        <TableProperties
                                          size={12}
                                          aria-hidden="true"
                                        />
                                        <code>
                                          [{ent.keyParts.join(' · ')}]
                                        </code>{' '}
                                        → <strong>{ent.value}</strong>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <span className="vc-inline-err">
                                  <AlertTriangle size={13} aria-hidden="true" />
                                  {genericMatrixCheck.errors[0]}
                                </span>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <input
                          id={`rv-${row.id}`}
                          type="text"
                          readOnly={!canWrite}
                          className="vc-input vc-mono"
                          placeholder='Nhập giá trị đơn, ví dụ: "650", "30"...'
                          value={row.value}
                          onChange={(e) =>
                            updateRow(row.id, 'value', e.target.value)
                          }
                        />
                      )}
                    </div>

                    <div className="vc-kv-del-col">
                      {canWrite && (
                        <button
                          type="button"
                          className="vc-icon-btn vc-icon-btn-danger"
                          onClick={() => handleRequestDeleteRow(row)}
                          title="Xóa chỉ số này"
                          aria-label={`Xóa chỉ số ${row.key || `dòng ${idx + 1}`}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {pendingSwitchNode && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-switch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingSwitchNode(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="unsaved-switch-title" className="vc-modal-title">
                Chưa lưu thay đổi chỉ số
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setPendingSwitchNode(null)}
                aria-label="Ở lại trang hiện tại"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <p className="vc-body-text">
                Bạn đang có thay đổi chưa lưu tại Node <code>{activeNode}</code>
                . Nếu chuyển sang <code>{pendingSwitchNode}</code> ngay bây giờ,
                các chỉnh sửa vừa nhập sẽ bị hủy.
              </p>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setPendingSwitchNode(null)}
              >
                Ở lại để lưu
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-danger"
                onClick={confirmDiscardAndSwitch}
              >
                Bỏ thay đổi &amp; Chuyển Node
              </button>
            </div>
          </div>
        </div>
      )}

      {requiredDeleteConfirm && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-req-key-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRequiredDeleteConfirm(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="del-req-key-title" className="vc-modal-title">
                Xóa chỉ số bắt buộc của Node?
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setRequiredDeleteConfirm(null)}
                aria-label="Đóng cảnh báo"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <div className="vc-alert vc-alert-warning">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  Chỉ số <code>{requiredDeleteConfirm.key}</code> là tham số bắt
                  buộc mà backend của Node <code>{activeNode}</code> sử dụng.
                </span>
              </div>
              <p className="vc-body-text">
                Xóa chỉ số này khi Node đang hoạt động trong{' '}
                <code>DeCheckFlow</code> có thể gây lỗi ở backend.
              </p>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setRequiredDeleteConfirm(null)}
              >
                Giữ lại chỉ số
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-danger"
                onClick={confirmDeleteRequiredRow}
              >
                <Trash2 size={15} aria-hidden="true" />
                Xóa chỉ số {requiredDeleteConfirm.key}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
