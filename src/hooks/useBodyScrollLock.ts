import { useEffect } from 'react';

// Đếm số lớp overlay đang mở để hỗ trợ mở chồng Modal/Drawer mà không mất khóa cuộn sớm.
let activeLocks = 0;
let savedOverflow = '';

/**
 * Khóa cuộn nền body khi có Modal hoặc Drawer đang mở.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;

    if (activeLocks === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeLocks += 1;

    return () => {
      activeLocks = Math.max(0, activeLocks - 1);
      if (activeLocks === 0) {
        document.body.style.overflow = savedOverflow;
      }
    };
  }, [locked]);
}
