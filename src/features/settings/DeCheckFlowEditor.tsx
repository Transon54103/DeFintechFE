import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  FileCheck2,
  GripVertical,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { DeCheckRuleItem } from '../../types/api';
import {
  SYSTEM_NODE_DESCRIPTIONS,
  buildUpdateFlowPayload,
  settingsApi,
  validateDeCheckFlowNodes,
} from '../../api/settingsApi';
import { ApiError } from '../../api/httpClient';

interface DeCheckFlowEditorProps {
  flow: string[];
  registeredNodes: string[];
  ruleConfig: DeCheckRuleItem[];
  canWrite: boolean;
  onFlowSaved: (nextFlow: string[]) => void;
  onEditNodeRules: (nodeName: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const DeCheckFlowEditor: React.FC<DeCheckFlowEditorProps> = ({
  flow,
  registeredNodes,
  ruleConfig,
  canWrite,
  onFlowSaved,
  onEditNodeRules,
  onDirtyChange,
  onNotify,
}) => {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draftFlow, setDraftFlow] = useState<string[]>(flow);
  const [saving, setSaving] = useState<boolean>(false);
  const [flowError, setFlowError] = useState<string | null>(null);

  // Drag & Drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Add Node modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [selectedSystemNode, setSelectedSystemNode] = useState<string>('');
  const [addError, setAddError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [nodeToDelete, setNodeToDelete] = useState<string | null>(null);

  const activeList = isEditing ? draftFlow : flow;
  const isDirty =
    isEditing && JSON.stringify(draftFlow) !== JSON.stringify(flow);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const clearDrag = () => {
      setDragIndex(null);
      setDragOverIndex(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isAddModalOpen) setIsAddModalOpen(false);
        else if (nodeToDelete) setNodeToDelete(null);
        else clearDrag();
      }
    };
    window.addEventListener('blur', clearDrag);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('blur', clearDrag);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAddModalOpen, nodeToDelete]);

  const startEditing = () => {
    if (!canWrite) return;
    setDraftFlow([...flow]);
    setFlowError(null);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraftFlow([...flow]);
    setFlowError(null);
    setIsEditing(false);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const moveNode = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftFlow.length) return;
    const next = [...draftFlow];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setDraftFlow(next);
    setFlowError(null);
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const next = [...draftFlow];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    setDraftFlow(next);
    setFlowError(null);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const openAddNodeModal = () => {
    const available = registeredNodes.find(
      (n) => !draftFlow.some((d) => d.toLowerCase() === n.toLowerCase())
    );
    setSelectedSystemNode(available ?? '');
    setAddError(null);
    setIsAddModalOpen(true);
  };

  const handleConfirmAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const candidate = selectedSystemNode.trim();

    if (!candidate) {
      setAddError('Vui lòng chọn một Node hợp lệ từ danh sách DI hệ thống.');
      return;
    }
    if (draftFlow.some((n) => n.toLowerCase() === candidate.toLowerCase())) {
      setAddError(`Node "${candidate}" đã tồn tại trong DeCheckFlow.`);
      return;
    }

    setDraftFlow([...draftFlow, candidate]);
    setFlowError(null);
    setIsAddModalOpen(false);
  };

  const confirmDeleteNode = () => {
    if (!nodeToDelete) return;
    setDraftFlow(draftFlow.filter((n) => n !== nodeToDelete));
    setNodeToDelete(null);
  };

  const handleSaveFlow = async () => {
    if (!canWrite) return;
    setFlowError(null);

    const validationErr = validateDeCheckFlowNodes(draftFlow, registeredNodes);
    if (validationErr) {
      setFlowError(validationErr);
      return;
    }

    setSaving(true);
    try {
      const payload = buildUpdateFlowPayload(draftFlow);
      const res = await settingsApi.updateSetting('DeCheckFlow', payload);
      onFlowSaved([...draftFlow]);
      setIsEditing(false);
      onNotify(
        'success',
        res.message ?? `Đã lưu DeCheckFlow (${draftFlow.length} bước).`
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Lỗi khi lưu DeCheckFlow.';
      setFlowError(msg);
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const serializedFlowJson = JSON.stringify(activeList);

  const copyFlowJson = async () => {
    await navigator.clipboard.writeText(serializedFlowJson);
    onNotify('info', 'Đã sao chép chuỗi JSON DeCheckFlow vào clipboard.');
  };

  const registeredSet = new Set(registeredNodes.map((n) => n.toLowerCase()));

  return (
    <div className="vc-section">
      <div className="vc-sub-header">
        <div>
          <h2 className="vc-sub-title">
            Luồng Phê duyệt Tuần tự (<code>DeCheckFlow</code>)
          </h2>
          <p className="vc-page-desc">
            Backend <code>appraisal-job</code> chạy lần lượt từng Node đã đăng ký
            trong <code>GET /api/settings/nodes</code>; gặp <code>REJECT</code>{' '}
            ở bước nào sẽ dừng luồng ngay tại bước đó.
          </p>
        </div>

        {canWrite && (
          <div className="vc-header-actions">
            {!isEditing ? (
              <button
                type="button"
                className="vc-btn vc-btn-primary"
                onClick={startEditing}
              >
                <Edit3 size={15} aria-hidden="true" />
                Sửa Flow
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={openAddNodeModal}
                >
                  <Plus size={15} aria-hidden="true" />
                  Thêm Node
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Hủy sửa
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-primary"
                  onClick={() => void handleSaveFlow()}
                  disabled={saving}
                >
                  <Save size={15} aria-hidden="true" />
                  {saving ? 'Đang lưu...' : 'Lưu Flow'}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {flowError && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{flowError}</span>
        </div>
      )}

      {isEditing && (
        <div className="vc-alert vc-alert-info">
          <Edit3 size={16} aria-hidden="true" />
          <span>
            Chế độ <strong>Sửa Flow</strong>: Kéo-thả thẻ hoặc dùng nút
            Lên/Xuống để đổi thứ tự. Khi gỡ một Node khỏi Flow, bộ chỉ số{' '}
            <code>Rules</code> của Node đó vẫn được giữ nguyên trong{' '}
            <code>DeCheckRuleConfig</code>.
          </span>
        </div>
      )}

      <div className="vc-panel vc-flow-canvas">
        <div className="vc-flow-endpoints">
          <div className="vc-flow-terminal is-start">
            <span className="vc-terminal-tag">Đầu vào</span>
            <strong>LoanOrder</strong>
          </div>
          <ArrowRight size={16} className="vc-muted" aria-hidden="true" />
          <div className="vc-flow-summary-pill">
            Thực thi tuần tự{' '}
            <strong className="vc-tabular">{activeList.length}</strong> Node
          </div>
          <ArrowRight size={16} className="vc-muted" aria-hidden="true" />
          <div className="vc-flow-terminal is-approve">
            <FileCheck2 size={15} aria-hidden="true" />
            <span>Tất cả APPROVE → Khởi tạo</span>
            <strong>LoanContract</strong>
          </div>
          <div className="vc-flow-terminal is-reject">
            <ShieldAlert size={15} aria-hidden="true" />
            <span>Bất kỳ REJECT → Dừng &amp; Cập nhật REJECT</span>
          </div>
        </div>

        {activeList.length === 0 ? (
          <div className="vc-empty-state">
            <p className="vc-empty-title">
              Chưa có Node nào trong <code>DeCheckFlow</code>
            </p>
            <p className="vc-empty-desc">
              Backend yêu cầu <code>DeCheckFlow</code> không được rỗng và chỉ
              chứa Node đã đăng ký trong <code>/api/settings/nodes</code>.
            </p>
            {canWrite && (
              <button
                type="button"
                className="vc-btn vc-btn-primary"
                onClick={isEditing ? openAddNodeModal : startEditing}
              >
                <Plus size={15} />
                {isEditing ? 'Thêm Node' : 'Bật Sửa Flow'}
              </button>
            )}
          </div>
        ) : (
          <ol className="vc-pipeline-list">
            {activeList.map((nodeName, idx) => {
              const catalogMeta = SYSTEM_NODE_DESCRIPTIONS[nodeName];
              const ruleEntry = ruleConfig.find(
                (r) => r.NodeName.toLowerCase() === nodeName.toLowerCase()
              );
              const ruleKeys = Object.keys(ruleEntry?.Rules ?? {});
              const isUnregistered =
                registeredNodes.length > 0 &&
                !registeredSet.has(nodeName.toLowerCase());

              const isDragSource = dragIndex === idx;
              const isDragTarget = dragOverIndex === idx && dragIndex !== idx;

              return (
                <li
                  key={nodeName}
                  className={`vc-pipeline-card ${
                    isEditing ? 'is-editable' : ''
                  } ${isDragSource ? 'is-dragging' : ''} ${
                    isDragTarget ? 'is-drop-target' : ''
                  }`}
                  draggable={isEditing}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    if (!isEditing) return;
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(idx);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                >
                  {isEditing && (
                    <div
                      className="vc-drag-handle"
                      title="Kéo thả để đổi thứ tự bước"
                      aria-hidden="true"
                    >
                      <GripVertical size={18} />
                    </div>
                  )}

                  <div className="vc-pipeline-step-badge vc-tabular">
                    <span>Bước {idx + 1}</span>
                  </div>

                  <div className="vc-pipeline-main">
                    <div className="vc-pipeline-title-row">
                      <code className="vc-node-name">{nodeName}</code>
                      {catalogMeta ? (
                        <span className="vc-node-title">
                          {catalogMeta.title}
                        </span>
                      ) : (
                        <span className="vc-badge vc-badge-neutral">
                          IDeCheckNode DI
                        </span>
                      )}
                      {isUnregistered && (
                        <span className="vc-badge vc-badge-danger">
                          <AlertTriangle size={12} aria-hidden="true" />
                          Chưa đăng ký trong /api/settings/nodes
                        </span>
                      )}
                    </div>
                    <p className="vc-pipeline-desc">
                      {catalogMeta?.description ??
                        'Node đã đăng ký trong DI container của Backend DeFintechService.'}
                    </p>

                    <div className="vc-pipeline-rules-preview">
                      {ruleKeys.length === 0 ? (
                        <span className="vc-text-xs vc-muted">
                          Chỉ số (Rules): Không có tham số
                        </span>
                      ) : (
                        ruleKeys.map((k) => {
                          const v = ruleEntry?.Rules[k] ?? '';
                          const displayV =
                            v.length > 48 ? `${v.slice(0, 48)}…` : v;
                          return (
                            <span key={k} className="vc-rule-chip">
                              <code>{k}</code>: <span>{displayV}</span>
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="vc-pipeline-actions">
                    {!isEditing ? (
                      <button
                        type="button"
                        className="vc-btn vc-btn-secondary"
                        onClick={() => onEditNodeRules(nodeName)}
                      >
                        <Settings2 size={14} aria-hidden="true" />
                        {canWrite ? 'Sửa chỉ số' : 'Xem chỉ số'}
                      </button>
                    ) : (
                      <div className="vc-reorder-group">
                        <button
                          type="button"
                          className="vc-icon-btn"
                          onClick={() => moveNode(idx, -1)}
                          disabled={idx === 0}
                          title="Chuyển lên bước trước"
                          aria-label={`Chuyển ${nodeName} lên bước ${idx}`}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="vc-icon-btn"
                          onClick={() => moveNode(idx, 1)}
                          disabled={idx === activeList.length - 1}
                          title="Chuyển xuống bước sau"
                          aria-label={`Chuyển ${nodeName} xuống bước ${idx + 2}`}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          type="button"
                          className="vc-icon-btn vc-icon-btn-danger"
                          onClick={() => setNodeToDelete(nodeName)}
                          title="Gỡ Node khỏi Flow"
                          aria-label={`Gỡ ${nodeName} khỏi DeCheckFlow`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <div className="vc-json-bar">
          <div className="vc-json-bar-label">
            <span>
              Chuỗi JSON <code>DeCheckSetting.DeCheckFlow</code> (
              <code>string[]</code>):
            </span>
            <button
              type="button"
              className="vc-btn vc-btn-ghost vc-btn-sm"
              onClick={() => void copyFlowJson()}
            >
              <Copy size={13} aria-hidden="true" />
              Copy JSON
            </button>
          </div>
          <pre className="vc-code-block">{serializedFlowJson}</pre>
        </div>
      </div>

      {/* Add Node Modal (strictly from /api/settings/nodes) */}
      {isAddModalOpen && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-node-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <div>
                <h2 id="add-node-title" className="vc-modal-title">
                  Thêm Node vào <code>DeCheckFlow</code>
                </h2>
                <p className="vc-modal-subtitle">
                  Danh sách các <code>IDeCheckNode</code> hợp lệ từ{' '}
                  <code>GET /api/settings/nodes</code>.
                </p>
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Đóng hộp thoại thêm Node"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmAddNode}>
              <div className="vc-modal-body">
                {addError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{addError}</span>
                  </div>
                )}

                {registeredNodes.length === 0 ? (
                  <div className="vc-empty-box">
                    Không có Node nào trả về từ <code>/api/settings/nodes</code>.
                  </div>
                ) : (
                  <div className="vc-catalog-list">
                    {registeredNodes.map((nodeName) => {
                      const alreadyInFlow = draftFlow.some(
                        (d) => d.toLowerCase() === nodeName.toLowerCase()
                      );
                      const isChosen = selectedSystemNode === nodeName;
                      const meta = SYSTEM_NODE_DESCRIPTIONS[nodeName];

                      return (
                        <button
                          key={nodeName}
                          type="button"
                          disabled={alreadyInFlow}
                          className={`vc-catalog-option ${
                            isChosen ? 'is-selected' : ''
                          } ${alreadyInFlow ? 'is-disabled' : ''}`}
                          onClick={() => setSelectedSystemNode(nodeName)}
                        >
                          <div className="vc-catalog-opt-top">
                            <code>{nodeName}</code>
                            {alreadyInFlow ? (
                              <span className="vc-badge vc-badge-neutral">
                                Đã có trong Flow
                              </span>
                            ) : isChosen ? (
                              <Check
                                size={15}
                                className="vc-accent-icon"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                          <span className="vc-catalog-opt-desc">
                            {meta?.title ?? 'Node đã đăng ký trong Backend DI'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={!selectedSystemNode}
                >
                  <Plus size={15} aria-hidden="true" />
                  Thêm vào cuối Flow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {nodeToDelete && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-node-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNodeToDelete(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="del-node-title" className="vc-modal-title">
                Gỡ Node khỏi luồng phê duyệt?
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setNodeToDelete(null)}
                aria-label="Đóng xác nhận gỡ Node"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <p className="vc-body-text">
                Node <code>{nodeToDelete}</code> sẽ được gỡ khỏi{' '}
                <code>DeCheckFlow</code> và không chạy khi thẩm định đơn vay mới.
              </p>
              <div className="vc-alert vc-alert-info">
                <Check size={15} aria-hidden="true" />
                <span>
                  Cấu hình chỉ số <code>Rules</code> của{' '}
                  <code>{nodeToDelete}</code> trong{' '}
                  <code>DeCheckRuleConfig</code> vẫn được giữ nguyên.
                </span>
              </div>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setNodeToDelete(null)}
              >
                Giữ trong Flow
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-danger"
                onClick={confirmDeleteNode}
              >
                <Trash2 size={15} aria-hidden="true" />
                Gỡ khỏi Flow
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
