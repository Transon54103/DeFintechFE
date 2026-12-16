import { describe, expect, it } from 'vitest';
import { LOAN_STATUS_META, LoanStatus } from '../src/types/api';

describe('Task 1: Canonical API Types & Constants', () => {
  it('defines LoanStatus codes matching Backend Hangfire lifecycle', () => {
    expect(LoanStatus.Pending).toBe(0);
    expect(LoanStatus.Processing).toBe(1);
    expect(LoanStatus.Finishing).toBe(2);
    expect(LOAN_STATUS_META[0].key).toBe('Pending');
    expect(LOAN_STATUS_META[1].key).toBe('Processing');
    expect(LOAN_STATUS_META[2].key).toBe('Finishing');
  });
});
