import { useCallback, useEffect } from 'react';

/**
 * Cảnh báo người dùng khi đóng/tải lại tab trình duyệt lúc có thay đổi chưa lưu,
 * đồng thời cung cấp helper confirmDiscard() cho các thao tác chuyển tab/đổi mục nội bộ (F10).
 */
export function useUnsavedChanges(
  isDirty: boolean,
  message = 'Bạn có thay đổi chưa lưu. Bạn có chắc chắn muốn rời đi và bỏ qua thay đổi?'
) {
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = message;
      return message;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, message]);

  const confirmDiscard = useCallback((): boolean => {
    if (!isDirty) return true;
    return window.confirm(message);
  }, [isDirty, message]);

  return { confirmDiscard };
}
