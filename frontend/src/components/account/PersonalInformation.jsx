import { useEffect, useRef, useState } from 'react';
import { Link, useBeforeUnload, useBlocker } from 'react-router-dom';
import { Camera, Check, Crop, Trash2, Upload, User, X } from 'lucide-react';
import { useToasts } from '../Toasts';
import { isRequestUnavailable } from '../../services/api';
import AccountAvatar from '../AccountAvatar';
import AvatarEditor from './AvatarEditor';
import { AccountButton, AccountDialog, AccountError, memberDate, SectionHeading } from './AccountControls';

const supported = ['image/jpeg', 'image/png', 'image/webp'];

export default function PersonalInformation({ user, request, update, confirmSignOut }) {
  const { notify } = useToasts();
  const [name, setName] = useState(user.fullName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(null);
  const [pendingSignOut, setPendingSignOut] = useState(null);
  const input = useRef(null);
  const dirty = name !== user.fullName;
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (dirty || busy || Boolean(photo)) && currentLocation.key !== nextLocation.key);
  useBeforeUnload((event) => {
    if (dirty || busy || photo) { event.preventDefault(); event.returnValue = ''; }
  });

  useEffect(() => {
    confirmSignOut.current = (signOut) => {
      if (dirty || busy) setPendingSignOut(() => signOut);
      else void signOut();
    };
    return () => { confirmSignOut.current = null; };
  }, [confirmSignOut, dirty, busy]);

  async function saveName(event) {
    event.preventDefault();
    if (!dirty || busy || photo) return;
    setBusy(true);
    setError('');
    try {
      const { user: saved } = await request('/profile', 'PATCH', { fullName: name });
      if (update(saved)) {
        setName(saved.fullName);
        notify('Your name has been updated.');
      }
    } catch (cause) {
      if (isRequestUnavailable(cause)) notify('Your name could not be updated. Please try again.', { tone: 'error' });
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  function selectFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    if (!supported.includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP image up to 5 MB.');
      return;
    }
    setPhoto(file);
  }

  async function changeAvatar(operation) {
    if (busy || !user.avatarUrl) return;
    setBusy(true);
    setError('');
    try {
      if (operation === 'crop') {
        const response = await fetch(user.avatarUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error('Your profile picture could not be loaded. Upload a new picture to replace it.');
        setPhoto(await response.blob());
      } else {
        const { user: saved } = await request('/avatar', 'DELETE');
        if (update(saved)) notify('Profile picture removed.');
      }
    } catch (cause) {
      notify(`Profile picture could not be updated. ${cause.message}`, { tone: 'error', duration: 6500 });
    } finally {
      setBusy(false);
    }
  }

  async function saveAvatar(data) {
    const { user: saved } = await request('/avatar', 'POST', data);
    if (update(saved)) notify('Profile picture saved.');
    setPhoto(null);
  }

  return <>
    <SectionHeading title="Personal Information" icon={User}>Update your name and profile picture.</SectionHeading>
    <form onSubmit={saveName}>
      <div className="account-personal-grid">
        <div className="account-stack">
          <label className="account-field">Full name<input autoComplete="name" maxLength={240} required disabled={busy}
            value={name} onChange={(event) => { setName(event.target.value); }} /></label>
          <div className="account-stack account-field-group">
            <label className="account-field">Email address<input type="email" readOnly value={user.email} /></label>
            <p className="account-muted">To change your email address, go to <Link to="/account/security?change=email">Security</Link>.</p>
          </div>
          <label className="account-field">Member since<input value={memberDate.format(new Date(user.createdAt))} readOnly /></label>
        </div>
        <section className="account-photo">
          <h3>Profile picture</h3>
          <div className="account-photo-avatar">
            <AccountAvatar user={user} />
            <button type="button" title="Upload profile picture" className="account-icon-button"
              aria-label="Upload profile picture" disabled={busy} onClick={() => input.current.click()}><Camera size={19} /></button>
          </div>
          <p>Your picture appears here and in the navigation bar.</p>
          <input ref={input} aria-label="Choose profile picture" type="file" accept={supported.join(',')} hidden onChange={selectFile} />
          <div className="account-actions">
            <AccountButton variant="primary" icon={Upload} disabled={busy} onClick={() => input.current.click()}>Upload new</AccountButton>
            <AccountButton icon={Crop} disabled={busy || !user.avatarUrl} onClick={() => changeAvatar('crop')}>Crop</AccountButton>
            <AccountButton icon={Trash2} disabled={busy || !user.avatarUrl} onClick={() => changeAvatar('remove')}>Remove</AccountButton>
          </div>
          <small>JPG, PNG or WebP · Max size 5 MB</small>
        </section>
      </div>
      <AccountError message={error} />
      <div className="account-actions account-form-footer">
        <AccountButton type="submit" variant="primary" icon={Check} disabled={!dirty || busy || !name.trim()}>{busy ? 'Please wait…' : 'Save changes'}</AccountButton>
        <AccountButton icon={X} disabled={!dirty || busy} onClick={() => { setName(user.fullName); setError(''); }}>Cancel</AccountButton>
      </div>
    </form>
    {photo && <AvatarEditor file={photo} onClose={() => setPhoto(null)} onSave={saveAvatar} />}
    {(blocker.state === 'blocked' || pendingSignOut) && !photo && <AccountDialog title={busy ? 'Saving your changes' : 'Discard unsaved changes?'}
      onClose={() => { setPendingSignOut(null); if (blocker.state === 'blocked') blocker.reset(); }}><p>{busy ? 'Wait for the current operation to finish.' : 'Your name changes will be lost if you leave.'}</p>
      <div className="account-actions"><AccountButton onClick={() => { setPendingSignOut(null); if (blocker.state === 'blocked') blocker.reset(); }}>Stay here</AccountButton>
        {!busy && <AccountButton variant="primary" onClick={() => { if (pendingSignOut) void pendingSignOut(); else blocker.proceed(); }}>Discard changes</AccountButton>}</div>
    </AccountDialog>}
  </>;
}
