import { formatOccupancy } from '../../utils/formatters';
import { useCallback, useState } from 'react';
import { Armchair, Banknote, ChartNoAxesColumnIncreasing, Download, Ticket, Users } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminKpiCard, AdminNotice, formatDatePkt, formatPkr } from '../../components/admin/AdminUi';
import { DonutChart, HallOccupancyBarChart, TrendAreaChart } from '../../components/admin/AdminCharts';
import { AdminField, AdminHeading, AdminMovieCell, AdminQueryState, AdminSelect, AdminTable, control, filtersPanel, pktDate, primary, secondary, shiftDate, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { downloadAdminReportsCsv, fetchAdminCinemas, fetchAdminMovieOptions, fetchAdminReports } from '../../services/adminService';

const presets = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 365 days'], ['custom', 'Custom date range']];
const number = (value) => Number(value ?? 0).toLocaleString('en-PK');
const showDate = (value) => formatDatePkt(`${value}T00:00:00+05:00`);

function dateRange(days) {
  const endDate = pktDate();
  return { startDate: shiftDate(endDate, 1 - Number(days)), endDate };
}

async function loadOptions() {
  const [movies, { cinemas }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas()]);
  return { movies, cinemas };
}

function CinemaComparison({ cinemas }) {
  const max = Math.max(1, ...cinemas.map((cinema) => cinema.totalBookings));
  if (!cinemas.length) return <p className="py-4 text-sm text-zinc-400">No cinema activity matches this report.</p>;
  return <ul className="space-y-3">{cinemas.slice(0, 5).map((cinema) => <li key={cinema.id}>
    <div className="mb-1 flex items-start justify-between gap-2 text-sm"><span>{cinema.name}</span><strong>{number(cinema.totalBookings)}</strong></div>
    <div className="h-1.5 rounded-full bg-white/10" title={`${formatPkr(cinema.revenue)} revenue`}><div className="h-full rounded-full bg-red-500" style={{ width: `${(cinema.totalBookings / max) * 100}%` }} /></div>
  </li>)}</ul>;
}

