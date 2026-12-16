import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  GitBranch,
  KeyRound,
  Layers,
  LogOut,
  Palette,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { ThemeId } from '../../types/api';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';

const THEME_OPTIONS: Array<{
  id: ThemeId;
  name: string;
  desc: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'vietcredit-light',
    name: 'VietCredit Classic',
    desc: 'Sáng chuẩn ngân hàng · Đỏ Crimson & Xám ấm',
    swatches: ['#C81E2E', '#FFFFFF', '#F5F7FA'],
  },
  {
    id: 'vietcredit-navy',
    name: 'Executive Navy',
    desc: 'Thanh điều hướng Navy đậm tôn Logo Đỏ VietCredit',
    swatches: ['#0B1629', '#C81E2E', '#F1F5F9'],
  },
  {
    id: 'vietcredit-dark',
    name: 'Midnight Risk Ops',
    desc: 'Chế độ tối chống mỏi mắt cho ca vận hành tín dụng',
    swatches: ['#090D16', '#E02E3D', '#192234'],
  },
];

interface AppShellProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AppShell: React.FC<AppShellProps> = ({ onNotify }) => {
  const { session, hasPermission, logout, clearSession } = useAuth();
  const navigate = useNavigate();

  const [theme, setTheme] = useState<ThemeId>(() => {
    const saved = localStorage.getItem('vc_de_theme') as ThemeId | null;
    return saved && THEME_OPTIONS.some((t) => t.id === saved)
      ? saved
      : 'vietcredit-light';
  });
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('vc_de_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setThemeMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const currentThemeMeta =
    THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    onNotify('info', 'Đã đăng xuất khỏi hệ thống.');
    navigate('/login', { replace: true });
  };

  const handlePasswordChanged = () => {
    clearSession();
    onNotify(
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

          {/* Right Utilities: Theme Switcher & User Account Menu */}
          <div className="vc-topbar-utils">
            <div className="vc-theme-dropdown-wrap">
              <button
                type="button"
                className="vc-util-btn"
                onClick={() => {
                  setUserMenuOpen(false);
                  setThemeMenuOpen((prev) => !prev);
                }}
                aria-expanded={themeMenuOpen}
                aria-haspopup="menu"
                aria-label={`Chủ đề màu: ${currentThemeMeta.name}`}
                title="Đổi chủ đề màu sắc"
              >
                <Palette size={15} aria-hidden="true" />
                <span className="vc-util-label">{currentThemeMeta.name}</span>
                <span
                  className="vc-swatch-dot"
                  style={{ background: currentThemeMeta.swatches[0] }}
                  aria-hidden="true"
                />
              </button>

              {themeMenuOpen && (
                <>
                  <div
                    className="vc-click-away"
                    onClick={() => setThemeMenuOpen(false)}
                  />
                  <div
                    className="vc-theme-menu"
                    role="menu"
                    aria-label="Chọn chủ đề màu VietCredit"
                  >
                    <div className="vc-theme-menu-title">
                      Chủ đề màu đồng bộ VietCredit
                    </div>
                    {THEME_OPTIONS.map((opt) => {
                      const active = opt.id === theme;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          className={`vc-theme-option ${
                            active ? 'is-active' : ''
                          }`}
                          onClick={() => {
                            setTheme(opt.id);
                            setThemeMenuOpen(false);
                          }}
                        >
                          <div className="vc-theme-swatches" aria-hidden="true">
                            {opt.swatches.map((hex, i) => (
                              <span
                                key={i}
                                style={{ backgroundColor: hex }}
                                className="vc-swatch-chip"
                              />
                            ))}
                          </div>
                          <div className="vc-theme-opt-info">
                            <strong>{opt.name}</strong>
                            <span>{opt.desc}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {session && (
              <div className="vc-theme-dropdown-wrap">
                <button
                  type="button"
                  className="vc-util-btn vc-user-trigger"
                  onClick={() => {
                    setThemeMenuOpen(false);
                    setUserMenuOpen((prev) => !prev);
                  }}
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
