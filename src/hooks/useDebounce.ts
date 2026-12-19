import { useEffect, useState } from 'react';

/**
 * Trì hoãn cập nhật giá trị khi người dùng đang gõ liên tục (tìm kiếm/lọc).
 */
export function useDebounce<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
