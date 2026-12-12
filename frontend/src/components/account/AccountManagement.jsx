import { useState } from 'react';
import { AlertTriangle, CalendarDays, Check, CircleCheck, Clapperboard, Mail, Settings, Ticket, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest, isRequestUnavailable } from '../../services/api';
import { useToasts } from '../Toasts';
import { AccountButton, AccountDialog, AccountError, memberDate, PasswordInput, PasswordUsername, screeningDate, SectionHeading } from './AccountControls';

function BookingPoster({ path }) {
  const [missing, setMissing] = useState(false);
  return path && !missing ? <img src={path} alt="" onError={() => setMissing(true)} /> : <Clapperboard size={20} aria-hidden="true" />;
}

function DeleteDialog({ email, result, close, request, onRevoked, changeResult }) {
  const { notify } = useToasts();
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function remove(event) {
    event.preventDefault();
    if (busy || !result.eligible || confirmation !== 'DELETE ACCOUNT') return;
    const currentPassword = new FormData(event.currentTarget).get('currentPassword');
    setBusy(true);
    setError('');
    try {
      await request('', 'DELETE', { currentPassword, confirmation });
      onRevoked('Your account was deleted.');
    } catch (cause) {
      if (cause.status === 409 && cause.errors?.eligible === false) changeResult(cause.errors);
      else if (isRequestUnavailable(cause)) notify('Account deletion could not be confirmed. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <AccountDialog title={result.eligible ? 'Delete Your Account' : 'You can’t delete your account yet'} onClose={close} busy={busy}>
    {result.eligible ? <form className="account-stack" method="post" onSubmit={remove}>
      <PasswordUsername email={email} />
      <div className="account-dialog-intro"><span className="account-section-icon"><Trash2 aria-hidden="true" /></span>
        <p>This action is permanent and cannot be undone.</p></div>
      <ul className="account-delete-list">
        {[
          'Your account access and active sessions will be removed.',
          'Your personal information and profile picture will be deleted.',
          'Your preferred cinema will be removed.',
          'Your booking history will no longer be available to you.',
          'Anonymized business and transaction records will be retained for reporting.',
        ].map((item) => <li key={item}><Check size={15} aria-hidden="true" />{item}</li>)}
      </ul>
      <PasswordInput label="Current password" name="currentPassword" disabled={busy} />
      <label className="account-field">Type DELETE ACCOUNT to confirm
        <input required value={confirmation} autoComplete="off" spellCheck={false} disabled={busy}
          onChange={(event) => setConfirmation(event.target.value)} /></label>
      <AccountError message={error} />
      <div className="account-actions">
        <AccountButton icon={X} disabled={busy} onClick={close}>Cancel</AccountButton>
        <AccountButton variant="primary" icon={Trash2} type="submit" disabled={busy || confirmation !== 'DELETE ACCOUNT'}>
          {busy ? 'Deleting…' : 'Delete Account Permanently'}
        </AccountButton>
      </div>
    </form> : <div className="account-stack">
      <div className="account-dialog-intro"><span className="account-section-icon"><CalendarDays aria-hidden="true" /></span>
        {result.bookings.length > 0 && <p>Cancel eligible bookings or wait for the screenings to finish before deleting your account.</p>}
        {result.pendingTransactions && <p>A payment or refund is still being resolved. Check your bookings and try again once it is complete.</p>}
      </div>
      {result.bookings.length > 0 && <section className="account-card">
        <h3>Upcoming or Ongoing Bookings ({result.bookings.length})</h3>
        <ul className="account-blocked-bookings">
          {result.bookings.map((booking) => <li key={booking.reference}>
            <span className="account-booking-poster"><BookingPoster path={booking.posterPath} /></span>
            <div><strong>{booking.movieTitle || 'Screening'}</strong>
              <small>{booking.startTime ? screeningDate.format(new Date(booking.startTime)) + ' PKT' : 'Screening time unavailable'}</small>
              <small>{[booking.cinemaName, booking.hallName].filter(Boolean).join(' · ')}</small>
            </div><span className="account-badge is-warning">{booking.status}</span>
          </li>)}
        </ul>
      </section>}
      <div className="account-actions"><AccountButton onClick={close}>Back to Account</AccountButton>
        <Link className="account-button is-primary" to="/my-bookings"><Ticket size={17} aria-hidden="true" />Manage My Bookings</Link></div>
    </div>}
  </AccountDialog>;
}

export default function AccountManagement({ user, request, onRevoked }) {
  const canDelete = user.role === 'user';
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function check() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setResult(await apiRequest('/account/deletion-eligibility'));
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <SectionHeading title="Account Management" icon={Settings}>
      {canDelete ? 'View your account details and manage permanent actions.' : 'View your account details.'}
    </SectionHeading>
    <div className="account-stack">
      <section className="account-card">
        <h3>Account Summary</h3>
        <dl className="account-details">
          <div><dt><Mail size={17} />Email address</dt><dd>{user.email}</dd></div>
          <div><dt><CalendarDays size={17} />Member since</dt><dd>{memberDate.format(new Date(user.createdAt))}</dd></div>
          <div><dt><CircleCheck size={17} />Account status</dt><dd><span className="account-badge">{user.isActive ? 'Active' : 'Inactive'}</span></dd></div>
        </dl>
      </section>
      {canDelete && <section className="account-card account-card-action account-danger">
        <div className="account-card-label"><AlertTriangle size={23} aria-hidden="true" />
          <div><h3>Delete Account</h3><p>Permanently delete your CineView account and personal data.</p></div></div>
        <AccountButton variant="primary" disabled={busy} onClick={check}>{busy ? 'Checking bookings…' : 'Delete Account'}</AccountButton>
      </section>}
      <AccountError message={error} />
    </div>
    {canDelete && result && <DeleteDialog key={String(result.eligible)} email={user.email} result={result} close={() => setResult(null)}
      request={request} onRevoked={onRevoked} changeResult={setResult} />}
  </>;
}
