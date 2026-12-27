import React, { useMemo, useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AssignUserRolesRequest,
  CreateUserRequest,
  UpdateUserRequest,
  UserDetail,
  UserSummary,
} from '../../types/api';
import { usersApi } from '../../api/usersApi';
import { rolesApi } from '../../api/rolesApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { resolveTotalPages, usePagination } from '../../hooks/usePagination';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { getErrorMessage } from '../../utils/errors';
import { canAssignRole, canToggleUserLock } from '../../utils/iamGuards';

function formatDate(iso?: string): string {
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

export const UsersManagementPage: React.FC = () => {
  const { session, hasPermission, isAdmin } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canWrite = hasPermission('users:write');
  const canReadRoles = hasPermission('roles:read');

  const {
    pageNumber,
    pageSize,
    setPageNumber,
    setPageSize,
  } = usePagination({ initialPage: 1, initialPageSize: 20 });

  // Detail Drawer
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  // Create User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cUsername, setCUsername] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cFullName, setCFullName] = useState('');
  const [cRoleIds, setCRoleIds] = useState<number[]>([]);
  const [cError, setCError] = useState<string | null>(null);

  // Edit User Modal (fullName & isActive)
  const [editUser, setEditUser] = useState<UserSummary | null>(null);
  const [eFullName, setEFullName] = useState('');
  const [eIsActive, setEIsActive] = useState(true);
  const [eError, setEError] = useState<string | null>(null);

  // Assign Roles Modal
  const [roleTargetUser, setRoleTargetUser] = useState<UserSummary | null>(
    null
  );
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [rError, setRError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(pageNumber, pageSize),
    queryFn: async ({ signal }) => {
      const res = await usersApi.getList(pageNumber, pageSize, signal);
      return res.data ?? { data: [], totalRecords: 0, pageNumber, pageSize };
    },
    placeholderData: keepPreviousData,
  });

  const users = usersQuery.data?.data ?? [];
  const totalRecords = usersQuery.data?.totalRecords ?? 0;
  const loading = usersQuery.isPending || usersQuery.isFetching;
  const loadError = usersQuery.error
    ? getErrorMessage(
        usersQuery.error,
        'Không thể tải danh sách người dùng.'
      )
    : null;

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles.list(),
    queryFn: async ({ signal }) => (await rolesApi.getAll(signal)).data ?? [],
    enabled: canReadRoles || canWrite,
  });

  const availableRoles = rolesQuery.data ?? [];

  const detailQuery = useQuery({
    queryKey: queryKeys.users.detail(selectedUserId ?? -1),
    queryFn: async ({ signal }) => {
      const res = await usersApi.getById(selectedUserId!, signal);
      if (!res.data) {
        throw new Error(`Không tải được chi tiết user #${selectedUserId}.`);
      }
      return res.data;
    },
    enabled: selectedUserId !== null,
  });

  const selectedUser: UserDetail | null = detailQuery.data ?? null;
  const detailLoading = detailQuery.isPending && selectedUserId !== null;
  const setSelectedUser = (u: UserDetail | null) => {
    setSelectedUserId(u ? u.id : null);
  };

  const totalPages = resolveTotalPages(
    usersQuery.data?.totalPages,
    totalRecords,
    pageSize
  );

  const loadUsers = () => {
    void usersQuery.refetch();
  };

  const openUserDetail = (id: number) => {
    setSelectedUserId(id);
  };

  const createUserMutation = useMutation({
    mutationFn: (payload: CreateUserRequest) => usersApi.create(payload),
    onSuccess: async (res, payload) => {
      notify(
        'success',
        res.message ?? `Đã tạo tài khoản "${payload.username}" thành công.`
      );
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (err) => {
      setCError(getErrorMessage(err, 'Không thể tạo tài khoản.'));
    },
  });

  const editUserMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserRequest }) =>
      usersApi.update(id, payload),
    onSuccess: async (res) => {
      notify(
        'success',
        res.message ??
          `Đã cập nhật thông tin tài khoản "${editUser?.username ?? ''}".`
      );
      setEditUser(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (err) => {
      setEError(getErrorMessage(err, 'Không thể cập nhật người dùng.'));
    },
  });

  const assignRolesMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: AssignUserRolesRequest;
    }) => usersApi.assignRoles(id, payload),
    onSuccess: async (res) => {
      notify(
        'success',
        res.message ??
          `Đã cập nhật vai trò cho "${roleTargetUser?.username ?? ''}" (Refresh Token của tài khoản đã được thu hồi).`
      );
      setRoleTargetUser(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (err) => {
      setRError(getErrorMessage(err, 'Không thể gán vai trò.'));
    },
  });

  const cSubmitting = createUserMutation.isPending;
  const eSubmitting = editUserMutation.isPending;
  const rSubmitting = assignRolesMutation.isPending;

  const hasOverlay =
    selectedUserId !== null ||
    createOpen ||
    editUser !== null ||
    roleTargetUser !== null;
  useBodyScrollLock(hasOverlay);
  useEscapeKey(hasOverlay, () => {
    if (roleTargetUser && !rSubmitting) setRoleTargetUser(null);
    else if (editUser && !eSubmitting) setEditUser(null);
    else if (createOpen && !cSubmitting) setCreateOpen(false);
    else if (selectedUserId !== null) setSelectedUserId(null);
  });

  const openCreate = () => {
    setCUsername('');
    setCPassword('');
    setCFullName('');
    setCRoleIds([]);
    setCError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCError(null);

    const u = cUsername.trim();
    if (!u || u.length > 100) {
      setCError('Tên đăng nhập phải từ 1 đến 100 ký tự.');
      return;
    }
    if (!cPassword || cPassword.length < 8 || cPassword.length > 200) {
      setCError('Mật khẩu phải từ 8 đến 200 ký tự.');
      return;
    }
    if (cFullName.trim().length > 200) {
      setCError('Họ tên không vượt quá 200 ký tự.');
      return;
    }

    createUserMutation.mutate({
      username: u,
      password: cPassword,
      fullName: cFullName.trim() || undefined,
      roleIds: cRoleIds.length > 0 ? cRoleIds : undefined,
    });
  };

  const openEdit = (u: UserSummary) => {
    setEditUser(u);
    setEFullName(u.fullName);
    setEIsActive(u.isActive);
    setEError(null);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEError(null);
    editUserMutation.mutate({
      id: editUser.id,
      payload: {
        fullName: eFullName.trim() || undefined,
        isActive: eIsActive,
      },
    });
  };

  const openAssignRoles = (u: UserSummary) => {
    setRoleTargetUser(u);
    const matchedIds = availableRoles
      .filter((r) => u.roles.includes(r.name))
      .map((r) => r.id);
    setSelectedRoleIds(matchedIds);
    setRError(null);
  };

  const handleAssignRolesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTargetUser) return;
    setRError(null);
    assignRolesMutation.mutate({
      id: roleTargetUser.id,
      payload: { roleIds: selectedRoleIds },
    });
  };

  const canSelfLockTarget = useMemo(
    () => (editUser ? canToggleUserLock(session?.userId, editUser.id) : true),
    [editUser, session?.userId]
  );

  return (
    <div className="vc-section">
      <div className="vc-page-header">
        <div>
          <h1 className="vc-page-title">Quản lý Người dùng</h1>
          <p className="vc-page-desc">
            Quản trị tài khoản truy cập qua <code>/api/users</code>. Khóa tài
            khoản hoặc thay đổi Role sẽ thu hồi toàn bộ Refresh Token của tài
            khoản đó.
          </p>
        </div>
        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => void loadUsers()}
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
              onClick={openCreate}
            >
              <UserPlus size={16} aria-hidden="true" />
              Tạo tài khoản mới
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

      <div className="vc-panel">
        <div className="vc-table-wrap">
          <table className="vc-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Username</th>
                <th>Họ và tên</th>
                <th>Trạng thái</th>
                <th>Vai trò (Roles)</th>
                <th>Cập nhật</th>
                <th className="vc-text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={`u-skel-${i}`}>
                    <td colSpan={7}>
                      <div className="vc-skeleton-row" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="vc-empty-state">
                      <p className="vc-empty-title">Không có tài khoản nào</p>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = session?.userId === u.id;
                  return (
                    <tr
                      key={u.id}
                      className="vc-clickable-row"
                      onClick={() => void openUserDetail(u.id)}
                    >
                      <td className="vc-mono vc-tabular vc-muted">#{u.id}</td>
                      <td>
                        <span className="vc-code-pill">{u.username}</span>
                        {isSelf && (
                          <span
                            className="vc-badge vc-badge-info"
                            style={{ marginLeft: '0.4rem' }}
                          >
                            Bạn
                          </span>
                        )}
                      </td>
                      <td className="vc-font-medium">{u.fullName || '—'}</td>
                      <td>
                        {u.isActive ? (
                          <span className="vc-badge vc-badge-success">
                            <Unlock size={12} aria-hidden="true" />
                            Đang hoạt động
                          </span>
                        ) : (
                          <span className="vc-badge vc-badge-danger">
                            <Lock size={12} aria-hidden="true" />
                            Đã khóa
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="vc-user-role-pills">
                          {u.roles.length === 0 ? (
                            <span className="vc-text-xs vc-muted">
                              Chưa gán Role
                            </span>
                          ) : (
                            u.roles.map((r) => (
                              <span
                                key={r}
                                className="vc-badge vc-badge-neutral"
                              >
                                {r}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="vc-tabular vc-text-xs vc-muted">
                        {formatDate(u.updatedAt)}
                      </td>
                      <td className="vc-text-right vc-nowrap">
                        {canWrite && (
                          <div
                            className="vc-row-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="vc-btn vc-btn-secondary vc-btn-xs"
                              onClick={() => openEdit(u)}
                            >
                              <Edit3 size={12} aria-hidden="true" />
                              Sửa / Khóa
                            </button>
                            <button
                              type="button"
                              className="vc-btn vc-btn-secondary vc-btn-xs"
                              onClick={() => openAssignRoles(u)}
                              disabled={availableRoles.length === 0}
                            >
                              <Shield size={12} aria-hidden="true" />
                              Gán Role
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server Pagination Footer */}
        <div className="vc-pagination-bar">
          <span className="vc-text-xs vc-muted vc-tabular">
            Tổng <strong>{totalRecords}</strong> tài khoản · Trang{' '}
            <strong>{pageNumber}</strong> / {totalPages}
          </span>
          <div className="vc-pagination-controls">
            <select
              className="vc-select vc-input-compact"
              style={{ minWidth: '120px' }}
              aria-label="Số bản ghi mỗi trang"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
              }}
            >
              <option value={10}>10 / trang</option>
              <option value={20}>20 / trang</option>
              <option value={50}>50 / trang</option>
              <option value={100}>100 / trang</option>
            </select>
            <button
              type="button"
              className="vc-icon-btn"
              disabled={pageNumber <= 1 || loading}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="vc-icon-btn"
              disabled={pageNumber >= totalPages || loading}
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              aria-label="Trang sau"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* User Detail Drawer */}
      {(selectedUser || detailLoading) && (
        <div
          className="vc-overlay vc-drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết người dùng"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUser(null);
          }}
        >
          <aside className="vc-drawer">
            <div className="vc-drawer-header">
              <div>
                <h2 className="vc-drawer-title">
                  {selectedUser?.fullName || selectedUser?.username || 'Chi tiết'}
                </h2>
                {selectedUser && (
                  <span className="vc-mono vc-text-xs vc-muted">
                    @{selectedUser.username} · #{selectedUser.id}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setSelectedUser(null)}
                aria-label="Đóng chi tiết"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-drawer-body">
              {detailLoading || !selectedUser ? (
                <div className="vc-drawer-loading">
                  <Loader2 size={22} className="vc-spin" />
                  <span>Đang tải chi tiết tài khoản...</span>
                </div>
              ) : (
                <>
                  <div className="vc-kv-grid">
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Trạng thái</span>
                      <strong>
                        {selectedUser.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                      </strong>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Ngày tạo</span>
                      <span className="vc-tabular">
                        {formatDate(selectedUser.createdAt)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h3 className="vc-section-subtitle">
                      Quyền hiệu lực ({selectedUser.permissions.length})
                    </h3>
                    <div
                      className="vc-user-role-pills"
                      style={{ marginTop: '0.6rem' }}
                    >
                      {selectedUser.permissions.map((p) => (
                        <span key={p} className="vc-code-pill">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !cSubmitting)
              setCreateOpen(false);
          }}
        >
          <div className="vc-modal">
            <div className="vc-modal-header">
              <h2 id="create-user-title" className="vc-modal-title">
                Tạo tài khoản người dùng mới
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setCreateOpen(false)}
                disabled={cSubmitting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateSubmit(e)}>
              <div className="vc-modal-body">
                {cError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} />
                    <span>{cError}</span>
                  </div>
                )}
                <div className="vc-form-grid">
                  <div className="vc-field">
                    <label htmlFor="cu-username" className="vc-label">
                      Username (tối đa 100 ký tự) *
                    </label>
                    <input
                      id="cu-username"
                      type="text"
                      maxLength={100}
                      className="vc-input"
                      value={cUsername}
                      onChange={(e) => setCUsername(e.target.value)}
                      required
                    />
                  </div>
                  <div className="vc-field">
                    <label htmlFor="cu-password" className="vc-label">
                      Mật khẩu (8–200 ký tự) *
                    </label>
                    <input
                      id="cu-password"
                      type="password"
                      minLength={8}
                      maxLength={200}
                      className="vc-input"
                      value={cPassword}
                      onChange={(e) => setCPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="vc-field vc-field-full">
                    <label htmlFor="cu-fullname" className="vc-label">
                      Họ và tên (tùy chọn)
                    </label>
                    <input
                      id="cu-fullname"
                      type="text"
                      maxLength={200}
                      className="vc-input"
                      value={cFullName}
                      onChange={(e) => setCFullName(e.target.value)}
                    />
                  </div>
                </div>
                {availableRoles.length > 0 && (
                  <div className="vc-field">
                    <span className="vc-label">Gán vai trò ban đầu:</span>
                    <div className="vc-perm-groups-grid">
                      {availableRoles.map((r) => {
                        const allowed = canAssignRole(isAdmin, r.name);
                        const checked = cRoleIds.includes(r.id);
                        return (
                          <label
                            key={r.id}
                            className={`vc-checkbox-row ${
                              !allowed ? 'is-disabled' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={!allowed}
                              checked={checked}
                              onChange={() =>
                                setCRoleIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== r.id)
                                    : [...prev, r.id]
                                )
                              }
                            />
                            <span>
                              <strong>{r.name}</strong>
                              {!allowed && ' (Chỉ Admin được gán)'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setCreateOpen(false)}
                  disabled={cSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={cSubmitting}
                >
                  <Plus size={15} />
                  {cSubmitting ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User / Lock Modal */}
      {editUser && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !eSubmitting)
              setEditUser(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="edit-user-title" className="vc-modal-title">
                Cập nhật tài khoản: <code>{editUser.username}</code>
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setEditUser(null)}
                disabled={eSubmitting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={(e) => void handleEditSubmit(e)}>
              <div className="vc-modal-body">
                {eError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} />
                    <span>{eError}</span>
                  </div>
                )}
                <div className="vc-field">
                  <label htmlFor="eu-fullname" className="vc-label">
                    Họ và tên
                  </label>
                  <input
                    id="eu-fullname"
                    type="text"
                    maxLength={200}
                    className="vc-input"
                    value={eFullName}
                    onChange={(e) => setEFullName(e.target.value)}
                  />
                </div>
                <label
                  className={`vc-checkbox-row ${
                    !canSelfLockTarget ? 'is-disabled' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canSelfLockTarget}
                    checked={eIsActive}
                    onChange={(e) => setEIsActive(e.target.checked)}
                  />
                  <span>
                    Tài khoản đang hoạt động (Bỏ tích để{' '}
                    <strong>Khóa tài khoản</strong>
                    {!canSelfLockTarget ? ' — Không thể tự khóa chính mình' : ''})
                  </span>
                </label>
              </div>
              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setEditUser(null)}
                  disabled={eSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={eSubmitting}
                >
                  {eSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Roles Modal */}
      {roleTargetUser && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-role-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !rSubmitting)
              setRoleTargetUser(null);
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="assign-role-title" className="vc-modal-title">
                Gán Role cho <code>{roleTargetUser.username}</code>
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setRoleTargetUser(null)}
                disabled={rSubmitting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={(e) => void handleAssignRolesSubmit(e)}>
              <div className="vc-modal-body">
                {rError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} />
                    <span>{rError}</span>
                  </div>
                )}
                <div className="vc-catalog-list">
                  {availableRoles.map((r) => {
                    const allowed = canAssignRole(isAdmin, r.name);
                    const checked = selectedRoleIds.includes(r.id);
                    return (
                      <label
                        key={r.id}
                        className={`vc-checkbox-row vc-catalog-option ${
                          !allowed ? 'is-disabled' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!allowed}
                          checked={checked}
                          onChange={() =>
                            setSelectedRoleIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== r.id)
                                : [...prev, r.id]
                            )
                          }
                        />
                        <div>
                          <strong>{r.name}</strong>
                          <div className="vc-text-xs vc-muted">
                            {r.description || 'Không có mô tả'}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={() => setRoleTargetUser(null)}
                  disabled={rSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={rSubmitting}
                >
                  {rSubmitting ? 'Đang lưu...' : 'Lưu danh sách Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
