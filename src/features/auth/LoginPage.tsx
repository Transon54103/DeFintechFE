import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../api/httpClient';
import { getDefaultAuthorizedRoute } from '../../utils/rbac';
import { ThemeToggle } from '../../components/layout/ThemeToggle';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await login({
        username: trimmedUser,
        password,
      });
      const fallback = getDefaultAuthorizedRoute(session.permissions);
      navigate(fromPath && fromPath !== '/login' ? fromPath : fallback, {
        replace: true,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(`Không thể kết nối máy chủ: ${err.message}`);
      } else {
        setError('Đăng nhập thất bại. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vc-login-stage">
      <img
        src="/login-bg.png"
        alt=""
        aria-hidden="true"
        className="vc-login-bg-img"
      />
      <div className="vc-login-scrim" aria-hidden="true" />

      <div className="vc-login-topbar">
        <ThemeToggle className="vc-login-theme-btn" />
      </div>

      <main className="vc-login-layout">
        <section className="vc-login-showcase" aria-label="Giới thiệu hệ thống">
          <div className="vc-login-hero-brand">
            <div className="vc-login-hero-logo">
              <img
                src="/logo_vietcredit.jpg"
                alt="VietCredit"
                width={52}
                height={52}
                className="vc-logo-img"
              />
            </div>
            <span className="vc-login-hero-name">DeFintechService</span>
          </div>
          <h1 className="vc-login-hero-heading">
            Hệ thống Quản trị &amp; Thẩm định Tín dụng
          </h1>
          <p className="vc-login-hero-desc">
            Điều phối luồng xét duyệt tự động, cấu hình chỉ số động và ma trận
            điều kiện trên một nền tảng nội bộ thống nhất.
          </p>
        </section>

        <section className="vc-login-card-wrap" aria-label="Biểu mẫu đăng nhập">
          <div className="vc-login-card vc-panel">
            <div className="vc-login-card-head">
              <h2 className="vc-login-title">Đăng nhập hệ thống</h2>
              <p className="vc-login-sub">
                Nhập tài khoản nội bộ để truy cập hệ thống.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="vc-login-form"
            >
              {error && (
                <div className="vc-alert vc-alert-danger" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="vc-field">
                <label htmlFor="login-username" className="vc-label">
                  Tên đăng nhập
                </label>
                <div className="vc-input-icon-wrap">
                  <User
                    size={16}
                    className="vc-input-lead-icon"
                    aria-hidden="true"
                  />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    className="vc-input vc-input-with-lead"
                    placeholder="Nhập tên đăng nhập..."
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoFocus
                    required
                  />
                </div>
              </div>

              <div className="vc-field">
                <label htmlFor="login-password" className="vc-label">
                  Mật khẩu
                </label>
                <div className="vc-input-icon-wrap">
                  <Lock
                    size={16}
                    className="vc-input-lead-icon"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="vc-input vc-input-with-lead vc-input-with-trail"
                    placeholder="Nhập mật khẩu..."
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="vc-icon-btn vc-input-trail-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="vc-btn vc-btn-primary vc-login-submit"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="vc-spin" aria-hidden="true" />
                    Đang xác thực...
                  </>
                ) : (
                  <>
                    <LogIn size={16} aria-hidden="true" />
                    Đăng nhập
                  </>
                )}
              </button>
            </form>

            <p className="vc-login-footnote">
              Phiên đăng nhập được mã hóa và bảo vệ tự động.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
