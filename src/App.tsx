import React, { useCallback, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './components/auth/LoginPage';
import { LoanOperations } from './components/LoanOperations';
import { DeSettingsPage } from './components/DeSettingsPage';
import { UsersManagementPage } from './components/UsersManagementPage';
import { RolesManagementPage } from './components/RolesManagementPage';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export const App: React.FC = () => {
  const { isAuthenticated, defaultRoute } = useAuth();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  return (
    <>
      <Routes>
        <Route
          path="/login"
          element={
            isAuthenticated && defaultRoute !== '/unauthorized' ? (
              <Navigate to={defaultRoute} replace />
            ) : (
              <LoginPage />
            )
          }
        />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppShell onNotify={notify} />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<Navigate to={defaultRoute} replace />}
          />

          <Route
            path="loans"
            element={
              <ProtectedRoute requiredPermission="loan:read">
                <LoanOperations onNotify={notify} />
              </ProtectedRoute>
            }
          />

          <Route
            path="settings"
            element={
              <ProtectedRoute requiredPermission="settings:read">
                <DeSettingsPage onNotify={notify} />
              </ProtectedRoute>
            }
          />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="users:read">
                <UsersManagementPage onNotify={notify} />
              </ProtectedRoute>
            }
          />

          <Route
            path="roles"
            element={
              <ProtectedRoute requiredPermission="roles:read">
                <RolesManagementPage onNotify={notify} />
              </ProtectedRoute>
            }
          />

          <Route
            path="unauthorized"
            element={
              <div className="vc-panel vc-empty-state" role="alert">
                <ShieldAlert
                  size={36}
                  style={{ color: 'var(--vc-danger-emblem)' }}
                  aria-hidden="true"
                />
                <h2 className="vc-empty-title">
                  Tài khoản chưa được cấp quyền xem phân hệ nào
                </h2>
                <p className="vc-empty-desc">
                  Vui lòng liên hệ Quản trị viên (Admin) để được gán Vai trò và
                  Quyền truy cập phù hợp.
                </p>
              </div>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Global Toast Stack */}
      <div className="vc-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`vc-toast is-${t.type}`}>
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
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              aria-label="Đóng thông báo"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
};

export default App;
