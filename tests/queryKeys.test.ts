import { describe, expect, it } from 'vitest';
import { queryKeys } from '../src/api/queryKeys';

describe('Task 13: queryKeys hierarchy', () => {
  it('nests list and detail keys under each module root key for clean invalidation', () => {
    expect(queryKeys.loans.list(2, 20)).toEqual(['loans', 'list', 2, 20]);
    expect(queryKeys.loans.list()[0]).toBe(queryKeys.loans.all[0]);
    expect(queryKeys.loans.detail(42)).toEqual(['loans', 'detail', 42]);
    expect(queryKeys.settings.bundle()[0]).toBe(queryKeys.settings.all[0]);
    expect(queryKeys.users.list(2, 50)).toEqual(['users', 'list', 2, 50]);
    expect(queryKeys.users.detail(7)[0]).toBe(queryKeys.users.all[0]);
    expect(queryKeys.roles.bundle()[0]).toBe(queryKeys.roles.all[0]);
  });
});