export default function AdminReportsPage() {
  const [filters, setFilters] = useState(() => ({ ...dateRange(30), cinemaId: '', movieId: '' }));
  const [preset, setPreset] = useState('30');
  const [draft, setDraft] = useState(() => dateRange(30));
  const [metric, setMetric] = useState('revenue');
  const [dateError, setDateError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportMessage, setExportMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const options = useAdminQuery(loadOptions);
  const query = useAdminQuery(useCallback(() => fetchAdminReports(filters), [filters]));
  const { movies = [], cinemas = [] } = options.data || {};
  const report = query.data;
  const kpis = report?.kpis;
  const change = (changes) => {
    setExportMessage('');
    setExportError('');
    setFilters((previous) => ({ ...previous, ...changes }));
  };
  const customPending = preset === 'custom' && (draft.startDate !== filters.startDate || draft.endDate !== filters.endDate);

  function selectPreset(value) {
    setPreset(value);
    setDateError('');
    if (value === 'custom') setDraft({ startDate: filters.startDate, endDate: filters.endDate });
    else change(dateRange(value));
  }

  function applyDates(event) {
    event.preventDefault();
    if (!draft.startDate || !draft.endDate || draft.startDate > draft.endDate) {
      setDateError('Choose a start date on or before the end date.');
      return;
    }
    setDateError('');
    change(draft);
  }

  async function exportReport() {
    if (exporting || query.loading || customPending) return;
    setExporting(true);
    setExportError('');
    setExportMessage('');
    try {
      await downloadAdminReportsCsv(filters);
      setExportMessage('Report CSV downloaded with the displayed filters.');
    } catch (failure) {
      setExportError(failure.message);
    } finally {
      setExporting(false);
    }
  }

  const cinemaColumns = [
    ['Cinema', (row) => <>{row.name}<span className="block text-xs text-zinc-400">{row.city}</span></>], ['Bookings', (row) => number(row.totalBookings)],
    ['Revenue', (row) => formatPkr(row.revenue)], ['Occupancy', (row) => formatOccupancy(row.avgOccupancy)],
  ];

  return <AdminLayout pageTitle="Reports & Analytics">
    <AdminHeading title="Reports & Analytics" actions={<button type="button" className={primary} disabled={!report || query.loading || exporting || customPending} onClick={exportReport}><Download size={17} />{exporting ? 'Exporting…' : 'Export report CSV'}</button>}>Track simulated revenue, confirmed bookings and screening occupancy.</AdminHeading>
    <AdminQueryState query={options} label="Loading report filters…" />
    <div className={filtersPanel}>
      <AdminSelect label="Date range (PKT)" value={preset} onChange={selectPreset} options={presets} />
      <AdminSelect label="Cinema" value={filters.cinemaId} onChange={(cinemaId) => change({ cinemaId })} options={[[ '', 'All cinemas'], ...cinemas.map((item) => [item.id, item.name])]} />
      <AdminSelect label="Movie" value={filters.movieId} onChange={(movieId) => change({ movieId })} options={[[ '', 'All movies'], ...movies.map((item) => [item.id, item.title])]} />
      {preset === 'custom' && <form onSubmit={applyDates} className="flex flex-wrap items-end gap-3">
        <AdminField label="Start date"><input type="date" className={control} required value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} /></AdminField>
        <AdminField label="End date"><input type="date" className={control} required value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} /></AdminField>
        <button className={secondary} type="submit">Apply dates</button>
      </form>}
    </div>
    {dateError && <AdminNotice error>{dateError}</AdminNotice>}
    {exportError && <AdminNotice error onRetry={exportReport}>{exportError}</AdminNotice>}
    {exportMessage && <AdminNotice>{exportMessage}</AdminNotice>}
    <AdminQueryState query={query} label="Loading report…" />
    {!query.loading && !query.error && report && <div className="space-y-5">
      <div className="flex flex-wrap justify-between gap-2 text-sm text-zinc-300"><p>Showing {showDate(report.range.startDate)} – {showDate(report.range.endDate)} PKT</p><p>Average confirmed booking value · <strong>{kpis.averageBookingValue == null ? '—' : formatPkr(kpis.averageBookingValue)}</strong></p></div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminKpiCard label="Net simulated revenue" value={formatPkr(kpis.totalRevenue)} growth={kpis.revenueGrowth} subtext={`Gross ${formatPkr(kpis.grossPayments)} · Refunds ${formatPkr(kpis.simulatedRefunds)}`} sparkPoints={report.trend.slice(-8).map((row) => row.revenue)} icon={Banknote} />
        <AdminKpiCard label="Confirmed bookings" value={number(kpis.totalBookings)} growth={kpis.bookingsGrowth} subtext={kpis.bookingsGrowth == null ? 'No prior-period comparison' : 'vs previous period'} sparkPoints={report.trend.slice(-8).map((row) => row.bookings)} icon={Ticket} tone="green" />
        <AdminKpiCard label="Unique customers" value={number(kpis.activeBookingUsers)} subtext="Customers with confirmed bookings" icon={Users} tone="amber" />
        <AdminKpiCard label="Seat occupancy" value={formatOccupancy(kpis.avgOccupancy, kpis.totalSeats)} subtext={`${number(kpis.bookedSeats)} of ${number(kpis.totalSeats)} screening seats booked`} icon={Armchair} tone="purple" />
      </div>
      <div className="grid min-w-0 gap-4 2xl:grid-cols-[2fr_1fr_1fr]">
        <section className="admin-surface min-w-0 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><ChartNoAxesColumnIncreasing size={18} className="text-red-400" />{metric === 'revenue' ? 'Revenue trend' : 'Booking activity'}</h2>
            <div className="flex gap-1">{[['revenue', 'Revenue'], ['bookings', 'Bookings']].map(([key, label]) => <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)} className={metric === key ? primary : secondary}>{label}</button>)}</div>
          </div>
          <TrendAreaChart key={`${metric}-${report.range.startDate}-${report.range.endDate}-${filters.cinemaId}-${filters.movieId}`} data={report.trend} valueKey={metric} formatValue={metric === 'revenue' ? formatPkr : number} />
        </section>
        <section className="admin-surface p-4"><h2 className="mb-3 font-semibold">Bookings by status</h2>
          <DonutChart centerValue={number(report.statusDistribution.confirmed + report.statusDistribution.cancelled)} centerLabel="Bookings" segments={[
            { label: 'Confirmed', value: report.statusDistribution.confirmed, color: '#e50914' },
            { label: 'Cancelled', value: report.statusDistribution.cancelled, color: '#79717c' },
          ]} />
          <p className="mt-3 text-xs text-zinc-400">{number(report.statusDistribution.failedPayments)} failed payment attempts, counted separately.</p>
        </section>
        <section className="admin-surface min-w-0 p-4"><h2 className="font-semibold">Hall occupancy</h2><p className="mt-1 text-xs text-zinc-400">Halls ranked by booked seats</p><HallOccupancyBarChart items={report.hallOccupancy} /></section>
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Top movies by confirmed bookings</h2><AdminTable minWidth="min-w-[460px]" rows={report.topMovies} empty="No movie performance data matches this report." columns={[
          ['Movie', (row) => <AdminMovieCell title={row.title} poster={row.posterPath} />], ['Bookings', (row) => number(row.bookings)], ['Revenue', (row) => formatPkr(row.revenue)], ['Occupancy', (row) => formatOccupancy(row.occupancy)],
        ]} /></section>
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Top cinemas by confirmed bookings</h2><AdminTable minWidth="min-w-[460px]" rows={report.topCinemas} empty="No cinema performance data matches this report." columns={cinemaColumns} /></section>
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <section className="admin-surface p-4"><h2 className="mb-3 font-semibold">Cinema performance comparison</h2><CinemaComparison cinemas={report.topCinemas} /></section>
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Hall occupancy ranking</h2><AdminTable minWidth="min-w-[460px]" rows={report.hallOccupancy} empty="No screenings match this occupancy report." columns={[
          ['Hall', (row) => <>{row.hallName}<span className="block text-xs text-zinc-400">{row.cinemaName}</span></>], ['Booked seats', (row) => number(row.bookedSeats)], ['Screening capacity', (row) => number(row.totalSeats)], ['Occupancy', (row) => formatOccupancy(row.occupancy, row.totalSeats)],
        ]} /></section>
      </div>
      <p className="text-xs text-zinc-400">Gross payments use payment dates and simulated refunds use cancellation dates. Net revenue is gross less refunds in the selected period. Bookings use creation dates, and occupancy uses screening dates. Screening capacity sums each screening’s sellable seats. Historical occupancy uses current hall capacity.</p>
    </div>}
  </AdminLayout>;
}
