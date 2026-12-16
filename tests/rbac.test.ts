import { describe, expect, it } from 'vitest';
import {
  getDefaultAuthorizedRoute,
  hasPermission,
  validateChangePasswordInput,
} from '../src/utils/rbac';

describe('Task 3: RBAC Permission Helpers & Password Validation', () => {
  it('checks hasPermission accurately', () => {
    expect(hasPermission(['loan:read', 'settings:read'], 'loan:read')).toBe(true);
    expect(hasPermission(['loan:read', 'settings:read'], 'loan:write')).toBe(false);
    expect(hasPermission(undefined, 'loan:read')).toBe(false);
  });

  it('resolves default route in priority order: /loans -> /settings -> /users -> /roles', () => {
    expect(getDefaultAuthorizedRoute(['roles:read', 'loan:read'])).toBe('/loans');
    expect(getDefaultAuthorizedRoute(['roles:read', 'settings:read'])).toBe('/settings');
    expect(getDefaultAuthorizedRoute(['users:read', 'roles:read'])).toBe('/users');
    expect(getDefaultAuthorizedRoute(['roles:read'])).toBe('/roles');
    expect(getDefaultAuthorizedRoute([])).toBe('/unauthorized');
  });

  it('validates change password rules (8..200 chars, non-whitespace, different from current)', () => {
    expect(validateChangePasswordInput('OldPass123', 'short', 'short')).toMatch(
      /8/
    );
    expect(
      validateChangePasswordInput('OldPass123', '        ', '        ')
    ).toMatch(/khoảng trắng/i);
    expect(
      validateChangePasswordInput('OldPass123', 'OldPass123', 'OldPass123')
    ).toMatch(/khác/i);
    expect(
      validateChangePasswordInput('OldPass123', 'NewPass123', 'Mismatch123')
    ).toMatch(/khớp/i);
    expect(
      validateChangePasswordInput('OldPass123', 'NewStrongPass456', 'NewStrongPass456')
    ).toBeNull();
  });
});
