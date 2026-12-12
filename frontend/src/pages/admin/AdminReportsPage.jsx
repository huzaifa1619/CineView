import { formatOccupancy } from '../../utils/formatters';
import { useCallback, useId, useState } from 'react';
import { Armchair, Banknote, ChartNoAxesColumnIncreasing, ChevronDown, Download, RotateCcw, Ticket } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminButton, AdminEmpty, AdminKpiCard, AdminNotice, AdminSectionHeading, formatDatePkt } from '../../components/admin/AdminUi';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { useToasts } from '../../components/Toasts';
import ScreeningFormatBadge from '../../components/ScreeningFormatBadge';
import { DonutChart, HallOccupancyBarChart, TrendAreaChart } from '../../components/admin/AdminCharts';
import { AdminField, AdminMovieCell, AdminQueryState, AdminSelect, AdminTable, control, filtersPanel, pktDate, shiftDate, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { downloadAdminReport, fetchAdminCinemas, fetchAdminMovieOptions, fetchAdminReports } from '../../services/adminService';
import { reportNumber as number, reportPkr as formatPkr } from '../../../../shared/reportFormatting.mjs';

const presets = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 365 days'], ['custom', 'Custom date range']];
const showDate = (value) => formatDatePkt(`${value}T00:00:00+05:00`);

function dateRange(days) {
  const endDate = pktDate();
  return { startDate: shiftDate(endDate, 1 - Number(days)), endDate };
}

async function loadOptions() {
  const [movies, { cinemas }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas()]);
  return { movies, cinemas };
}

function ExportReport({ disabled, exporting, onExport }) {
  const menu = useId();
  return <details className="admin-report-export" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary').focus();
    }
  }}>
    <summary className="admin-button admin-button--primary" aria-controls={menu} aria-disabled={disabled}
      onClick={(event) => { if (disabled) event.preventDefault(); }}>
      <Download size={16} aria-hidden="true" />{exporting ? 'Exporting…' : 'Export report'}<ChevronDown size={15} aria-hidden="true" />
    </summary>
    <div id={menu} className="admin-report-export-menu">
      {['pdf', 'csv'].map((format) => <button key={format} type="button" disabled={disabled} onClick={(event) => {
        const details = event.currentTarget.closest('details');
        details.open = false;
        details.querySelector('summary').focus();
        onExport(format);
      }}>Export as {format.toUpperCase()}</button>)}
    </div>
  </details>;
}

