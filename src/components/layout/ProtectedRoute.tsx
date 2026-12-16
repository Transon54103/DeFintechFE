import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { PermissionCode } from '../../types/api';

interface ProtectedRouteProps {
  requiredPermission?: PermissionCode;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  requiredPermission,
  children,
}) => {
  const { isAuthenticated, hasPermission, defaultRoute } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="vc-panel vc-empty-state" role="alert">
        <ShieldAlert
          size={36}
          style={{ color: 'var(--vc-danger-emblem)' }}
          aria-hidden="true"
        />
        <h2 className="vc-empty-title">403 — Không đủ quyền truy cập</h2>
        <p className="vc-empty-desc">
          Tài khoản hiện tại chưa được cấp quyền{' '}
          <code>{requiredPermission}</code> để truy cập trang này.
        </p>
        {defaultRoute !== '/unauthorized' && (
          <button
            type="button"
            className="vc-btn vc-btn-primary"
            onClick={() => navigate(defaultRoute, { replace: true })}
          >
            Quay về phân hệ được cấp quyền
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
};
