import { useToasts } from '../Toasts';
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Mail, Monitor, Shield } from 'lucide-react';
import { AccountButton, AccountDialog, AccountError, PasswordInput, PasswordUsername, SectionHeading } from './AccountControls';
import { isRequestUnavailable } from '../../services/api';

function passwordFeedback({ newPassword, confirmPassword }) {
  const length = [...newPassword].length;
  const tooLong = new TextEncoder().encode(newPassword).length > 72;
  const mismatch = Boolean(confirmPassword && newPassword !== confirmPassword);
  const strength = !length ? '' : tooLong ? 'Too long' : length < 8 ? 'Too short' : length >= 14 ? 'Long' : 'Meets minimum length';
  return { strength, mismatch };
}

function PasswordChange({ email, request, onRevoked }) {
  const { notify } = useToasts();
  const [feedback, setFeedback] = useState({ strength: '', mismatch: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const newPassword = fields.get('newPassword');
    const confirmPassword = fields.get('confirmPassword');
    const next = passwordFeedback({ newPassword, confirmPassword });
    setFeedback(next);
    if (next.mismatch) return;
    if (!next.strength || next.strength === 'Too short' || next.strength === 'Too long') {
      setError('Use at least 8 characters and no more than 72 UTF-8 bytes.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request('/password', 'PUT', { currentPassword: fields.get('currentPassword'), newPassword, confirmPassword });
      onRevoked('Password updated. Sign in with your new password.');
    } catch (cause) {
      if (isRequestUnavailable(cause)) notify('Password could not be updated. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="account-card account-stack" method="post" onSubmit={submit} onInput={(event) => {
    const { newPassword, confirmPassword } = event.currentTarget.elements;
    setFeedback(passwordFeedback({ newPassword: newPassword.value, confirmPassword: confirmPassword.value }));
    setError('');
  }}>
    <PasswordUsername email={email} />
    <div className="account-card-label"><KeyRound size={21} aria-hidden="true" /><div>
      <h3>Change Password</h3><p>Use at least 8 characters and no more than 72 UTF-8 bytes.</p>
    </div></div>
    <div className="account-narrow account-stack">
      <PasswordInput label="Current password" name="currentPassword" disabled={busy} />
      <PasswordInput label="New password" name="newPassword" disabled={busy} />
      {feedback.strength && <p className="account-muted" role="status">Password strength: {feedback.strength}</p>}
      <PasswordInput label="Confirm new password" name="confirmPassword" disabled={busy} />
      {feedback.mismatch && <p className="account-error" role="alert">The new passwords do not match.</p>}
      <AccountError message={error} />
      <AccountButton type="submit" variant="primary" disabled={busy}>
        {busy ? 'Updating…' : 'Update Password'}
      </AccountButton>
    </div>
  </form>;
}

function GlobalLogout({ email, request, onClose, onRevoked }) {
  const { notify } = useToasts();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const currentPassword = new FormData(event.currentTarget).get('currentPassword');
    setBusy(true);
    setError('');
    try {
      await request('/sessions/revoke', 'POST', { currentPassword });
      onRevoked('Signed out of all sessions.');
    } catch (cause) {
      if (isRequestUnavailable(cause)) notify('Could not sign out of all sessions. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <AccountDialog title="Sign Out of All Sessions" onClose={onClose} busy={busy}>
    <form className="account-stack" method="post" onSubmit={submit}>
      <PasswordUsername email={email} />
      <p>Sign out on all devices and browsers, including this one. You’ll need to sign in again.</p>
      <PasswordInput label="Current password" name="currentPassword" disabled={busy} />
      <AccountError message={error} />
      <div className="account-actions"><AccountButton onClick={onClose} disabled={busy}>Cancel</AccountButton>
        <AccountButton variant="primary" type="submit" disabled={busy}>Sign Out of All Sessions</AccountButton></div>
    </form>
  </AccountDialog>;
}

function ChangeEmail({ user, request, onClose, onRevoked }) {
  const { notify } = useToasts();
  const [address, setAddress] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const remaining = challenge ? Math.max(0, Math.ceil((Date.parse(challenge.resendAt) - now) / 1000)) : 0;
  const expired = Boolean(challenge && Date.parse(challenge.expiresAt) <= now);

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  async function perform(action, fields) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'verify') {
        await request('/email-change/verify', 'POST', { code });
        onRevoked('Email verified. Sign in with your new email address.');
        return;
      }
      const next = action === 'resend'
        ? await request('/email-change/resend', 'POST')
        : await request('/email-change', 'POST', { email: fields.get('email'), currentPassword: fields.get('currentPassword') });
      if (action === 'send') setAddress(fields.get('email'));
      setChallenge(next);
      notify(action === 'resend' ? 'Verification code resent.' : 'Verification code sent.', { tone: 'info', key: 'email-code' });
      setCode('');
      setNow(Date.now());
    } catch (cause) {
      if (challenge && cause.errors?.resendAt) setChallenge({ ...challenge, resendAt: cause.errors.resendAt });
      if (isRequestUnavailable(cause)) notify('The email verification service is unavailable. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  async function leaveVerification(back = false) {
    if (busy) return;
    if (!challenge) { onClose(); return; }
    setBusy(true);
    try {
      await request('/email-change', 'DELETE');
      if (back) { setChallenge(null); setCode(''); setError(''); }
      else onClose();
    } catch (cause) {
      if (isRequestUnavailable(cause)) notify('The email change could not be cancelled. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <AccountDialog title="Change Email Address" onClose={() => leaveVerification()} busy={busy}>
    <ol className="account-email-steps" aria-label="Email change progress">
      {['New Email', 'Verify Email', 'Complete'].map((label, index) => <li key={label}
        aria-current={index === (challenge ? 1 : 0) ? 'step' : undefined}>
        <span>{challenge && index === 0 ? <Check size={13} /> : index + 1}</span>{label}
      </li>)}
    </ol>
    <form key={challenge ? 'verification' : 'address'} className="account-stack" method="post" onSubmit={(event) => {
      event.preventDefault();
      perform(challenge ? 'verify' : 'send', new FormData(event.currentTarget));
    }}>
      {challenge ? <>
        <div className="account-dialog-intro"><span className="account-section-icon"><Mail aria-hidden="true" /></span>
          <h3>Verify your new email</h3><p>We sent a verification code to <strong>{challenge.destination}</strong>.</p>
        </div>
        <label className="account-field">Verification code
          <input className="account-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"
            value={code} required disabled={busy} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
        {expired && <p className="account-error" role="status">This code has expired. Request a new code.</p>}
        <div className="account-resend">
          <span>Didn’t receive the code?</span>
          <button className="account-text-button" type="button" disabled={busy || remaining > 0} onClick={() => perform('resend')}>
            {remaining > 0 ? 'Resend in ' + String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0') : 'Resend Code'}
          </button>
        </div>
      </> : <>
        <label className="account-field">Current email address<input type="email" name="username" autoComplete="username" value={user.email} readOnly /></label>
        <label className="account-field">New email address<input type="email" name="email" autoComplete="email" defaultValue={address}
          required disabled={busy} /></label>
        <PasswordInput label="Current password" name="currentPassword" disabled={busy} />
      </>}
      <AccountError message={error} />
      <div className="account-actions">
        {challenge ? <AccountButton icon={ArrowLeft} disabled={busy} onClick={() => leaveVerification(true)}>Back</AccountButton>
          : <AccountButton disabled={busy} onClick={onClose}>Cancel</AccountButton>}
        <AccountButton icon={challenge ? Check : Mail} type="submit" variant="primary"
          disabled={busy || Boolean(challenge && (expired || code.length !== 6))}>
          {busy ? 'Please wait…' : challenge ? 'Verify Email' : 'Send Verification Code'}
        </AccountButton>
      </div>
    </form>
  </AccountDialog>;
}

export default function SecuritySettings({ user, request, onRevoked, startEmail }) {
  const [dialog, setDialog] = useState(startEmail ? 'email' : '');
  return <>
    <SectionHeading title="Security" icon={Shield}>Manage your password, email address and active sessions.</SectionHeading>
    <div className="account-stack">
      <PasswordChange email={user.email} request={request} onRevoked={onRevoked} />
      <section className="account-card account-card-action">
        <div className="account-card-label"><Mail size={21} aria-hidden="true" /><div><h3>Change Email Address</h3>
          <p>Verify your new address before it replaces {user.email}.</p></div></div>
        <AccountButton onClick={() => setDialog('email')}>Change Email</AccountButton>
      </section>
      <section className="account-card account-card-action">
        <div className="account-card-label"><Monitor size={21} aria-hidden="true" /><div><h3>Sign Out of All Sessions</h3>
          <p>End access on all devices and browsers, including this one.</p></div></div>
        <AccountButton onClick={() => setDialog('sessions')}>Sign Out of All Sessions</AccountButton>
      </section>
    </div>
    {dialog === 'email' && <ChangeEmail user={user} request={request} onClose={() => setDialog('')} onRevoked={onRevoked} />}
    {dialog === 'sessions' && <GlobalLogout email={user.email} request={request} onClose={() => setDialog('')} onRevoked={onRevoked} />}
  </>;
}
