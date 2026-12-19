import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { RoleDetail } from '../../types/api';
import { rolesApi } from '../../api/rolesApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { getErrorMessage } from '../../utils/errors';
import {
  groupPermissionsByResource,
  isProtectedAdminRole,
} from '../../utils/iamGuards';

export const RolesManagementPage: React.FC = () => {
  const { session, hasPermission, isAdmin } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canWrite = hasPermission('roles:write');

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);

  // Permission checkboxes state for selected role
  const [draftPermIds, setDraftPermIds] = useState<number[]>([]);

  // Create / Edit Role Modal
  const [roleModalMode, setRoleModalMode] = useState<'create' | 'edit' | null>(
    null
  );
  const [mName, setMName] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mError, setMError] = useState<string | null>(null);

  // Delete confirmation
  const [roleToDelete, setRoleToDelete] = useState<RoleDetail | null>(null);

  const rolesBundleQuery = useQuery({
    queryKey: queryKeys.roles.bundle(),
    queryFn: async ({ signal }) => {
      const [rolesRes, permsRes] = await Promise.all([
        rolesApi.getAll(signal),
        rolesApi.getSystemPermissions(signal),
      ]);
      return {
        roles: rolesRes.data ?? [],
        permissions: permsRes.data ?? [],
      };
    },
  });

  const roles = rolesBundleQuery.data?.roles ?? [];
  const allPermissions = rolesBundleQuery.data?.permissions ?? [];
  const loading = rolesBundleQuery.isPending || rolesBundleQuery.isFetching;
  const loadError = rolesBundleQuery.error
    ? getErrorMessage(
        rolesBundleQuery.error,
        'Không thể tải danh sách vai trò.'
      )
    : null;

  useEffect(() => {
    if (roles.length === 0) return;
    setSelectedRoleId((prev) =>
      prev && roles.some((r) => r.id === prev) ? prev : roles[0].id
    );
  }, [roles]);

  const loadData = () => {
    void rolesBundleQuery.refetch();
  };

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  useEffect(() => {
    setDraftPermIds(activeRole?.permissions.map((p) => p.id) ?? []);
  }, [activeRole]);

  const groupedPermissions = useMemo(
    () => groupPermissionsByResource(allPermissions),
    [allPermissions]
  );

  const isSelectedRoleProtected = activeRole
    ? isProtectedAdminRole(activeRole.name)
    : false;
  const canEditSelectedRole = canWrite && !isSelectedRoleProtected;

  const isPermsDirty = useMemo(() => {
    if (!activeRole || !canEditSelectedRole) return false;
    const savedSorted = [...activeRole.permissions.map((p) => p.id)]
      .sort((a, b) => a - b)
      .join(',');
    const draftSorted = [...draftPermIds].sort((a, b) => a - b).join(',');
    return savedSorted !== draftSorted;
  }, [activeRole, canEditSelectedRole, draftPermIds]);

  const { confirmDiscard: confirmDiscardRolePerms } = useUnsavedChanges(
    isPermsDirty,
    'Bạn có thay đổi phân quyền chưa lưu cho vai trò này. Bạn có chắc muốn chuyển đi và bỏ qua thay đổi?'
  );

  const userPermSet = useMemo(
    () => new Set<string>(session?.permissions ?? []),
    [session?.permissions]
  );

  const openCreateModal = () => {
    setMName('');
    setMDesc('');
    setMError(null);
    setRoleModalMode('create');
  };

  const openEditModal = () => {
    if (!activeRole || isSelectedRoleProtected) return;
    setMName(activeRole.name);
    setMDesc(activeRole.description);
    setMError(null);
    setRoleModalMode('edit');
  };

  const saveRoleMutation = useMutation({
    mutationFn: async (params: {
      mode: 'create' | 'edit';
      id?: number;
      name: string;
      description?: string;
    }) => {
      if (params.mode === 'create') {
        return rolesApi.create({
          name: params.name,
          description: params.description,
        });
      }
      return rolesApi.update(params.id!, {
        name: params.name,
        description: params.description,
      });
    },
    onSuccess: async (res, params) => {
      notify(
        'success',
        res.message ??
          (params.mode === 'create'
            ? `Đã tạo vai trò "${params.name}".`
            : `Đã cập nhật vai trò "${params.name}".`)
      );
      setRoleModalMode(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
      if (params.mode === 'create' && res.data?.id) {
        setSelectedRoleId(res.data.id);
      }
    },
    onError: (err) => {
      setMError(getErrorMessage(err, 'Không thể lưu vai trò.'));
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (role: RoleDetail) => rolesApi.remove(role.id),
    onSuccess: async (res, role) => {
      notify('success', res.message ?? `Đã xóa vai trò "${role.name}".`);
      setRoleToDelete(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
    },
    onError: (err) => {
      notify('error', getErrorMessage(err, 'Không thể xóa vai trò.'));
    },
  });

  const assignPermsMutation = useMutation({
    mutationFn: (params: { id: number; name: string; permissionIds: number[] }) =>
      rolesApi.assignPermissions(params.id, {
        permissionIds: params.permissionIds,
      }),
    onSuccess: async (res, params) => {
      notify(
        'success',
        res.message ??
          `Đã lưu phân quyền cho vai trò "${params.name}" (Refresh Token của các user thuộc Role này đã được thu hồi).`
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
    },
    onError: (err) => {
      notify('error', getErrorMessage(err, 'Không thể lưu phân quyền.'));
    },
  });

  const mSubmitting = saveRoleMutation.isPending;
  const deleting = deleteRoleMutation.isPending;
  const savingPerms = assignPermsMutation.isPending;

  const hasOverlay = roleModalMode !== null || roleToDelete !== null;
  useBodyScrollLock(hasOverlay);
  useEscapeKey(hasOverlay, () => {
    if (roleToDelete && !deleting) setRoleToDelete(null);
    else if (roleModalMode && !mSubmitting) setRoleModalMode(null);
  });

  const handleSaveRoleModal = (e: React.FormEvent) => {
    e.preventDefault();
    setMError(null);
    const cleanName = mName.trim();
    if (!cleanName || cleanName.length > 50) {
      setMError('Tên vai trò phải từ 1 đến 50 ký tự.');
      return;
    }
    if (mDesc.trim().length > 255) {
      setMError('Mô tả không vượt quá 255 ký tự.');
      return;
    }
    if (!roleModalMode) return;
    saveRoleMutation.mutate({
      mode: roleModalMode,
      id: activeRole?.id,
      name: cleanName,
      description: mDesc.trim() || undefined,
    });
  };

  const handleConfirmDelete = () => {
    if (!roleToDelete) return;
    deleteRoleMutation.mutate(roleToDelete);
  };

  const handleSavePermissions = () => {
    if (!activeRole || !canEditSelectedRole) return;
    assignPermsMutation.mutate({
      id: activeRole.id,
      name: activeRole.name,
      permissionIds: draftPermIds,
    });
  };

  return (
    <div className="vc-section">
      <div className="vc-page-header">
        <div>
          <h1 className="vc-page-title">Quản lý Vai trò &amp; Quyền</h1>
          <p className="vc-page-desc">
            Thiết lập vai trò RBAC và ma trận quyền hạn qua{' '}
            <code>/api/roles</code>. Vai trò hệ thống <code>Admin</code> được
            bảo vệ khỏi chỉnh sửa hoặc xóa.
          </p>
        </div>
        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? 'vc-spin' : ''}
              aria-hidden="true"
            />
            Làm mới
          </button>
          {canWrite && (
            <button
              type="button"
              className="vc-btn vc-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} aria-hidden="true" />
              Tạo vai trò mới
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div className="vc-panel vc-drawer-loading">
          <Loader2 size={22} className="vc-spin" />
          <span>Đang tải danh sách vai trò và quyền hệ thống...</span>
        </div>
      ) : (
        <div className="vc-rules-layout">
          {/* Roles Sidebar */}
          <aside className="vc-panel vc-node-sidebar" aria-label="Danh sách Role">
            <div className="vc-sidebar-heading">Vai trò ({roles.length})</div>
            <ul className="vc-node-nav-list">
              {roles.map((r) => {
                const isSelected = r.id === activeRole?.id;
                const isProtected = isProtectedAdminRole(r.name);
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className={`vc-node-nav-btn ${
                        isSelected ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        if (r.id === selectedRoleId) return;
                        if (!confirmDiscardRolePerms()) return;
                        setSelectedRoleId(r.id);
                      }}
                    >
                      <div className="vc-node-nav-top">
                        <strong className="vc-node-nav-code">{r.name}</strong>
                        <span className="vc-count-pill vc-tabular">
                          {r.permissions.length} quyền
                        </span>
                      </div>
                      <div className="vc-node-nav-sub">
                        {isProtected ? (
                          <span className="vc-flow-tag is-active">
                            Hệ thống (Bảo vệ)
                          </span>
                        ) : (
                          <span className="vc-flow-tag">
                            {r.description || 'Vai trò tùy chỉnh'}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Active Role & Permission Matrix */}
          {activeRole && (
            <div className="vc-panel vc-rules-editor-main">
              <div className="vc-rules-editor-header">
                <div>
                  <div className="vc-rules-title-row">
                    <ShieldCheck
                      size={18}
                      style={{ color: 'var(--vc-brand)' }}
                      aria-hidden="true"
                    />
                    <span className="vc-node-name-lg">{activeRole.name}</span>
                    {isSelectedRoleProtected && (
                      <span className="vc-badge vc-badge-warning">
                        <Lock size={12} aria-hidden="true" />
                        Vai trò hệ thống (Bảo vệ)
                      </span>
                    )}
                  </div>
                  <p className="vc-pipeline-desc">
                    {activeRole.description || 'Chưa có mô tả vai trò.'}
                  </p>
                </div>

                {canEditSelectedRole && (
                  <div className="vc-header-actions">
                    <button
                      type="button"
                      className="vc-btn vc-btn-secondary"
                      onClick={openEditModal}
                    >
                      <Edit3 size={14} aria-hidden="true" />
                      Sửa thông tin
                    </button>
                    <button
                      type="button"
                      className="vc-btn vc-btn-danger"
                      onClick={() => setRoleToDelete(activeRole)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Xóa Role
                    </button>
                    <button
                      type="button"
                      className="vc-btn vc-btn-primary"
                      disabled={savingPerms}
                      onClick={() => void handleSavePermissions()}
                    >
                      <Save size={14} aria-hidden="true" />
                      {savingPerms ? 'Đang lưu...' : 'Lưu phân quyền'}
                    </button>
                  </div>
                )}
              </div>

              {isSelectedRoleProtected && (
                <div className="vc-alert vc-alert-info">
                  <Lock size={15} aria-hidden="true" />
                  <span>
                    Role hệ thống <strong>Admin</strong> luôn giữ toàn quyền và
                    không thể chỉnh sửa tên, thay đổi quyền hay xóa bỏ.
                  </span>
                </div>
              )}

              <div className="vc-perm-groups-grid">
                {Object.entries(groupedPermissions).map(([resource, items]) => (
                  <div key={resource} className="vc-perm-group-card">
                    <div className="vc-perm-group-title">{resource}</div>
                    {items.map((perm) => {
                      const checked = draftPermIds.includes(perm.id);
                      const ownerAllows =
                        isAdmin || userPermSet.has(perm.code);
                      const disabled = !canEditSelectedRole || !ownerAllows;
                      return (
                        <label
                          key={perm.id}
                          className={`vc-checkbox-row ${
                            disabled ? 'is-disabled' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={checked}
                            onChange={() =>
                              setDraftPermIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== perm.id)
                                  : [...prev, perm.id]
                              )
                            }
                          />
                          <div>
                            <code className="vc-text-xs">{perm.code}</code>
                            <div className="vc-text-xs vc-muted">
                              {perm.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Role Modal */}
      {roleModalMode && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !mSubmitting)
              setRoleModalMode(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="role-modal-title" className="vc-modal-title">
                {roleModalMode === 'create'
                  ? 'Tạo vai trò mới'
                  : 'Cập nhật vai trò'}
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setRoleModalMode(null)}
                disabled={mSubmitting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveRoleModal(e)}>
              <div className="vc-modal-body">
                {mError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} />
                    <span>{mError}</span>
                  </div>
                )}
                <div className="vc-field">
                  <label htmlFor="rm-name" className="vc-label">
                    Tên vai trò (tối đa 50 ký tự) *
                  </label>
                  <input
                    id="rm-name"
                    type="text"
                    maxLength={50}
                    className="vc-input"
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="Ví dụ: Auditor"
                    autoFocus
                    required
                  />
                </div>
                <div className="vc-field">
                  <label htmlFor="rm-desc" className="vc-label">
                    Mô tả (tối đa 255 ký tự)
                  </label>
                  <textarea
                    id="rm-desc"
                    rows={3}
                    maxLength={255}
                    className="vc-textarea"
                    value={mDesc}
                    onChange={(e) => setMDesc(e.target.value)}
                    placeholder="Mô tả phạm vi quyền của vai trò..."
                  />
                </div>
              </div>
              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setRoleModalMode(null)}
                  disabled={mSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={mSubmitting}
                >
                  {mSubmitting ? 'Đang lưu...' : 'Lưu vai trò'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Role Confirmation */}
      {roleToDelete && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-role-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting)
              setRoleToDelete(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="del-role-title" className="vc-modal-title">
                Xác nhận xóa vai trò
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setRoleToDelete(null)}
                disabled={deleting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <p className="vc-body-text">
                Bạn chắc chắn muốn xóa vai trò <strong>{roleToDelete.name}</strong>?
                Nếu vai trò đang được gán cho tài khoản nào, hệ thống sẽ từ chối
                (<code>409 Conflict</code>) cho đến khi bạn gỡ khỏi người dùng.
              </p>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setRoleToDelete(null)}
                disabled={deleting}
              >
                Giữ lại
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-danger"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                <Trash2 size={14} />
                {deleting ? 'Đang xóa...' : 'Xóa vai trò'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
