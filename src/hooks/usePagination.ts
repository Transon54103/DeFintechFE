import { useCallback, useState } from 'react';
import { clampPageSize } from '../utils/iamGuards';

export interface UsePaginationOptions {
  initialPage?: number;
  initialPageSize?: number;
}

export function computeTotalPages(
  totalRecords: number,
  pageSize: number
): number {
  const safeSize = Math.max(1, clampPageSize(pageSize));
  return Math.max(1, Math.ceil(Math.max(0, totalRecords) / safeSize));
}

export function usePagination(options: UsePaginationOptions = {}) {
  const [pageNumber, setPageNumberState] = useState<number>(
    Math.max(1, Math.floor(options.initialPage ?? 1))
  );
  const [pageSize, setPageSizeState] = useState<number>(
    clampPageSize(options.initialPageSize ?? 20)
  );

  const setPageNumber = useCallback((next: number | ((prev: number) => number)) => {
    setPageNumberState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      return Math.max(1, Math.floor(value));
    });
  }, []);

  const setPageSize = useCallback((nextSize: number) => {
    setPageSizeState(clampPageSize(nextSize));
    setPageNumberState(1);
  }, []);

  const resetPage = useCallback(() => {
    setPageNumberState(1);
  }, []);

  return {
    pageNumber,
    pageSize,
    setPageNumber,
    setPageSize,
    resetPage,
    getTotalPages: (totalRecords: number) =>
      computeTotalPages(totalRecords, pageSize),
  };
}
