import type { PermissionItem } from '../types/api';

export function isProtectedAdminRole(roleName: string): boolean {
  return roleName.trim().toLowerCase() === 'admin';
}

export function canToggleUserLock(
  currentUserId: number | undefined,
  targetUserId: number
): boolean {
  if (currentUserId === undefined) return true;
  return currentUserId !== targetUserId;
}

export function canAssignRole(
  isCurrentUserAdmin: boolean,
  roleName: string
): boolean {
  if (isProtectedAdminRole(roleName)) {
    return isCurrentUserAdmin;
  }
  return true;
}

export function clampPageSize(size: number): number {
  if (!Number.isFinite(size) || size < 1) return 1;
  if (size > 100) return 100;
  return Math.floor(size);
}

export function groupPermissionsByResource(
  items: PermissionItem[]
): Record<string, PermissionItem[]> {
  return items.reduce<Record<string, PermissionItem[]>>((acc, item) => {
    const [resource = 'other'] = item.code.split(':');
    (acc[resource] ??= []).push(item);
    return acc;
  }, {});
}
