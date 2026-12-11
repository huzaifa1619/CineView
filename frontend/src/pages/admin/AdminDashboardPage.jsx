import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, Building2, CalendarPlus, Clapperboard, Film, Ticket, Users } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  AdminButton, AdminEmpty, AdminKpiCard, AdminSectionHeading, formatDatePkt, formatPkr, formatTimePkt,
} from '../../components/admin/AdminUi';
import { AdminQueryState, AdminTableRegion, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { DonutChart, TrendAreaChart } from '../../components/admin/AdminCharts';
import MovieImage from '../../components/MovieImage';
import { fetchAdminDashboard } from '../../services/adminService';
import { fetchFeaturedMovies } from '../../services/movieService';
import { formatOccupancy } from '../../utils/formatters';
import { useAuth } from '../../hooks/useAuth';

const ranges = [['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['365d', 'Last 365 days']];
const metrics = { bookings: 'Bookings Overview', revenue: 'Revenue Overview', users: 'Customer Growth' };
const quickActions = [
  { label: 'Add Movie', to: '/admin/movies/new', Icon: Clapperboard },
  { label: 'Add Cinema', to: '/admin/cinemas/new', Icon: Building2 },
  { label: 'Add Showtime', to: '/admin/showtimes/new', Icon: CalendarPlus },
  { label: 'Manage Users', to: '/admin/users', Icon: Users },
];
const number = (value) => value.toLocaleString('en-PK');
// The API can return zero growth for two empty periods.
const growth = (value) => Number.isFinite(value) && value !== 0 ? value : undefined;

function ViewLink({ to, children }) {
  return <Link to={to} className="inline-flex items-center gap-2 text-sm font-medium text-[#ff8793] hover:underline">
    {children}<ArrowRight size={15} aria-hidden="true" />
  </Link>;
}

function FeaturedMovie() {
  const query = useAdminQuery(fetchFeaturedMovies);
  const [movieId, setMovieId] = useState(null);
  const movies = query.data?.movies ?? [];
  const movie = movies.find((entry) => entry.id === movieId) ?? movies[0];

  return <section className="admin-dashboard-feature" aria-label="Featured movies">
    <AdminQueryState query={query} label="Loading featured movies…" />
    {!query.loading && !query.error && (movie ? <>
      <MovieImage key={movie.id} eager src={movie.backdropPath || movie.posterPath} alt=""
        style={{ objectPosition: `${movie.backdropPositionX ?? 50}% ${movie.backdropPositionY ?? 50}%` }} />
      <span className="rounded-full border border-red-400/30 bg-[#471a24]/90 px-3 py-1 text-xs font-semibold">
        {movie.status === 'now_showing' ? 'Now Showing' : 'Coming Soon'}
      </span>
      <h2 className="my-2 max-w-[82%] break-words text-2xl font-bold leading-[1.08] tracking-tight sm:text-4xl xl:text-5xl">{movie.title}</h2>
      {movie.genres?.length > 0 && <ul aria-label="Genres" className="mb-3 flex flex-wrap gap-1.5">
        {movie.genres.map((genre) => <li key={genre.id} className="rounded-full bg-black/65 px-2.5 py-1 text-xs text-zinc-100">{genre.name}</li>)}
      </ul>}
      <AdminButton to={`/admin/movies/${movie.id}/edit`} variant="primary">
        Manage Movie <ArrowRight size={15} aria-hidden="true" />
      </AdminButton>
      {movies.length > 1 && <div role="group" aria-label="Choose featured movie" className="mt-3 flex flex-wrap gap-1 self-center">
        {movies.map((entry) => <button key={entry.id} type="button" aria-label={`Show ${entry.title}`} aria-pressed={entry.id === movie.id}
          onClick={() => setMovieId(entry.id)} className="flex h-6 w-6 items-center justify-center rounded-full">
          <span className={`block h-1.5 rounded-full ${entry.id === movie.id ? 'w-4 bg-[#ff6475]' : 'w-1.5 bg-white/65'}`} />
        </button>)}
      </div>}
    </> : <AdminEmpty>No movies are featured. <Link to="/admin/movies" className="text-red-200 underline">Manage movies</Link></AdminEmpty>)}
  </section>;
}

function BookingTrend({ data, range, onRangeChange, loading }) {
  const [metric, setMetric] = useState('bookings');
  return <section aria-label="Dashboard activity" className="admin-dashboard-panel">
    <AdminSectionHeading title={metrics[metric]} action={
      <select className="admin-input px-3 text-sm" aria-label="Dashboard date range" value={range} onChange={(event) => onRangeChange(event.target.value)}>
        {ranges.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    } />
    <div role="group" aria-label="Chart metric" className="mb-1 flex flex-wrap gap-1">
      {Object.keys(metrics).map((key) => <button key={key} type="button" aria-pressed={key === metric} onClick={() => setMetric(key)}
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize ${key === metric ? 'bg-red-950 text-red-100' : 'text-zinc-300 hover:bg-white/10'}`}>{key}</button>)}
    </div>
    {loading ? <p role="status" className="admin-empty mt-4">Updating activity…</p>
      : <TrendAreaChart key={`${range}-${metric}`} data={data?.trend} valueKey={metric} labelSize={16}
        formatValue={(value) => metric === 'revenue' ? formatPkr(value) : `${number(value)} ${metric}`} />}
  </section>;
}

function RecentBookings({ bookings, loading }) {
  return <section className="admin-dashboard-panel">
    <AdminSectionHeading title="Recent Bookings" action={<ViewLink to="/admin/bookings">View All</ViewLink>}>Latest confirmed bookings in this period</AdminSectionHeading>
    {loading ? <p role="status" className="admin-empty">Loading recent bookings…</p>
      : bookings.length ? <AdminTableRegion label="Recent bookings table">
      <table className="admin-data-table min-w-[31rem]">
        <colgroup><col className="w-[5.75rem]" /><col /><col /><col className="w-[6rem]" /><col className="w-[3.25rem]" /><col className="w-[4.75rem]" /></colgroup>
        <thead><tr>{['Booking ID', 'Movie', 'Cinema', 'Showtime', 'Seats', 'Amount'].map((label) => <th key={label} scope="col" className="px-2.5">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/[0.07]">
          {bookings.map((booking) => <tr key={booking.id}>
            <td>
              <Link className="font-semibold text-red-200 hover:underline" to={`/admin/bookings?booking=${encodeURIComponent(booking.bookingReference)}`}>
                {booking.bookingReference}
              </Link>
              <p className="admin-table-title text-xs text-zinc-400" title={booking.customerName}>{booking.customerName}</p>
            </td>
            <td className="font-medium"><p className="admin-table-title" title={booking.movieTitle}>{booking.movieTitle}</p></td>
            <td><p className="admin-table-title" title={booking.cinemaName}>{booking.cinemaName}</p><p className="admin-table-title text-xs text-zinc-400" title={booking.hallName}>{booking.hallName}</p></td>
            <td>{formatDatePkt(booking.showtimeStart)}<p className="text-xs text-zinc-400">{formatTimePkt(booking.showtimeStart)} PKT</p></td>
            <td>{booking.seats.join(', ') || '—'}</td>
            <td className="font-semibold">{formatPkr(booking.totalAmount)}</td>
          </tr>)}
        </tbody>
      </table>
    </AdminTableRegion> : <AdminEmpty>No confirmed bookings in this period.</AdminEmpty>}
  </section>;
}

function QuickActions() {
  return <section className="admin-dashboard-panel flex flex-col">
    <AdminSectionHeading title="Quick Actions" />
    <div className="grid flex-1 grid-cols-2 gap-3">
      {quickActions.map(({ label, Icon, to }) => <Link className="admin-dashboard-quick" key={to} to={to}>
        <Icon size={27} strokeWidth={1.7} aria-hidden="true" />{label}
      </Link>)}
    </div>
  </section>;
}

function BookingBreakdown({ items, movies = false }) {
  const booked = items.filter((item) => item.bookings > 0);
  const max = Math.max(1, ...booked.map((item) => item.bookings));
  return booked.length ? <ul className="space-y-3">
    {booked.map((item) => <li key={item.id}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 break-words">{item.name ?? item.title}</span>
        <strong className="shrink-0">{number(item.bookings)}</strong>
      </div>
      {movies && <p className="text-xs text-zinc-400">{formatPkr(item.revenue)}</p>}
      <div className="mt-1 h-1.5 rounded-full bg-white/8" aria-hidden="true">
        <div className="h-full rounded-full bg-[#b82e42]" style={{ width: `${item.bookings / max * 100}%` }} />
      </div>
    </li>)}
  </ul> : <AdminEmpty>No bookings in this period.</AdminEmpty>;
}

function OperationalOverview({ data }) {
  const { kpis, bookingStatusDistribution: statuses } = data;
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Net Simulated Revenue" action={<Banknote size={21} className="text-red-300" aria-hidden="true" />} />
      <p className="text-2xl font-bold">{formatPkr(kpis.totalRevenue)}</p>
      {growth(kpis.revenueGrowth) !== undefined && <p className="mt-1 text-xs text-zinc-300">{kpis.revenueGrowth > 0 ? '+' : ''}{kpis.revenueGrowth}% vs previous period</p>}
      <dl className="mt-3 grid gap-2 text-sm text-zinc-300">
        <div className="flex justify-between gap-2"><dt>Gross payments</dt><dd>{formatPkr(kpis.grossPayments)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Refunds</dt><dd>{formatPkr(kpis.simulatedRefunds)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Active halls</dt><dd>{kpis.activeHalls} / {kpis.totalHalls}</dd></div>
      </dl>
    </section>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Seat Occupancy">Based on screening dates in this period (PKT)</AdminSectionHeading>
      <DonutChart centerValue={formatOccupancy(kpis.occupancyRate, kpis.totalSeats)} centerLabel="Occupancy" segments={[
        { label: 'Occupied', value: kpis.occupiedSeats, color: '#e50914' },
        { label: 'Available', value: kpis.availableSeats, color: '#535056' },
      ]} />
      <p className="mt-2 text-xs text-zinc-300">Screening seat capacity: {number(kpis.totalSeats)}</p>
    </section>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Booking Status">Confirmed and cancelled in the selected period</AdminSectionHeading>
      <DonutChart centerValue={statuses.confirmed + statuses.cancelled} centerLabel="Bookings" segments={[
        { label: 'Confirmed', value: statuses.confirmed, color: '#e50914' },
        { label: 'Cancelled', value: statuses.cancelled, color: '#535056' },
      ]} />
      <p className="mt-2 text-xs text-zinc-300">Active seat holds now: {data.activeReservations}</p>
    </section>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Bookings by Cinema" />
      <BookingBreakdown items={data.bookingsByCinema} />
    </section>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Top Movies" action={<ViewLink to="/admin/reports">View reports</ViewLink>} />
      <BookingBreakdown items={data.topMovies} movies />
    </section>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title="Upcoming Showtimes" action={<ViewLink to="/admin/showtimes">View showtimes</ViewLink>} />
      {data.upcomingShowtimes.length ? <ul className="divide-y divide-white/10">
        {data.upcomingShowtimes.map((showtime) => <li key={showtime.id} className="py-2 text-sm">
          <strong>{showtime.movieTitle}</strong>
          <p className="text-xs text-zinc-400">{showtime.cinemaName} · {showtime.hallName}</p>
          <p className="text-xs text-red-200">{formatDatePkt(showtime.startTime)} · {formatTimePkt(showtime.startTime)} PKT</p>
        </li>)}
      </ul> : <AdminEmpty>No upcoming showtimes.</AdminEmpty>}
    </section>
  </div>;
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [range, setRange] = useState('7d');
  const load = useCallback(() => fetchAdminDashboard({ range }), [range]);
  const query = useAdminQuery(load);
  const { kpis } = query.data ?? {};
  const heading = <div className="min-w-0">
    <h1 className="break-words text-xl font-bold leading-tight tracking-tight text-white sm:text-3xl">Welcome back, <span className="text-[#ff697b]">{user?.fullName?.trim().split(/\s+/)[0] || 'Administrator'}</span></h1>
    <p className="mt-1 text-xs text-zinc-300 sm:text-sm">Here’s what’s happening at CineView.</p>
  </div>;

  return <AdminLayout pageTitle="Dashboard" heading={heading}>
    <div className="space-y-4 xl:space-y-5">
      {(!kpis || query.error) && <AdminQueryState query={query} label="Loading dashboard statistics…" />}
      {kpis && <section aria-label="Dashboard statistics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <AdminKpiCard variant="dashboard" label="Confirmed Bookings" value={number(kpis.confirmedBookings)} icon={Ticket}
          growth={growth(kpis.bookingsGrowth)} subtext={growth(kpis.bookingsGrowth) === undefined ? 'Selected period' : 'vs previous period'} />
        <AdminKpiCard variant="dashboard" label="Registered Customers" value={number(kpis.registeredCustomers)} icon={Users}
          growth={growth(kpis.usersGrowth)} subtext={growth(kpis.usersGrowth) === undefined ? `${number(kpis.activeCustomers)} active` : `new vs previous period · ${number(kpis.activeCustomers)} active`} />
        <AdminKpiCard variant="dashboard" label="Active Movies" value={number(kpis.activeMovies)} icon={Film}
          subtext={`${kpis.nowShowingMovies} now showing · ${kpis.comingSoonMovies} coming soon`} />
        <AdminKpiCard variant="dashboard" label="Total Cinemas" value={number(kpis.totalCinemas)} icon={Building2}
          subtext={`${kpis.activeCinemas} active`} />
      </section>}
      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.29fr)_minmax(0,1fr)]">
        <FeaturedMovie />
        <BookingTrend data={query.data} loading={query.loading} range={range} onRangeChange={setRange} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <RecentBookings bookings={query.data?.recentBookings ?? []} loading={query.loading && !query.data} />
        <QuickActions />
      </div>
      {query.data && <OperationalOverview data={query.data} />}
    </div>
  </AdminLayout>;
}
