import { describe, expect, it } from 'vitest';
import {
  canAssignRole,
  canToggleUserLock,
  clampPageSize,
  groupPermissionsByResource,
  isProtectedAdminRole,
} from '../src/utils/iamGuards';

describe('Task 9: IAM Guards & Admin Protection Helpers', () => {
  it('groups permissions by resource prefix (loan, settings, users, roles)', () => {
    const grouped = groupPermissionsByResource([
      { id: 1, code: 'loan:read', description: 'Xem đơn vay' },
      { id: 2, code: 'loan:write', description: 'Tạo đơn vay' },
      { id: 3, code: 'settings:read', description: 'Xem cấu hình' },
      { id: 4, code: 'users:read', description: 'Xem user' },
    ]);

    expect(Object.keys(grouped)).toEqual(['loan', 'settings', 'users']);
    expect(grouped.loan).toHaveLength(2);
    expect(grouped.settings).toHaveLength(1);
    expect(grouped.users).toHaveLength(1);
  });

  it('protects Admin system role and prevents self-lock / non-Admin escalating to Admin', () => {
    expect(isProtectedAdminRole('Admin')).toBe(true);
    expect(isProtectedAdminRole('admin')).toBe(true);
    expect(isProtectedAdminRole('Auditor')).toBe(false);

    expect(canToggleUserLock(2, 2)).toBe(false);
    expect(canToggleUserLock(2, 5)).toBe(true);

    expect(canAssignRole(false, 'Admin')).toBe(false);
    expect(canAssignRole(true, 'Admin')).toBe(true);
    expect(canAssignRole(false, 'Auditor')).toBe(true);
  });

  it('clamps pagination pageSize to 1..100', () => {
    expect(clampPageSize(0)).toBe(1);
    expect(clampPageSize(20)).toBe(20);
    expect(clampPageSize(250)).toBe(100);
  });
});
