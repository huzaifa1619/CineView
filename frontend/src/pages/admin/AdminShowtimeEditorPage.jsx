import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, Clapperboard, Layers, List, Ticket } from 'lucide-react';
import { AdminEditPanel, AdminEditor, useAdminLeaveGuard } from '../../components/admin/AdminEditor';
import { AdminFormActions, AdminNotice, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { useToasts } from '../../components/Toasts';
import { AdminField, AdminQueryState, AdminSelect, AdminStatus, control, pktDate, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { createAdminShowtime, fetchAdminSchedulingOptions, fetchAdminShowtime, updateAdminShowtime } from '../../services/adminService';
import screeningFormats from '../../../../shared/screeningFormats.json';

const parent = { to: '/admin/showtimes', label: 'Showtimes' };
const timeInput = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const defaults = [
  { slug: 'standard', name: 'Standard', price: 1000 },
  { slug: 'premium', name: 'Premium', price: 1500 },
  { slug: 'vip', name: 'VIP', price: 2000 },
];

function availableFormats(hall, initial) {
  const supported = hall?.supportedFormats ?? [];
  return supported.filter((format) => screeningFormats.includes(format) ||
    (initial?.hallId === hall?.id && initial?.screeningFormat === format));
}

function ShowtimeForm({ initial, lookups, date }) {
  const { movies, cinemas, halls } = lookups;
  const [form, setForm] = useState(() => ({
    movieId: String(initial?.movieId ?? ''), cinemaId: String(initial?.cinemaId ?? ''), hallId: String(initial?.hallId ?? ''),
    screeningFormat: initial?.screeningFormat ?? '',
    date: initial ? pktDate(initial.startTime) : /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : pktDate(),
    time: initial ? timeInput.format(new Date(initial.startTime)) : '',
  }));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const { notify, clear } = useToasts();
  const errorKey = `showtime-save-${initial?.id ?? 'new'}`;
  const guard = useAdminLeaveGuard(dirty, saving);
  const update = (values) => { setDirty(true); setForm((current) => ({ ...current, ...values })); };
  const hall = halls.find((item) => String(item.id) === form.hallId);
  const cinema = cinemas.find((item) => String(item.id) === form.cinemaId);
  const movie = movies.find((item) => String(item.id) === form.movieId);
  const formats = availableFormats(hall, initial);
  const sameHall = Boolean(initial && initial.hallId === hall?.id);
  const hallPrices = hall?.categoryPrices?.length ? hall.categoryPrices : defaults;
  const prices = sameHall && initial.categoryPrices?.length ? initial.categoryPrices : hallPrices;
  const standard = hallPrices.find(({ slug }) => slug === 'standard')?.price ?? 1000;
  const start = form.date && form.time ? new Date(form.date + 'T' + form.time + ':00+05:00') : null;
  const validStart = start && Number.isFinite(start.getTime());
  const end = validStart && movie ? new Date(start.getTime() + movie.durationMinutes * 60000) : null;
  const locked = Boolean(initial && initial.computedStatus !== 'scheduled');
  const dateText = validStart ? formatDatePkt(start) : form.date ? formatDatePkt(form.date + 'T00:00:00+05:00') : '—';

  async function save(event) {
    event.preventDefault();
    if (saving || locked) return;
    if (!hall || !movie || !formats.includes(form.screeningFormat) || !validStart || start <= new Date()) {
      setError('Choose an available movie, cinema, hall and format, and enter a future Pakistan screening time.');
      return;
    }
    setSaving(true);
    setError('');
    clear(errorKey);
    try {
      const payload = { movieId: movie.id, hallId: hall.id, startTime: start.toISOString(), screeningFormat: form.screeningFormat };
      if (!sameHall) payload.basePrice = Number(standard);
      if (initial) await updateAdminShowtime(initial.id, payload);
      else await createAdminShowtime(payload);
      guard.finish(parent.to, initial ? 'Showtime updated.' : 'Showtime scheduled.');
    } catch (failure) {
      const message = failure.message || 'Could not save this showtime.';
      if (failure.status === 400) setError(message);
      else notify(message, { tone: 'error', key: errorKey, duration: failure.status === 409 ? null : undefined });
    }
    finally { setSaving(false); }
  }

  return <>
    {locked && <AdminNotice error>Only scheduled showtimes can be edited. Use Showtimes Management to review this screening.</AdminNotice>}
    <form onSubmit={save} className="space-y-4 text-sm">
      <fieldset disabled={saving || locked} className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)]">
        <div className="space-y-4">
          <AdminEditPanel title="Movie & Venue" icon={Clapperboard}>
            <div className="grid gap-3 sm:grid-cols-3">
              <AdminSelect label="Movie" required value={form.movieId} onChange={(movieId) => update({ movieId })}
                options={ [['', 'Select a movie'], ...movies.filter((item) => item.status !== 'inactive' || item.id === initial?.movieId).map(({ id, title }) => [id, title])] } />
              <AdminSelect label="Cinema" required value={form.cinemaId}
                onChange={(cinemaId) => update({ cinemaId, hallId: '', screeningFormat: '' })}
                options={ [['', 'Select a cinema'], ...cinemas.filter((item) => item.isActive || item.id === initial?.cinemaId).map(({ id, name }) => [id, name])] } />
              <AdminSelect label="Hall" required disabled={!form.cinemaId} value={form.hallId}
                onChange={(hallId) => {
                  const selected = halls.find(({ id }) => String(id) === hallId);
                  update({ hallId, screeningFormat: availableFormats(selected, initial)[0] ?? '' });
                }} options={ [['', 'Select a hall'], ...halls.filter((item) => String(item.cinemaId) === form.cinemaId
                  && (item.isActive || item.id === initial?.hallId)).map(({ id, name }) => [id, name])] } />
            </div>
          </AdminEditPanel>
          <AdminEditPanel title="Date & Time" icon={CalendarDays}>
            <div className="grid gap-3 sm:grid-cols-3">
              <AdminField label="Screening date (PKT)"><input className={control} type="date" required min={pktDate()}
                value={form.date} onChange={(event) => update({ date: event.target.value })} /></AdminField>
              <AdminField label="Start time (PKT)"><input className={control} type="time" required
                value={form.time} onChange={(event) => update({ time: event.target.value })} /></AdminField>
              <AdminField label="Runtime"><output className="admin-input block px-3 py-2.5 text-sm">{movie ? movie.durationMinutes + ' minutes' : '—'}</output></AdminField>
            </div>
          </AdminEditPanel>
          <AdminEditPanel title="Screening Format" icon={Layers}>
            {formats.length ? <div role="radiogroup" aria-label="Screening format" className="flex flex-wrap gap-2">
              {formats.map((format) => <label key={format} className="flex min-w-24 items-center gap-2 rounded-lg border border-white/15 px-3 py-2 has-checked:border-red-400/65 has-checked:bg-red-950/50">
                <input type="radio" name="screeningFormat" className="accent-red-600" value={format} required
                  checked={form.screeningFormat === format} onChange={() => update({ screeningFormat: format })} />{format}
              </label>)}
            </div> : <p className="text-sm text-zinc-400">Choose a hall to see its existing formats.</p>}
          </AdminEditPanel>
          <AdminEditPanel title="Seat Category Pricing" icon={Ticket}>
            <p className="mb-2 text-xs text-zinc-400">{sameHall ? 'Saved prices for this screening.' : 'Prices follow the selected hall’s category setup.'}</p>
            <div className="grid gap-2 sm:grid-cols-3">{prices.map(({ slug, name, price }) => <div key={slug} className="rounded-lg border border-white/10 bg-black/20 p-2.5">
              <p className="text-xs text-zinc-300">{name}</p><p className="mt-0.5 font-semibold">{formatPkr(price)}</p>
            </div>)}</div>
          </AdminEditPanel>
        </div>
        <AdminEditPanel title="Showtime Summary" icon={List}>
          <dl className="divide-y divide-white/10 text-sm">
            {[
              ['Movie', movie?.title], ['Cinema', cinema?.name], ['Hall', hall?.name], ['Date', dateText],
              ['Start (PKT)', validStart ? formatTimePkt(start) : null],
              ['End (PKT)', end ? formatDatePkt(end) + ' · ' + formatTimePkt(end) : null],
              ['Format', form.screeningFormat], ['Status', <AdminStatus status={initial?.computedStatus ?? 'scheduled'} />],
            ].map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(5rem,1fr)_minmax(0,1.5fr)] gap-2 py-3">
              <dt className="text-zinc-400">{label}</dt><dd className="break-words font-medium">{value || '—'}</dd>
            </div>)}
          </dl>
          <p className="mt-3 text-xs text-zinc-400">End time uses the movie runtime. The server checks overlaps and protected screenings when you save.</p>
        </AdminEditPanel>
      </fieldset>
      <div className="admin-edit-footer">
        {error && <AdminNotice error>{error}</AdminNotice>}
        {locked ? <button type="button" className="admin-button admin-button--secondary" onClick={() => navigate(parent.to)}>Back to Showtimes</button>
          : <AdminFormActions busy={saving} label={initial ? 'Save Changes' : 'Save Showtime'} onCancel={() => navigate(parent.to)} />}
      </div>
    </form>
    {guard.dialog}
  </>;
}

export default function AdminShowtimeEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const load = useCallback(async () => {
    const [lookups, detail] = await Promise.all([fetchAdminSchedulingOptions(), id ? fetchAdminShowtime(id) : null]);
    return { lookups, initial: detail?.showtime };
  }, [id]);
  const query = useAdminQuery(load);
  return <AdminEditor title={id ? 'Edit Showtime' : 'Add Showtime'} description="Schedule a screening for a specific movie, cinema and hall."
    icon={CalendarDays} parent={parent}>
    <AdminQueryState query={query} label="Loading scheduling options…" />
    {!query.loading && query.data && <ShowtimeForm key={id ?? 'new'} {...query.data} date={params.get('date')} />}
  </AdminEditor>;
}
