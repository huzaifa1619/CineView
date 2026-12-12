import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { useToasts } from '../Toasts';
import { useScrollLock } from '../../hooks/useScrollLock';

export function AccountDialog({ title, onClose, busy, children, className = '' }) {
  const dialog = useRef(null);
  const heading = useId();
  const { registerDialog } = useToasts();
  useScrollLock();

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    const unregister = registerDialog(element);
    element.querySelector('[data-dialog-focus]')?.focus();
    return () => {
      unregister();
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [registerDialog]);

  return <dialog ref={dialog} className={'cv-account-dialog ' + className} aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <header>
      <h2 id={heading} data-dialog-focus tabIndex={-1}>{title}</h2>
      <button type="button" className="account-icon-button" aria-label="Close" onClick={onClose} disabled={busy}><X size={19} /></button>
    </header>
    <div className="account-dialog-body">{children}</div>
  </dialog>;
}

export function AccountButton({ icon: Icon, variant = 'secondary', children, ...props }) {
  return <button type="button" className={'account-button is-' + variant} {...props}>
    {Icon && <Icon size={17} aria-hidden="true" />}{children}
  </button>;
}

export function PasswordUsername({ email }) {
  return <input hidden type="email" name="username" autoComplete="username" value={email} readOnly />;
}

export function PasswordInput({ label, name, disabled }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return <div className="account-field">
    <label htmlFor={id}>{label}</label>
    <div className="account-password">
      <input id={id} name={name} autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'}
        type={visible ? 'text' : 'password'} required disabled={disabled} spellCheck={false} autoCapitalize="none" />
      <button type="button" disabled={disabled} className="account-icon-button"
        aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} aria-pressed={visible}
        onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
    </div>
  </div>;
}

export function AccountError({ message }) {
  return message ? <p className="account-error" role="alert">{message}</p> : null;
}

export function SectionHeading({ icon: Icon, title, children }) {
  return <header className="account-panel-heading">
    <span className="account-section-icon"><Icon aria-hidden="true" size={27} /></span>
    <div><h2>{title}</h2><p>{children}</p></div>
  </header>;
}

export const memberDate = new Intl.DateTimeFormat('en-PK', { month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' });
export const screeningDate = new Intl.DateTimeFormat('en-PK', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi',
});
