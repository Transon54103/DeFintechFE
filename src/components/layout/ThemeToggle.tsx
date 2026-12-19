import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { isDark, toggleTheme } = useTheme();
  const currentLabel = isDark ? 'Tối' : 'Sáng';
  const nextLabel = isDark ? 'chế độ sáng' : 'chế độ tối';

  return (
    <button
      type="button"
      className={`vc-util-btn vc-theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={`Đang ở chế độ ${currentLabel.toLowerCase()} — chuyển sang ${nextLabel}`}
      aria-pressed={isDark}
      title={`Đang ở chế độ ${currentLabel} — nhấn để chuyển sang ${nextLabel}`}
    >
      {isDark ? (
        <Moon size={15} aria-hidden="true" />
      ) : (
        <Sun size={15} aria-hidden="true" />
      )}
      <span className="vc-util-label">{currentLabel}</span>
    </button>
  );
};
