/**
 * Query key factory tập trung cho TanStack Query across 4 phân hệ.
 */
export const queryKeys = {
  loans: {
    all: ['loans'] as const,
    list: (pageNumber = 1, pageSize = 20) =>
      [...queryKeys.loans.all, 'list', pageNumber, pageSize] as const,
    detail: (id: number) => [...queryKeys.loans.all, 'detail', id] as const,
    contract: (id: number) => [...queryKeys.loans.all, 'contract', id] as const,
  },
  settings: {
    all: ['settings'] as const,
    bundle: () => [...queryKeys.settings.all, 'bundle'] as const,
  },
  users: {
    all: ['users'] as const,
    list: (pageNumber: number, pageSize: number) =>
      [...queryKeys.users.all, 'list', pageNumber, pageSize] as const,
    detail: (id: number) => [...queryKeys.users.all, 'detail', id] as const,
  },
  roles: {
    all: ['roles'] as const,
    list: () => [...queryKeys.roles.all, 'list'] as const,
    permissions: () => [...queryKeys.roles.all, 'permissions'] as const,
    bundle: () => [...queryKeys.roles.all, 'bundle'] as const,
  },
} as const;
