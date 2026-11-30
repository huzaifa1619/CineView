import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Reusable input field that matches the CineView glassmorphism design system.
 * Supports an icon on the left and optional show/hide toggle for password fields.
 */
const InputField = forwardRef(function InputField(
  { label, type = 'text', icon: Icon, error, className = '', ...props },
  ref
) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const inputType  = isPassword && visible ? 'text' : type;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label className="text-xs font-medium" style={{ color: '#A3A3A3' }}>
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <span
            className="absolute left-3.5 flex items-center pointer-events-none"
            style={{ color: 'rgba(255,255,255,0.45)' }}
          >
            <Icon size={16} />
          </span>
        )}
        <input
          ref={ref}
          type={inputType}
          className={`cv-input w-full rounded-xl px-4 py-3 text-sm ${Icon ? 'pl-10' : ''} ${
            isPassword ? 'pr-11' : ''
          }`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setVisible((v) => !v)}
            className="absolute right-3.5 flex items-center justify-center transition-opacity duration-150"
            style={{ color: 'rgba(255,255,255,0.45)' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.45)')}
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error && (
        <p className="text-xs" style={{ color: '#FF2632' }}>
          {error}
        </p>
      )}
    </div>
  );
});

export default InputField;
