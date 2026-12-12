import { useCallback, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, CircleX, Clock, Eye, List, Pencil, Plus, RotateCcw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { AdminButton, AdminConfirm, AdminDialog, AdminKpiCard, AdminPagination, AdminSectionHeading, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { useToasts } from '../../components/Toasts';
import { isRequestUnavailable } from '../../services/api';
import { AdminField, AdminMovieCell, AdminQueryState, AdminSearch, AdminSelect, AdminStatus, AdminTable, control, pktDate, shiftDate, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { cancelAdminShowtime, fetchAdminSchedulingOptions, fetchAdminShowtimes } from '../../services/adminService';
import { formatOccupancy } from '../../utils/formatters';
import ScreeningFormatBadge from '../../components/ScreeningFormatBadge';
import screeningFormats from '../../../../shared/screeningFormats.json';

const defaults = { page: 1, limit: 8, sort: 'latest', date: '', cinemaId: '', hallId: '', movieId: '', format: '', status: 'all' };
const statuses = [['all', 'All statuses'], ['scheduled', 'Scheduled'], ['running', 'Running'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const dateLabel = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', weekday: 'short' });

function DayStrip({ active, select }) {
  const [anchor, setAnchor] = useState('');
  const base = anchor || active || pktDate();
  return <div className="admin-showtime-calendar mb-4 flex flex-wrap items-end gap-2">
    <div className="admin-showtime-days flex min-w-0 grow items-center gap-1.5" role="group" aria-label="Pakistan showtime dates">
      <AdminButton icon={ChevronLeft} aria-label="Previous seven days" onClick={() => setAnchor(shiftDate(base, -7))} />
      {Array.from({ length: 7 }, (_, index) => {
        const date = shiftDate(base, index);
        const start = new Date(date + 'T00:00:00+05:00');
        return <button type="button" key={date} aria-pressed={date === active} onClick={() => { setAnchor(base); select(date); }}
          className="flex min-w-[4.1rem] flex-1 flex-col items-center rounded-lg border border-white/12 bg-white/4 px-2 py-1.5 text-xs aria-pressed:border-red-400/65 aria-pressed:bg-red-950/60">
          {weekday.format(start)}<strong>{dateLabel.format(start)}</strong>
        </button>;
      })}
      <AdminButton icon={ChevronRight} aria-label="Next seven days" onClick={() => setAnchor(shiftDate(base, 7))} />
    </div>
    <AdminField label="Date (PKT)"><input className={control} type="date" value={active} onChange={(event) => { setAnchor(''); select(event.target.value); }} /></AdminField>
  </div>;
}

export default function AdminShowtimesPage() {
  const { filters, search, setSearch, change, reset } = useAdminFilters(defaults);
  const [params] = useSearchParams();
  const { notify } = useToasts();
  const [view, setView] = useState('table');
  const [detail, setDetail] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const query = useAdminQuery(useCallback(() => fetchAdminShowtimes(filters), [filters]));
  const options = useAdminQuery(fetchAdminSchedulingOptions);
  const { movies = [], cinemas = [], halls = [] } = options.data ?? {};
  const rows = query.data?.showtimes ?? [];
  const formats = [...new Set([...screeningFormats, ...(query.data?.screeningFormats ?? []),
    ...halls.flatMap((hall) => hall.supportedFormats || [])])];
  const stats = query.data?.stats ?? {};
  const pagination = { page: filters.page, limit: filters.limit, total: query.data?.total ?? 0, onPageChange: (page) => change({ page }) };
  const date = filters.date || pktDate();
  const setDate = (day) => change({ date: day || (view === 'schedule' ? pktDate() : '') });
  const createPath = '/admin/showtimes/new' + (filters.date ? '?date=' + filters.date : '');

  async function confirmCancellation() {
    if (cancelling) return;
    setCancelling(true);
    setCancelError('');
    try {
      await cancelAdminShowtime(cancel.id);
      setCancel(null);
      notify('Showtime cancelled. Temporary seat holds for this screening were released.');
      query.retry();
    } catch (failure) {
      if (isRequestUnavailable(failure)) notify('Showtime cancellation could not be confirmed. Please try again.', { tone: 'error' });
      else setCancelError(failure.message);
    }
    finally { setCancelling(false); }
  }

  function actions(row) {
    return <div className="admin-table-actions">
      <AdminButton icon={Eye} className="admin-action" title="View showtime" aria-label={'View showtime for ' + row.movieTitle} onClick={() => setDetail(row)} />
      <AdminButton icon={Pencil} className="admin-action" title="Edit showtime" aria-label={'Edit showtime for ' + row.movieTitle}
        to={row.computedStatus === 'scheduled' ? '/admin/showtimes/' + row.id + '/edit' : undefined} disabled={row.computedStatus !== 'scheduled'} />
      <AdminButton icon={CircleX} className="admin-action admin-action-danger" title="Cancel showtime" aria-label={'Cancel showtime for ' + row.movieTitle}
        disabled={!['scheduled', 'running'].includes(row.computedStatus)} onClick={() => { setCancelError(''); setCancel(row); }} />
    </div>;
  }

  if (params.get('create') === '1') return <Navigate to={createPath} replace />;
  return <AdminLayout pageTitle="Showtimes" heading={<AdminOperationHeading title="Showtimes Management" description="Manage schedules, screenings and venues in Pakistan Standard Time." />}>
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        ['Non-cancelled showtimes', stats.totalShowtimes, CalendarDays], ['Today’s showtimes', stats.activeToday, Clock],
        ['Upcoming showtimes', stats.upcoming, CalendarDays], ['Cancelled showtimes', stats.cancelled, CircleX],
      ].map(([label, value, icon]) => <AdminKpiCard key={label} variant="operations" label={label} value={value ?? '—'} icon={icon} />)}
    </div>
    <section className="admin-dashboard-panel admin-showtime-list">
      <AdminSectionHeading title="Showtimes" action={<AdminButton variant="primary" icon={Plus} to={createPath}>Add Showtime</AdminButton>} />
      <AdminQueryState query={options} label="Loading scheduling options…" />
      <div className="admin-operations-filters admin-showtime-filters mb-4">
        <AdminSearch value={search} onChange={setSearch} placeholder="Search movie, cinema or hall" />
        <AdminSelect label="Cinema" value={filters.cinemaId} onChange={(cinemaId) => change({ cinemaId, hallId: '' })}
          options={ [['', 'All cinemas'], ...cinemas.map(({ id, name }) => [id, name])] } />
        <AdminSelect label="Hall" value={filters.hallId} onChange={(hallId) => change({ hallId })}
          options={ [['', 'All halls'], ...halls.filter(({ cinemaId }) => !filters.cinemaId || String(cinemaId) === filters.cinemaId).map(({ id, name }) => [id, name])] } />
        <AdminSelect label="Movie" value={filters.movieId} onChange={(movieId) => change({ movieId })}
          options={ [['', 'All movies'], ...movies.map(({ id, title }) => [id, title])] } />
        <AdminSelect label="Format" value={filters.format} onChange={(format) => change({ format })}
          options={ [['', 'All formats'], ...formats.map((format) => [format, format])] } />
        <AdminSelect label="Status" value={filters.status} onChange={(status) => change({ status })} options={statuses} />
        <AdminSelect label="Sort" value={filters.sort} onChange={(sort) => change({ sort })}
          options={ [['latest', 'Latest first'], ['earliest', 'Earliest first']] } />
        <AdminButton icon={RotateCcw} onClick={() => reset({ date: view === 'schedule' ? pktDate() : '', sort: view === 'schedule' ? 'earliest' : 'latest' })}>Reset</AdminButton>
      </div>
      <DayStrip key={view} active={filters.date} select={setDate} />
      <div className="mb-3 flex gap-2">
        <AdminButton icon={List} aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</AdminButton>
        <AdminButton icon={CalendarDays} aria-pressed={view === 'schedule'} onClick={() => { setView('schedule'); change({ date, sort: 'earliest' }); }}>Day schedule</AdminButton>
      </div>
      <AdminQueryState query={query} label="Loading showtimes…" />
      {!query.loading && query.data && (view === 'table' ? <AdminTable rows={rows} empty="No showtimes match these filters." pagination={pagination} minWidth="52rem" columns={[
        ['Movie', (row) => <AdminMovieCell title={row.movieTitle} poster={row.posterPath}>{row.durationMinutes} min</AdminMovieCell>],
        ['Cinema / Hall', (row) => <><p className="admin-table-title" title={row.cinemaName}>{row.cinemaName}</p>
          <p className="admin-table-title text-xs text-zinc-400" title={row.hallName + ' · ' + row.cinemaCity}>{row.hallName} · {row.cinemaCity}</p></>],
        ['Screening date', (row) => formatDatePkt(row.startTime), '5.5rem'],
        ['Time (PKT)', (row) => <><span className="inline-block">{formatTimePkt(row.startTime)} –</span>{' '}
          <span className="inline-block">{formatTimePkt(row.endTime)}</span>{pktDate(row.startTime) !== pktDate(row.endTime) && <span className="block text-xs text-zinc-400">(+1 day)</span>}</>, '7rem'],
        ['Format', (row) => <ScreeningFormatBadge format={row.screeningFormat} />, '5.375rem'],
        ['Pricing', (row) => formatPkr(Math.min(...(row.categoryPrices?.length ? row.categoryPrices.map(({ price }) => price) : [row.basePrice]))), '4.5rem'],
        ['Occupancy', (row) => <><span className="inline-block">{row.bookedSeats}/{row.totalSeats} ·</span>{' '}{formatOccupancy(row.occupancyRate, row.totalSeats)}</>, '5.25rem'],
        ['Status', (row) => <AdminStatus status={row.computedStatus} />, '6.5rem'], ['Actions', actions, '7.125rem'],
      ]} /> : <section className="admin-surface p-4">
        <h2 className="mb-4 font-semibold">Schedule for {formatDatePkt(date + 'T00:00:00+05:00')}</h2>
        <div className="space-y-2">{rows.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
          <div><p className="text-sm font-semibold text-red-300">{formatTimePkt(row.startTime)} – {formatTimePkt(row.endTime)} PKT</p>
            <p className="text-sm">{row.movieTitle} · {row.screeningFormat}</p>
            <p className="text-xs text-zinc-400">{row.cinemaName} · {row.hallName}</p></div>
          <AdminStatus status={row.computedStatus} />{actions(row)}
        </article>)}</div>
        {!rows.length && <p className="p-6 text-sm text-zinc-400">No screenings on this date match the filters.</p>}
        <AdminPagination {...pagination} />
      </section>)}
    </section>
    {detail && <AdminDialog title="Showtime details" onClose={() => setDetail(null)} compact>
      <AdminMovieCell title={detail.movieTitle} poster={detail.posterPath}>{detail.screeningFormat}</AdminMovieCell>
      <p className="mt-3 text-sm">{detail.cinemaName} · {detail.hallName}</p>
      <p className="my-2 text-sm">{formatDatePkt(detail.startTime)} {formatTimePkt(detail.startTime)} – {formatDatePkt(detail.endTime)} {formatTimePkt(detail.endTime)} PKT</p>
      <p className="my-2 text-sm">{detail.bookedSeats} of {detail.totalSeats} seats booked</p>
      <AdminStatus status={detail.computedStatus} />
      <ul className="mt-3 space-y-1 text-sm text-zinc-300">{detail.categoryPrices.map(({ slug, name, price }) => <li key={slug}>{name} · {formatPkr(price)}</li>)}</ul>
    </AdminDialog>}
    {cancel && <AdminConfirm title="Cancel this showtime?" busy={cancelling} error={cancelError} onCancel={() => setCancel(null)} onConfirm={confirmCancellation}>
      {cancel.movieTitle} at {formatTimePkt(cancel.startTime)} PKT. Cancellation releases temporary seat holds. Confirmed bookings are protected.
    </AdminConfirm>}
  </AdminLayout>;
}
