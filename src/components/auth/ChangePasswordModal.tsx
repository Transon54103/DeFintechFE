import React, { useEffect, useState } from 'react';
import { AlertTriangle, KeyRound, Loader2, X } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { ApiError } from '../../api/httpClient';
import { validateChangePasswordInput } from '../../utils/rbac';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessLogout: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccessLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationMsg = validateChangePasswordInput(
      currentPassword,
      newPassword,
      confirmPassword
    );
    if (validationMsg) {
      setError(validationMsg);
      return;
    }

    setSubmitting(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      onClose();
      onSuccessLogout();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Không thể đổi mật khẩu. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="vc-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-pwd-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="vc-modal vc-modal-sm">
        <div className="vc-modal-header">
          <div>
            <h2 id="change-pwd-title" className="vc-modal-title">
              Đổi mật khẩu cá nhân
            </h2>
            <p className="vc-modal-subtitle">
              Sau khi đổi mật khẩu thành công, phiên đăng nhập hiện tại sẽ đăng
              xuất để bảo mật.
            </p>
          </div>
          <button
            type="button"
            className="vc-icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại đổi mật khẩu"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="vc-modal-body">
            {error && (
              <div className="vc-alert vc-alert-danger" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="vc-field">
              <label htmlFor="cur-pwd" className="vc-label">
                Mật khẩu hiện tại *
              </label>
              <input
                id="cur-pwd"
                type="password"
                autoComplete="current-password"
                className="vc-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="vc-field">
              <label htmlFor="new-pwd" className="vc-label">
                Mật khẩu mới (8–200 ký tự) *
              </label>
              <input
                id="new-pwd"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={200}
                className="vc-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="vc-field">
              <label htmlFor="confirm-pwd" className="vc-label">
                Xác nhận mật khẩu mới *
              </label>
              <input
                id="confirm-pwd"
                type="password"
                autoComplete="new-password"
                className="vc-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="vc-modal-footer">
            <button
              type="button"
              className="vc-btn vc-btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="vc-btn vc-btn-primary"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="vc-spin" aria-hidden="true" />
                  Đang cập nhật...
                </>
              ) : (
                <>
                  <KeyRound size={15} aria-hidden="true" />
                  Xác nhận đổi mật khẩu
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