export default function AdminReportsPage() {
  const { notify, clear } = useToasts();
  const [filters, setFilters] = useState(() => ({ ...dateRange(30), cinemaId: '', movieId: '' }));
  const [preset, setPreset] = useState('30');
  const [draft, setDraft] = useState(() => dateRange(30));
  const [metric, setMetric] = useState('revenue');
  const [dateError, setDateError] = useState('');
  const [exporting, setExporting] = useState(false);
  const options = useAdminQuery(loadOptions);
  const query = useAdminQuery(useCallback(() => fetchAdminReports(filters), [filters]));
  const { movies = [], cinemas = [] } = options.data || {};
  const report = query.data;
  const kpis = report?.kpis;
  const change = (changes) => {
    clear('reports-export');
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

  function resetFilters() {
    setPreset('30');
    setDateError('');
    change({ ...dateRange(30), cinemaId: '', movieId: '' });
  }

  async function exportReport(format) {
    if (exporting || query.loading || customPending) return;
    setExporting(true);
    clear('reports-export');
    try {
      await downloadAdminReport(format, filters);
      notify(`Report ${format.toUpperCase()} downloaded with the displayed filters.`);
    } catch (failure) {
      notify(failure.message, { tone: 'error', key: 'reports-export', action: () => exportReport(format) });
    } finally {
      setExporting(false);
    }
  }

  const revenueScale = Math.max(1, ...(report?.topCinemas ?? []).map((cinema) => Math.abs(cinema.revenue)));
  const cinemaColumns = [
    ['Cinema', (row) => <><p className="admin-table-title" title={row.name}>{row.name}</p><span className="block text-xs text-zinc-400">{row.city}</span></>], ['Bookings', (row) => number(row.totalBookings), '4.75rem'],
    ['Net revenue', (row) => <>{formatPkr(row.revenue)}
      <div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-white/10">
        <div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.abs(row.revenue) / revenueScale * 100}%` }} />
      </div></>, '7rem'], ['Occupancy', (row) => formatOccupancy(row.avgOccupancy), '6rem'],
  ];

  return <AdminLayout pageTitle="Reports & Analytics" heading={<AdminOperationHeading icon={ChartNoAxesColumnIncreasing}
    title="Reports & Analytics" description="Track simulated revenue, confirmed bookings and cinema performance." />}>
    <AdminQueryState query={options} label="Loading report filters…" />
    <AdminSectionHeading title="Report filters" action={<ExportReport disabled={!report || query.loading || exporting || customPending}
      exporting={exporting} onExport={exportReport} />} />
    <section aria-label="Report filters" className={`${filtersPanel} admin-report-filters`}>
      <AdminSelect label="Date range (PKT)" value={preset} onChange={selectPreset} options={presets} />
      <AdminSelect label="Cinema" value={filters.cinemaId} onChange={(cinemaId) => change({ cinemaId })} options={[[ '', 'All cinemas'], ...cinemas.map((item) => [item.id, item.name])]} />
      <AdminSelect label="Movie" value={filters.movieId} onChange={(movieId) => change({ movieId })} options={[[ '', 'All movies'], ...movies.map((item) => [item.id, item.title])]} />
      <AdminButton icon={RotateCcw} onClick={resetFilters}>Reset</AdminButton>
      {preset === 'custom' && <form onSubmit={applyDates} className="flex basis-full flex-wrap items-end gap-3">
        <AdminField label="Start date"><input type="date" className={control} required value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} /></AdminField>
        <AdminField label="End date"><input type="date" className={control} required value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} /></AdminField>
        <AdminButton type="submit">Apply dates</AdminButton>
      </form>}
    </section>
    {dateError && <AdminNotice error>{dateError}</AdminNotice>}
    <AdminQueryState query={query} label="Loading report…" />
    {!query.loading && !query.error && report && <div className="space-y-5">
      <div className="flex flex-wrap justify-between gap-2 text-sm text-zinc-300"><p>Showing {showDate(report.range.startDate)} – {showDate(report.range.endDate)} PKT</p><p>Average confirmed booking value · <strong>{kpis.averageBookingValue == null ? '—' : formatPkr(kpis.averageBookingValue)}</strong></p></div>
      {!kpis.showtimes && !kpis.totalBookings && !report.statusDistribution.cancelled && !report.paymentDistribution?.succeeded &&
        !report.paymentDistribution?.failed && <AdminEmpty>No booking, payment or screening activity matches this report.</AdminEmpty>}
      <div className="admin-business-metrics">
        <AdminKpiCard variant="operations" label="Net simulated revenue" value={formatPkr(kpis.totalRevenue)} growth={kpis.revenueGrowth} subtext={kpis.revenueGrowth == null ? undefined : 'vs previous period'} icon={Banknote} />
        <AdminKpiCard variant="operations" label="Confirmed bookings" value={number(kpis.totalBookings)} growth={kpis.bookingsGrowth} subtext={kpis.bookingsGrowth == null ? undefined : 'vs previous period'} icon={Ticket} />
        <AdminKpiCard variant="operations" label="Tickets sold" value={number(kpis.ticketsSold)} subtext={`${number(kpis.activeBookingUsers)} unique customers`} icon={Ticket} />
        <AdminKpiCard variant="operations" label="Average occupancy" value={formatOccupancy(kpis.avgOccupancy, kpis.totalSeats)} subtext={`${number(kpis.bookedSeats)} of ${number(kpis.totalSeats)} screening seats booked`} icon={Armchair} />
      </div>
      <dl className="admin-report-totals">
        <div><dt>Gross payments</dt><dd>{formatPkr(kpis.grossPayments)}</dd></div>
        <div><dt>Simulated refunds</dt><dd>{formatPkr(kpis.simulatedRefunds)}</dd></div>
        <div><dt>Active showtimes</dt><dd>{number(kpis.showtimes)}</dd></div>
      </dl>
      <div className="admin-report-charts">
        <section className="admin-dashboard-panel min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="admin-section-heading flex items-center gap-2"><ChartNoAxesColumnIncreasing size={18} className="text-rose-400" />{({ revenue: 'Net revenue trend', bookings: 'Booking activity', tickets: 'Tickets sold trend' })[metric]}</h2>
            <div className="admin-business-quick-filters">{[['revenue', 'Revenue'], ['bookings', 'Bookings'], ['tickets', 'Tickets']].map(([key, label]) => <AdminButton key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</AdminButton>)}</div>
          </div>
          <TrendAreaChart key={`${metric}-${report.range.startDate}-${report.range.endDate}-${filters.cinemaId}-${filters.movieId}`} data={report.trend} valueKey={metric} formatValue={metric === 'revenue' ? formatPkr : number} />
        </section>
        <section className="admin-dashboard-panel"><h2 className="admin-section-heading mb-3">Bookings by status</h2>
          <DonutChart centerValue={number(report.statusDistribution.confirmed + report.statusDistribution.cancelled)} centerLabel="Bookings" segments={[
            { label: 'Confirmed', value: report.statusDistribution.confirmed, color: '#e50914' },
            { label: 'Cancelled', value: report.statusDistribution.cancelled, color: '#79717c' },
          ]} />
        </section>
        <section className="admin-dashboard-panel"><h2 className="admin-section-heading mb-3">Payment attempts</h2>
          <DonutChart centerValue={number((report.paymentDistribution?.succeeded ?? 0) + (report.paymentDistribution?.failed ?? 0))}
            centerLabel="Attempts" segments={[
              { label: 'Succeeded', value: report.paymentDistribution?.succeeded ?? 0, color: '#e50914' },
              { label: 'Failed', value: report.paymentDistribution?.failed ?? 0, color: '#ad7183' },
            ]} />
        </section>
      </div>
      <section className="admin-dashboard-panel min-w-0">
        <h2 className="admin-section-heading mb-3">Confirmed bookings by screening format</h2>
        {report.screeningFormats?.length ? <ul className="flex flex-wrap gap-3">
          {report.screeningFormats.map(({ format, count }) => <li key={format} className="flex items-center gap-2 rounded-lg border border-white/10 px-2.5 py-1.5 text-sm">
            <ScreeningFormatBadge format={format} /><span>{number(count)}</span>
          </li>)}
        </ul> : <p className="text-sm text-zinc-400">No confirmed bookings match this period.</p>}
      </section>
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Top movies by confirmed bookings</h2><AdminTable minWidth="23rem" rows={report.topMovies} empty="No movie performance data matches this report." columns={[
          ['Movie', (row) => <AdminMovieCell title={row.title} poster={row.posterPath} />], ['Bookings', (row) => number(row.bookings), '4.5rem'], ['Tickets', (row) => number(row.tickets), '3.5rem'], ['Net revenue', (row) => formatPkr(row.revenue), '6.25rem'], ['Occupancy', (row) => formatOccupancy(row.occupancy), '6rem'],
        ]} /></section>
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Cinema performance</h2><AdminTable minWidth="23rem" rows={report.topCinemas} empty="No cinema performance data matches this report." columns={cinemaColumns} /></section>
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <section className="admin-dashboard-panel min-w-0"><h2 className="admin-section-heading">Hall occupancy</h2><p className="mt-1 text-xs text-zinc-400">Halls ranked by booked seats</p><HallOccupancyBarChart items={report.hallOccupancy} /></section>
        <section className="min-w-0"><h2 className="mb-2 font-semibold">Hall occupancy ranking</h2><AdminTable minWidth="23rem" rows={report.hallOccupancy} empty="No screenings match this occupancy report." columns={[
          ['Hall', (row) => <><p className="admin-table-title" title={row.hallName}>{row.hallName}</p><span className="admin-table-title text-xs text-zinc-400" title={row.cinemaName}>{row.cinemaName}</span></>], ['Booked seats', (row) => number(row.bookedSeats), '4.75rem'], ['Screening capacity', (row) => number(row.totalSeats), '6rem'], ['Occupancy', (row) => formatOccupancy(row.occupancy, row.totalSeats), '5.5rem'],
        ]} /></section>
      </div>
      <p className="text-xs text-zinc-400">Payments use payment dates, refunds use cancellation dates, and bookings and tickets sold use booking creation dates. Occupancy uses screening dates and current sellable hall capacity.</p>
    </div>}
  </AdminLayout>;
}
