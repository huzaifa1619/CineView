import { formatOccupancy } from '../../utils/formatters';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, CircleX, Clock, Eye, List, Pencil, Plus } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminFilterToolbar from '../../components/admin/AdminFilterToolbar';
import { AdminConfirm, AdminDialog, AdminKpiCard, AdminNotice, AdminPagination, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { AdminField, AdminHeading, AdminMovieCell, AdminQueryState, AdminSelect, AdminStatus, AdminTable, control, pktDate, primary, secondary, shiftDate, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { cancelAdminShowtime, createAdminShowtime, fetchAdminCinemas, fetchAdminHalls, fetchAdminMovieOptions, fetchAdminShowtimes, updateAdminShowtime } from '../../services/adminService';

const defaultFilters = { page: 1, limit: 8, sort: 'latest', date: '', cinemaId: '', hallId: '', movieId: '', format: '', status: 'all' };
const statuses = ['scheduled', 'running', 'completed', 'cancelled'];
const labels = { scheduled: 'Scheduled', running: 'Running', completed: 'Completed', cancelled: 'Cancelled' };
const timeInput = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

async function loadOptions() {
  const [movies, { cinemas }, { halls }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas(), fetchAdminHalls()]);
  return { movies, cinemas, halls };
}

function ShowtimeForm({ initial, date, lookups, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    movieId: String(initial?.movieId ?? ''), cinemaId: String(initial?.cinemaId ?? ''), hallId: String(initial?.hallId ?? ''),
    screeningFormat: initial?.screeningFormat ?? '', base: initial?.basePrice ?? '',
    date: initial ? pktDate(initial.startTime) : date || pktDate(), time: initial ? timeInput.format(new Date(initial.startTime)) : '',
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { movies, cinemas, halls } = lookups;
  const hall = halls.find((item) => String(item.id) === form.hallId);
  const movie = movies.find((item) => String(item.id) === form.movieId);
  const hallPrices = hall?.categoryPrices || [];
  const standard = Number(hallPrices.find((price) => price.slug === 'standard')?.price ?? 1000);
  const base = form.base === '' ? standard : Number(form.base);
  const formats = hall ? (hall.supportedFormats?.length ? hall.supportedFormats : ['2D']) : [];
  const start = form.date && form.time ? new Date(`${form.date}T${form.time}:00+05:00`) : null;
  const end = start && movie ? new Date(start.getTime() + movie.durationMinutes * 60000) : null;
  const usesSavedPrices = initial && String(initial.hallId) === form.hallId && Number(initial.basePrice) === base;
  const prices = usesSavedPrices ? initial.categoryPrices : hallPrices.map((price) => ({ ...price, price: Math.round((Number(price.price) + base - standard) * 100) / 100 }));
  const update = (changes) => setForm((previous) => ({ ...previous, ...changes }));

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    if (!hall || !movie || !formats.includes(form.screeningFormat) || !start || start <= new Date()) {
      setError('Choose an available movie, cinema, hall and format, and enter a future Pakistan screening time.');
      return;
    }
    if (!(base > 0) || prices.some(({ price }) => price < 0.01 || price > 99999999.99)) {
      setError('Enter a base price that keeps every category price positive and within range.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = { movieId: Number(form.movieId), hallId: Number(form.hallId), screeningFormat: form.screeningFormat, startTime: start.toISOString(), basePrice: base };
      if (initial) await updateAdminShowtime(initial.id, payload);
      else await createAdminShowtime(payload);
      onSaved(initial ? 'Showtime updated.' : 'Showtime created.');
    } catch (failure) {
      setError(failure.message || 'The showtime could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return <AdminDialog title={initial ? 'Edit Showtime' : 'Create Showtime'} busy={saving} onClose={onClose}>
    {error && <AdminNotice error>{error}</AdminNotice>}
    <form onSubmit={save}>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
        <AdminSelect label="Movie" required value={form.movieId} onChange={(movieId) => update({ movieId })} options={[
          ['', 'Select a movie'], ...movies.filter((item) => item.status !== 'inactive' || item.id === initial?.movieId).map((item) => [item.id, item.title]),
        ]} />
        <AdminSelect label="Cinema" required value={form.cinemaId} onChange={(cinemaId) => update({ cinemaId, hallId: '', screeningFormat: '', base: '' })} options={[
          ['', 'Select a cinema'], ...cinemas.filter((item) => item.isActive || item.id === initial?.cinemaId).map((item) => [item.id, item.name]),
        ]} />
        <AdminSelect label="Hall" required disabled={!form.cinemaId} value={form.hallId} onChange={(hallId) => {
          const selected = halls.find((item) => String(item.id) === hallId);
          update({ hallId, screeningFormat: selected ? selected.supportedFormats?.[0] || '2D' : '', base: '' });
        }} options={[
          ['', 'Select a hall'], ...halls.filter((item) => String(item.cinemaId) === form.cinemaId && (item.isActive || item.id === initial?.hallId)).map((item) => [item.id, item.name]),
        ]} />
        <AdminSelect label="Screening format" required disabled={!hall} value={form.screeningFormat} onChange={(screeningFormat) => update({ screeningFormat })} options={[
          ['', 'Select a format'], ...formats.map((format) => [format, format]),
        ]} />
        <AdminField label="Screening date (PKT)"><input type="date" required min={pktDate()} className={control} value={form.date} onChange={(event) => update({ date: event.target.value })} /></AdminField>
        <AdminField label="Start time (PKT)"><input type="time" required className={control} value={form.time} onChange={(event) => update({ time: event.target.value })} /></AdminField>
        <AdminField label="Standard base price (PKR)"><input type="number" min="0.01" max="99999999.99" step="0.01" className={control} disabled={!hall} value={form.base} placeholder={String(standard)} onChange={(event) => update({ base: event.target.value })} /></AdminField>
        <div className="rounded-xl bg-white/5 p-3 text-sm text-zinc-300">Expected end · {end ? `${formatDatePkt(end)} at ${formatTimePkt(end)} PKT` : 'Select a movie and start time'}</div>
      </fieldset>
      {hall && <div className="my-4 rounded-xl border border-white/10 p-3 text-sm">
        <p className="font-semibold">Seat category prices</p>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-zinc-300">{prices?.map((price) => <span key={price.slug}>{price.name} · {formatPkr(price.price)}</span>)}</div>
        {!prices?.length && <p className="mt-2 text-zinc-400">Category prices are unavailable for this screening.</p>}
      </div>}
      <div className="mt-4 flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose} disabled={saving}>Cancel</button><button className={primary} type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Showtime'}</button></div>
    </form>
  </AdminDialog>;
}

export default function AdminShowtimesPage() {
  const { filters, search, setSearch, change, reset } = useAdminFilters(defaultFilters);
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('table');
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [message, setMessage] = useState('');
  const query = useAdminQuery(useCallback(() => fetchAdminShowtimes(filters), [filters]));
  const options = useAdminQuery(loadOptions);
  const { movies = [], cinemas = [], halls = [] } = options.data || {};
  const formats = [...new Set(halls.flatMap((hall) => hall.supportedFormats || []))].sort();
  const rows = query.data?.showtimes || [];
  const stats = query.data?.stats || {};
  const pagination = { page: filters.page, limit: filters.limit, total: query.data?.total ?? 0, onPageChange: (page) => change({ page }) };
  const selectedDate = filters.date || pktDate();
  useEffect(() => {
    if (options.data && params.get('create') === '1') {
      setForm({});
      const next = new URLSearchParams(params);
      next.delete('create');
      setParams(next, { replace: true });
    }
  }, [options.data, params, setParams]);

  function setViewMode(mode) {
    setView(mode);
    if (mode === 'schedule') change({ date: selectedDate, sort: 'earliest' });
  }

  async function confirmCancellation() {
    if (cancelling) return;
    setCancelling(true);
    setCancelError('');
    try {
      await cancelAdminShowtime(cancel.id);
      setCancel(null);
      setMessage('Showtime cancelled. Temporary seat holds for this screening were released.');
      query.retry();
    } catch (failure) {
      setCancelError(failure.message);
    } finally {
      setCancelling(false);
    }
  }

  function actions(row) {
    return <div className="flex gap-1">
      <button type="button" className={secondary} aria-label={`View showtime for ${row.movieTitle}`} onClick={() => setDetail(row)}><Eye size={16} /></button>
      <button type="button" className={secondary} aria-label={`Edit showtime for ${row.movieTitle}`} disabled={row.computedStatus !== 'scheduled' || !options.data} onClick={() => setForm({ row })}><Pencil size={16} /></button>
      <button type="button" className={`${secondary} text-red-300`} aria-label={`Cancel showtime for ${row.movieTitle}`} disabled={!['scheduled', 'running'].includes(row.computedStatus)} onClick={() => { setCancelError(''); setCancel(row); }}><CircleX size={16} /></button>
    </div>;
  }

  return <AdminLayout pageTitle="Showtimes">
    <AdminHeading title="Showtimes" actions={<button className={primary} type="button" disabled={!options.data} onClick={() => setForm({})}><Plus size={18} /> Add Showtime</button>}>Manage movie schedules, halls and screening times in Pakistan Standard Time.</AdminHeading>
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <AdminKpiCard label="Non-cancelled showtimes" value={stats.totalShowtimes ?? '—'} icon={CalendarDays} subtext="Across all venues, including completed" />
      <AdminKpiCard label="Today’s showtimes" value={stats.activeToday ?? '—'} icon={Clock} tone="green" />
      <AdminKpiCard label="Upcoming showtimes" value={stats.upcoming ?? '—'} icon={CalendarDays} tone="amber" />
      <AdminKpiCard label="Cancelled showtimes" value={stats.cancelled ?? '—'} icon={CircleX} tone="purple" />
    </div>
    {message && <AdminNotice>{message}</AdminNotice>}
    <AdminQueryState query={options} label="Loading scheduling options…" />
    <AdminFilterToolbar search={search} setSearch={setSearch} placeholder="Search movie, cinema or hall" applied={filters}
      defaults={{ date: view === 'schedule' ? pktDate() : defaultFilters.date, cinemaId: defaultFilters.cinemaId, hallId: defaultFilters.hallId, movieId: defaultFilters.movieId, format: defaultFilters.format, status: defaultFilters.status }}
      sortOptions={view === 'schedule' ? [['earliest','Earliest screening'],['latest','Latest screening']] : [['latest','Latest screening'],['earliest','Earliest screening']]} onSort={(sort) => change({ sort })}
      onApply={change} onClear={() => reset(view === 'schedule' ? { date: pktDate(), sort: 'earliest' } : {})}>
      {(draft, edit) => <>
          <AdminField label="Screening date"><input className={control} type="date" value={draft.date} onChange={(event) => edit({ date: event.target.value || (view === 'schedule' ? pktDate() : '') })} /></AdminField>
          <AdminSelect label="Cinema" value={draft.cinemaId} onChange={(cinemaId) => edit({ cinemaId, hallId: '' })} options={[[ '', 'All cinemas'], ...cinemas.map((item) => [item.id, item.name])]} />
          <AdminSelect label="Hall" value={draft.hallId} onChange={(hallId) => edit({ hallId })} options={[[ '', 'All halls'], ...halls.filter((hall) => !draft.cinemaId || String(hall.cinemaId) === draft.cinemaId).map((item) => [item.id, `${item.cinemaName} · ${item.name}`])]} />
          <AdminSelect label="Movie" value={draft.movieId} onChange={(movieId) => edit({ movieId })} options={[[ '', 'All movies'], ...movies.map((item) => [item.id, item.title])]} />
          <AdminSelect label="Format" value={draft.format} onChange={(format) => edit({ format })} options={[[ '', 'All formats'], ...formats.map((item) => [item, item])]} />
          <AdminSelect label="Status" value={draft.status} onChange={(status) => edit({ status })} options={[[ 'all', 'All statuses'], ...statuses.map((item) => [item, labels[item]])]} />
      </>}
    </AdminFilterToolbar>
    <div className="mb-4 flex flex-wrap justify-between gap-3">
      <div className="flex gap-2">{[['table', 'Table', List], ['schedule', 'Day schedule', CalendarDays]].map(([mode, label, Icon]) => <button key={mode} type="button" aria-pressed={view === mode} className={view === mode ? primary : secondary} onClick={() => setViewMode(mode)}><Icon size={16} /> {label}</button>)}</div>
      <div className="flex items-center gap-2">
        <button className={secondary} type="button" aria-label="Previous day" onClick={() => change({ date: shiftDate(selectedDate, -1) })}><ChevronLeft size={16} /></button>
        <button className={secondary} type="button" onClick={() => change({ date: pktDate() })}>Today</button>
        <button className={secondary} type="button" aria-label="Next day" onClick={() => change({ date: shiftDate(selectedDate, 1) })}><ChevronRight size={16} /></button>
      </div>
    </div>
    <AdminQueryState query={query} label="Loading showtimes…" />
    {!query.loading && !query.error && query.data && (view === 'table' ? <AdminTable rows={rows} empty="No showtimes match these filters." pagination={pagination} columns={[
      ['Movie', (row) => <AdminMovieCell title={row.movieTitle} poster={row.posterPath}>{row.durationMinutes} min · {row.screeningFormat}</AdminMovieCell>],
      ['Cinema / Hall', (row) => <>{row.cinemaName}<div className="text-xs text-zinc-400">{row.hallName} · {row.cinemaCity}</div></>],
      ['Screening date', (row) => formatDatePkt(row.startTime)],
      ['Time (PKT)', (row) => <span className="whitespace-nowrap">{formatTimePkt(row.startTime)} – {formatTimePkt(row.endTime)}{pktDate(row.startTime) !== pktDate(row.endTime) && ' (+1 day)'}</span>],
      ['Seats / Occupancy', (row) => <div className="min-w-24"><span>{row.bookedSeats}/{row.totalSeats} · {formatOccupancy(row.occupancyRate, row.totalSeats)}</span><div className="mt-1 h-1.5 rounded bg-white/10"><div className="h-full rounded bg-red-500" style={{ width: `${Math.min(100, row.occupancyRate)}%` }} /></div></div>],
      ['Status', (row) => <AdminStatus status={row.computedStatus} />], ['Actions', actions],
    ]} /> : <section className="admin-surface p-4">
      <h2 className="mb-4 font-semibold">Schedule for {formatDatePkt(`${selectedDate}T00:00:00+05:00`)}</h2>
      <div className="space-y-2">{rows.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
        <div><p className="text-sm font-semibold text-red-300">{formatTimePkt(row.startTime)} – {formatTimePkt(row.endTime)} PKT</p><p className="text-sm">{row.movieTitle} · {row.screeningFormat}</p><p className="text-xs text-zinc-400">{row.cinemaName} · {row.hallName}</p></div>
        <AdminStatus status={row.computedStatus} />{actions(row)}
      </article>)}</div>
      {!rows.length && <p className="p-6 text-sm text-zinc-400">No screenings on this date match the filters.</p>}
      <AdminPagination {...pagination} />
    </section>)}
    {form && <ShowtimeForm initial={form.row} date={filters.date} lookups={options.data} onClose={() => setForm(null)} onSaved={(notice) => {
      setMessage(notice); setForm(null); query.retry();
    }} />}
    {detail && <AdminDialog title="Showtime details" onClose={() => setDetail(null)} compact>
      <AdminMovieCell title={detail.movieTitle} poster={detail.posterPath}>{detail.screeningFormat}</AdminMovieCell>
      <p className="mt-4 text-sm">{detail.cinemaName} · {detail.hallName}</p>
      <p className="mt-2 text-sm text-zinc-300">{formatDatePkt(detail.startTime)} {formatTimePkt(detail.startTime)} – {formatDatePkt(detail.endTime)} {formatTimePkt(detail.endTime)} PKT</p>
      <p className="my-3 text-sm">{detail.bookedSeats} of {detail.totalSeats} seats booked · Base {formatPkr(detail.basePrice)}</p>
      <AdminStatus status={detail.computedStatus} />
      <ul className="mt-3 space-y-1 text-sm text-zinc-300">{detail.categoryPrices.map((price) => <li key={price.slug}>{price.name} · {formatPkr(price.price)}</li>)}</ul>
    </AdminDialog>}
    {cancel && <AdminConfirm title="Cancel this showtime?" busy={cancelling} error={cancelError} onCancel={() => setCancel(null)} onConfirm={confirmCancellation}>
      {cancel.movieTitle} at {formatTimePkt(cancel.startTime)} PKT. Cancellation releases temporary seat holds. Screenings with confirmed bookings are protected.
    </AdminConfirm>}
  </AdminLayout>;
}
