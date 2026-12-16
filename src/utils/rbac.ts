import type { PermissionCode } from '../types/api';

export function hasPermission(
  permissions: readonly string[] | undefined | null,
  required: PermissionCode
): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.includes(required);
}

export function getDefaultAuthorizedRoute(
  permissions: readonly string[] | undefined | null
): string {
  if (hasPermission(permissions, 'loan:read')) return '/loans';
  if (hasPermission(permissions, 'settings:read')) return '/settings';
  if (hasPermission(permissions, 'users:read')) return '/users';
  if (hasPermission(permissions, 'roles:read')) return '/roles';
  return '/unauthorized';
}

export function validateChangePasswordInput(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): string | null {
  if (!currentPassword) {
    return 'Vui lòng nhập mật khẩu hiện tại.';
  }
  if (!newPassword || newPassword.length < 8 || newPassword.length > 200) {
    return 'Mật khẩu mới phải có độ dài từ 8 đến 200 ký tự.';
  }
  if (newPassword.trim().length === 0) {
    return 'Mật khẩu mới không được chỉ chứa khoảng trắng.';
  }
  if (newPassword === currentPassword) {
    return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (newPassword !== confirmPassword) {
    return 'Xác nhận mật khẩu mới không khớp.';
  }
  return null;
}
