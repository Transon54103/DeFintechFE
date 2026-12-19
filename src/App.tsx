import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './features/auth/LoginPage';
import { LoanOperations } from './features/loans/LoanOperations';
import { DeSettingsPage } from './features/settings/DeSettingsPage';
import { UsersManagementPage } from './features/iam/UsersManagementPage';
import { RolesManagementPage } from './features/iam/RolesManagementPage';

export const App: React.FC = () => {
  const { isAuthenticated, defaultRoute } = useAuth();

  return (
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
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to={defaultRoute} replace />} />

        <Route
          path="loans"
          element={
            <ProtectedRoute requiredPermission="loan:read">
              <LoanOperations />
            </ProtectedRoute>
          }
        />

        <Route
          path="settings"
          element={
            <ProtectedRoute requiredPermission="settings:read">
              <DeSettingsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="users"
          element={
            <ProtectedRoute requiredPermission="users:read">
              <UsersManagementPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="roles"
          element={
            <ProtectedRoute requiredPermission="roles:read">
              <RolesManagementPage />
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
  );
};

export default App;
