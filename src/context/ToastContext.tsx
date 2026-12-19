import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastOptions {
  /** Thời gian tự đóng (ms). Truyền 0 để giữ thông báo đến khi người dùng bấm đóng. */
  duration?: number;
}

export interface ToastItem {
  id: number;
  type: ToastType;
  text: string;
}

export type NotifyFn = (
  type: ToastType,
  text: string,
  options?: ToastOptions
) => void;

interface ToastContextValue {
  toasts: ToastItem[];
  notify: NotifyFn;
  dismiss: (id: number) => void;
  clearAll: () => void;
}

const DEFAULT_DURATION_MS: Record<ToastType, number> = {
  success: 4500,
  info: 4500,
  // Lỗi giữ lại cho tới khi người dùng đóng để không bỏ lỡ thông tin xử lý (F16)
  error: 0,
};

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const seqRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const notify = useCallback<NotifyFn>(
    (type, text, options) => {
      seqRef.current += 1;
      const id = Date.now() * 100 + (seqRef.current % 100);
      const duration = options?.duration ?? DEFAULT_DURATION_MS[type];

      setToasts((prev) => [...prev, { id, type, text }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, duration);
        timersRef.current.set(id, timer);
      }
    },
    []
  );

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ toasts, notify, dismiss, clearAll }),
    [toasts, notify, dismiss, clearAll]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="vc-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`vc-toast is-${t.type}`}
            role={t.type === 'error' ? 'alert' : 'status'}
          >
            {t.type === 'success' ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : t.type === 'error' ? (
              <AlertCircle size={16} aria-hidden="true" />
            ) : (
              <Info size={16} aria-hidden="true" />
            )}
            <span>{t.text}</span>
            <button
              type="button"
              className="vc-icon-btn vc-toast-close"
              onClick={() => dismiss(t.id)}
              aria-label="Đóng thông báo"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast phải được sử dụng bên trong ToastProvider.');
  }
  return ctx;
}
