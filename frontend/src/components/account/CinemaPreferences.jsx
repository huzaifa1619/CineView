import { useEffect, useState } from 'react';
import { Building2, Check, MapPin, Trash2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { usePreferredCinema } from '../../hooks/usePreferredCinema';
import { fetchCinemaById, fetchCinemas } from '../../services/showtimeService';
import { AccountButton, AccountDialog, AccountError, SectionHeading } from './AccountControls';
import { returnState } from '../../utils/customerNavigation';

function CinemaArtwork({ cinema }) {
  const [missing, setMissing] = useState(false);
  return cinema.imagePath && !missing
    ? <img src={cinema.imagePath} alt="" onError={() => setMissing(true)} />
    : <Building2 size={29} aria-hidden="true" />;
}

function CinemaChooser({ close, preferred }) {
  const [catalog, setCatalog] = useState(null);
  const [selection, setSelection] = useState(preferred.preferredId ?? '');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCinemas().then(({ cinemas }) => { if (active) setCatalog(cinemas); })
      .catch((cause) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [attempt]);

  async function submit(event) {
    event.preventDefault();
    if (!selection || preferred.disabled || saving) return;
    setSaving(true);
    setError('');
    try {
      if (await preferred.setPreferredId(Number(selection))) close();
    } finally {
      setSaving(false);
    }
  }

  return <AccountDialog title="Choose Your Preferred Cinema" onClose={close} busy={saving}>
    <form className="account-stack" onSubmit={submit}>
      {!catalog && !error && <p role="status">Loading cinemas…</p>}
      <AccountError message={error || preferred.error} />
      {!catalog && error && <AccountButton onClick={() => { setError(''); setAttempt(attempt + 1); }}>Try again</AccountButton>}
      {catalog?.length === 0 && <p>No active cinemas are available.</p>}
      {!!catalog?.length && <label className="account-field">Cinema
        <select value={selection} required disabled={saving} onChange={(event) => setSelection(event.target.value)}>
          <option value="">Select a cinema</option>
          {catalog.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name} · {cinema.city}</option>)}
        </select>
      </label>}
      <div className="account-actions"><AccountButton onClick={close} disabled={saving}>Cancel</AccountButton>
        <AccountButton type="submit" variant="primary" icon={Check} disabled={!selection || !catalog || preferred.disabled || saving ||
          Number(selection) === preferred.preferredId}>{saving ? 'Saving…' : 'Save Preference'}</AccountButton></div>
    </form>
  </AccountDialog>;
}

export default function CinemaPreferences({ browse }) {
  const location = useLocation();
  const preferred = usePreferredCinema();
  const { preferredId, error, disabled, retry, setPreferredId } = preferred;
  const [result, setResult] = useState(null);
  const [choose, setChoose] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = result?.id === preferredId ? result : null;

  useEffect(() => {
    if (!preferredId) return;
    const controller = new AbortController();
    fetchCinemaById(preferredId, { signal: controller.signal })
      .then(({ cinema }) => { if (!controller.signal.aborted) setResult({ id: preferredId, cinema }); })
      .catch((cause) => { if (!controller.signal.aborted) setResult({ id: preferredId, error: cause.message, missing: cause.status === 404 }); });
    return () => controller.abort();
  }, [preferredId, attempt]);

  return <>
    <SectionHeading title="Cinema Preferences" icon={MapPin}>Choose the cinema that appears first in Nearby Cinemas.</SectionHeading>
    <section className="account-card account-stack">
      <div className="account-card-label"><MapPin aria-hidden="true" size={21} /><div><h3>Preferred Cinema</h3>
        <p>You can change or remove your preference at any time.</p></div></div>
      <AccountError message={error} />
      {retry && <AccountButton onClick={retry}>Reload preference</AccountButton>}
      {!preferredId && !error && <p className="account-muted">{disabled ? 'Loading your preference…' : 'You haven’t selected a preferred cinema yet.'}</p>}
      {preferredId && !current && <p className="account-muted" role="status">Loading cinema details…</p>}
      {current?.error && <><AccountError message={current.missing ? 'Your preferred cinema is no longer available.' : current.error} />
        {!current.missing && <AccountButton onClick={() => { setResult(null); setAttempt(attempt + 1); }}>Retry cinema details</AccountButton>}</>}
      {current?.cinema && <article className="account-preferred">
        <span className="account-preferred-image"><CinemaArtwork key={preferredId} cinema={current.cinema} /></span>
        <div><Link className="account-preferred-title" to={'/cinemas/' + preferredId} state={returnState(location)}>{current.cinema.name}</Link>
          <p className="account-muted">{[current.cinema.address, current.cinema.city].filter(Boolean).join(' · ')}</p>
          {!!current.cinema.facilities?.length && <ul className="account-facilities">
            {current.cinema.facilities.map((facility) => <li key={facility}>{facility}</li>)}
          </ul>}
        </div>
        <span className="account-badge"><Check size={13} />Preferred</span>
      </article>}
      <div className="account-actions">
        <AccountButton variant="primary" disabled={disabled} onClick={() => setChoose(true)}>
          {preferredId ? 'Change Preferred Cinema' : 'Choose Preferred Cinema'}</AccountButton>
        {preferredId && <AccountButton icon={Trash2} disabled={disabled} onClick={() => setPreferredId(null)}>Remove Preference</AccountButton>}
        <AccountButton icon={MapPin} onClick={browse}>Browse Nearby Cinemas</AccountButton>
      </div>
    </section>
    {choose && <CinemaChooser close={() => setChoose(false)} preferred={preferred} />}
  </>;
}
