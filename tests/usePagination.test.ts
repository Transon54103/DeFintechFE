import { describe, expect, it } from 'vitest';
import {
  computeTotalPages,
  resolveTotalPages,
} from '../src/hooks/usePagination';

describe('Task 15 & 31: usePagination helpers', () => {
  it('computes total pages safely with pageSize clamped to 1..100', () => {
    expect(computeTotalPages(0, 20)).toBe(1);
    expect(computeTotalPages(45, 20)).toBe(3);
    expect(computeTotalPages(20, 20)).toBe(1);
    expect(computeTotalPages(250, 500)).toBe(3); // clamped to 100
    expect(computeTotalPages(-5, 10)).toBe(1);
  });

  it('prefers valid backend totalPages and falls back cleanly when missing', () => {
    expect(resolveTotalPages(5, 45, 20)).toBe(5);
    expect(resolveTotalPages(undefined, 45, 20)).toBe(3);
    expect(resolveTotalPages(0, 45, 20)).toBe(3);
    expect(resolveTotalPages(Number.NaN, 0, 20)).toBe(1);
  });
});
