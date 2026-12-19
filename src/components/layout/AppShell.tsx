import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  GitBranch,
  KeyRound,
  Layers,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ChangePasswordModal } from '../../features/auth/ChangePasswordModal';
import { ThemeToggle } from './ThemeToggle';

export const AppShell: React.FC = () => {
  const { session, hasPermission, logout, clearSession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    notify('info', 'Đã đăng xuất khỏi hệ thống.');
    navigate('/login', { replace: true });
  };

  const handlePasswordChanged = () => {
    clearSession();
    notify(
      'success',
      'Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.'
    );
    navigate('/login', { replace: true });
  };

  return (
    <div className="vc-app">
      <a href="#main-workspace" className="vc-skip-link">
        Chuyển tới vùng làm việc chính
      </a>

      <header className="vc-topbar">
        <div className="vc-topbar-inner">
          {/* Brand Identity */}
          <div className="vc-brand">
            <div className="vc-logo-frame">
              <img
                src="/logo_vietcredit.jpg"
                alt="Logo VietCredit"
                width={40}
                height={40}
                className="vc-logo-img"
              />
            </div>
            <div className="vc-brand-text">
              <span className="vc-brand-title">DeFintechService</span>
              <span className="vc-brand-sub">Credit Decision Engine</span>
            </div>
          </div>

          {/* RBAC-filtered Primary Navigation */}
          <nav className="vc-main-nav" aria-label="Phân hệ chính">
            {hasPermission('loan:read') && (
              <NavLink
                to="/loans"
                className={({ isActive }) =>
                  `vc-nav-item ${isActive ? 'is-active' : ''}`
                }
              >
                <Layers size={16} aria-hidden="true" />
                <span>Đơn vay</span>
              </NavLink>
            )}

            {hasPermission('settings:read') && (
              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  `vc-nav-item ${isActive ? 'is-active' : ''}`
                }
              >
                <GitBranch size={16} aria-hidden="true" />
                <span>Cấu hình DE</span>
              </NavLink>
            )}

            {hasPermission('users:read') && (
              <NavLink
                to="/users"
                className={({ isActive }) =>
                  `vc-nav-item ${isActive ? 'is-active' : ''}`
                }
              >
                <Users size={16} aria-hidden="true" />
                <span>Người dùng</span>
              </NavLink>
            )}

            {hasPermission('roles:read') && (
              <NavLink
                to="/roles"
                className={({ isActive }) =>
                  `vc-nav-item ${isActive ? 'is-active' : ''}`
                }
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Vai trò &amp; Quyền</span>
              </NavLink>
            )}
          </nav>

          {/* Right Utilities: Unified Light/Dark Toggle & User Account Menu */}
          <div className="vc-topbar-utils">
            <ThemeToggle />

            {session && (
              <div className="vc-theme-dropdown-wrap">
                <button
                  type="button"
                  className="vc-util-btn vc-user-trigger"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Tài khoản đang đăng nhập"
                >
                  <UserCheck size={15} aria-hidden="true" />
                  <span className="vc-util-label">
                    {session.fullName || session.username}
                  </span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>

                {userMenuOpen && (
                  <>
                    <div
                      className="vc-click-away"
                      onClick={() => setUserMenuOpen(false)}
                    />
                    <div className="vc-theme-menu vc-user-menu" role="menu">
                      <div className="vc-user-menu-head">
                        <strong>{session.fullName || session.username}</strong>
                        <span className="vc-mono vc-text-xs vc-muted">
                          @{session.username}
                        </span>
                        <div className="vc-user-role-pills">
                          {session.roles.map((r) => (
                            <span key={r} className="vc-badge vc-badge-neutral">
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        className="vc-user-menu-item"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setChangePwdOpen(true);
                        }}
                      >
                        <KeyRound size={15} aria-hidden="true" />
                        <span>Đổi mật khẩu</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="vc-user-menu-item is-danger"
                        onClick={() => void handleLogout()}
                      >
                        <LogOut size={15} aria-hidden="true" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-workspace" className="vc-main">
        <div className="vc-container">
          <Outlet />
        </div>
      </main>

      <ChangePasswordModal
        isOpen={changePwdOpen}
        onClose={() => setChangePwdOpen(false)}
        onSuccessLogout={handlePasswordChanged}
      />
    </div>
  );
};
