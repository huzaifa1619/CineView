import { formatOccupancy } from '../../utils/formatters';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Ticket,
  Users,
  Film,
  Building2,
  Armchair,
  Plus,
  BarChart3,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminKpiCard, AdminLoading, AdminNotice, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { DonutChart, TrendAreaChart } from '../../components/admin/AdminCharts';
import { fetchAdminDashboard } from '../../services/adminService';
import { useAuth } from '../../hooks/useAuth';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [range, setRange] = useState('30d');
  const [metric, setMetric] = useState('revenue');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchAdminDashboard({ range })
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, reload]);

  const kpis = data?.kpis || {};
  const cinemaBookings = (data?.bookingsByCinema || []).filter((cinema) => cinema.bookings > 0);
  const topMovies = (data?.topMovies || []).filter((movie) => movie.bookings > 0);
  const maxCinemaBookings = Math.max(
    ...cinemaBookings.map((cinema) => cinema.bookings),
    1
  );
  const totalMovieBookings = Math.max(
    kpis.confirmedBookings || 0,
    1
  );

  return (
    <AdminLayout pageTitle="Dashboard">
      {/* Welcome Banner & Range Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="admin-page-title">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Welcome Back, {user?.fullName?.split(' ')[0] || 'Admin'}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Revenue, bookings and cinema operations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            aria-label="Dashboard date range"
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[#141418] text-zinc-200 border border-white/10 focus:outline-none focus:border-[#E50914]"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="365d">Last 365 Days</option>
          </select>

          <Link
            to="/admin/movies?create=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#E50914] hover:bg-[#c90812] text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Movie
          </Link>
          <Link to="/admin/cinemas" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium hover:bg-white/10"><Building2 size={15} /> Manage Cinemas</Link>
          <Link to="/admin/showtimes?create=1" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium hover:bg-white/10"><Plus size={15} /> Schedule Showtime</Link>
        </div>
      </div>

      {error && <AdminNotice error onRetry={() => setReload((count) => count + 1)}>{error}</AdminNotice>}
      {loading && <AdminLoading label="Loading dashboard…" />}
      {!loading && !error && data && (
        <div className="space-y-5">
          {/* Primary 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <AdminKpiCard
              label="Net Simulated Revenue"
              value={formatPkr(kpis.totalRevenue)}
              growth={kpis.revenueGrowth}
              subtext={`Gross ${formatPkr(kpis.grossPayments)} · Refunds ${formatPkr(kpis.simulatedRefunds)}`}
              icon={Banknote}
              tone="crimson"
              sparkPoints={(data?.trend || []).slice(-8).map((t) => t.revenue)}
            />
            <AdminKpiCard
              label="Confirmed Bookings"
              value={(kpis.confirmedBookings ?? 0).toLocaleString()}
              growth={kpis.bookingsGrowth}
              subtext="vs previous period"
              icon={Ticket}
              tone="crimson"
              sparkPoints={(data?.trend || []).slice(-8).map((t) => t.bookings)}
            />
            <AdminKpiCard
              label="Registered Customers"
              value={(kpis.registeredCustomers ?? 0).toLocaleString()}
              growth={kpis.usersGrowth}
              subtext="new customers vs previous period"
              icon={Users}
              tone="crimson"
              sparkPoints={(data?.trend || []).slice(-8).map((t) => t.users)}
            />
            <AdminKpiCard
              label="Active Movies"
              value={kpis.activeMovies ?? 0}
              subtext={`${kpis.nowShowingMovies ?? 0} Now Showing • ${kpis.comingSoonMovies ?? 0} Soon`}
              icon={Film}
              tone="crimson"
            />
          </div>

          {/* Middle Row: Trend Chart + Seat Occupancy Donut + Bookings by Cinema */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-6 rounded-2xl p-5 admin-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-white">{metric === 'revenue' ? 'Revenue Overview' : metric === 'bookings' ? 'Booking Activity' : 'Customer Growth'}</h2>
                  <p className="mt-1 text-xl font-bold">{metric === 'revenue' ? formatPkr(kpis.totalRevenue) : Number((data.trend || []).reduce((sum, day) => sum + Number(day[metric] || 0), 0)).toLocaleString('en-PK')}</p>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
                  {[
                    ['revenue', 'Revenue'],
                    ['bookings', 'Bookings'],
                    ['users', 'Users'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMetric(k)}
                      aria-pressed={metric === k}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                        metric === k
                          ? 'bg-[#E50914] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <TrendAreaChart
                key={`${range}-${metric}`}
                data={data?.trend || []}
                valueKey={metric}
                formatValue={(v) => (metric === 'revenue' ? formatPkr(v) : `${v} ${metric}`)}
              />
            </div>

            <div className="xl:col-span-3 admin-surface p-5">
              <h2 className="mb-3 text-base font-bold">Seat Occupancy</h2>
              <p className="mb-2 text-xs text-zinc-300">Based on screening dates in this period (PKT). Capacity adds the seats offered at each screening. Booking totals use booking dates and can include future screenings.</p>
              <DonutChart
                centerValue={formatOccupancy(kpis.occupancyRate, kpis.totalSeats)}
                centerLabel="Occupancy"
                segments={[
                  { label: 'Occupied', value: kpis.occupiedSeats, color: '#e50914' },
                  { label: 'Available', value: kpis.availableSeats, color: '#535056' },
                ]}
              />
              <p className="mt-3 border-t border-white/10 pt-2 text-xs text-zinc-300">Screening seat capacity <strong className="float-right">{Number(kpis.totalSeats || 0).toLocaleString('en-PK')}</strong></p>
            </div>

            <div className="xl:col-span-3 rounded-2xl p-5 admin-surface">
              <h2 className="text-base font-bold text-white mb-1">Bookings by Cinema</h2>
              <p className="text-xs text-zinc-400 mb-4">Confirmed bookings per location</p>
              <div className="space-y-3.5">
                {!cinemaBookings.length && <p className="text-sm text-zinc-400">No cinema bookings in this period.</p>}
                {cinemaBookings.map((c) => {
                  const pct = Math.round(((c.bookings || 0) / maxCinemaBookings) * 100);
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-300 truncate pr-2">{c.name}</span>
                        <span className="font-semibold text-white shrink-0">{c.bookings}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(pct, c.bookings > 0 ? 6 : 0)}%`,
                            background: 'linear-gradient(90deg, #E50914 0%, #FF4D58 100%)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Secondary Operational Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl px-4 py-3 bg-[#111115] border border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Building2 className="w-4 h-4 text-[#E50914]" />
                <span className="text-xs text-zinc-400">Cinema Locations</span>
              </div>
              <span className="text-sm font-bold text-white">
                {kpis.activeCinemas ?? 0} <span className="text-zinc-500 font-normal">/ {kpis.totalCinemas ?? 0} active</span>
              </span>
            </div>
            <div className="rounded-xl px-4 py-3 bg-[#111115] border border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Armchair className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-zinc-400">Cinema Halls</span>
              </div>
              <span className="text-sm font-bold text-white">
                {kpis.activeHalls ?? 0} <span className="text-zinc-500 font-normal">/ {kpis.totalHalls ?? 0} active</span>
              </span>
            </div>
            <div className="rounded-xl px-4 py-3 bg-[#111115] border border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BarChart3 className="w-4 h-4 text-amber-400" />
                <span className="text-xs text-zinc-400">Seat Occupancy</span>
              </div>
              <span className="text-sm font-bold text-white">
                {formatOccupancy(kpis.occupancyRate, kpis.totalSeats)}{' '}
                <span className="text-zinc-500 font-normal">
                  ({kpis.occupiedSeats ?? 0}/{kpis.totalSeats ?? 0})
                </span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Recent Bookings Table */}
            <div className="xl:col-span-8 rounded-2xl p-5 admin-surface">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-white">Recent Bookings</h2>
                  <p className="text-xs text-zinc-400">Latest confirmed bookings in this period</p>
                </div>
                <Link to="/admin/bookings" className="text-xs font-semibold text-red-200 hover:underline">View bookings</Link>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-[670px] w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-zinc-400">
                      <th className="py-2.5 pr-3 font-medium">Reference</th>
                      <th className="py-2.5 pr-3 font-medium">Movie</th>
                      <th className="py-2.5 pr-3 font-medium">Customer</th>
                      <th className="py-2.5 pr-3 font-medium">Cinema / Hall</th>
                      <th className="py-2.5 pr-3 font-medium">Showtime</th>
                      <th className="py-2.5 pr-3 font-medium">Seats</th>
                      <th className="py-2.5 pr-3 font-medium">Amount</th>
                      <th className="py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {(data?.recentBookings || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-zinc-500">
                          No bookings recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 pr-3 whitespace-nowrap font-mono font-semibold text-[#FF4D58]">
                            <Link className="underline-offset-4 hover:underline" to={`/admin/bookings?booking=${encodeURIComponent(b.bookingReference)}`}>{b.bookingReference}</Link>
                          </td>
                          <td className="py-3 pr-3 font-medium text-white">
                            <span className="flex items-center gap-2">
                              {b.posterPath && <img src={b.posterPath} alt="" loading="lazy" className="h-9 w-6 shrink-0 rounded object-cover" />}
                              <span className="min-w-16">{b.movieTitle}</span>
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-zinc-300">{b.customerName}</td>
                          <td className="py-3 pr-3 text-zinc-400">
                            {b.cinemaName} • {b.hallName}
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap text-zinc-300">{formatDatePkt(b.showtimeStart)} · {formatTimePkt(b.showtimeStart)}</td>
                          <td className="py-3 pr-3 text-zinc-300">
                            {(b.seats || []).join(', ') || '—'}
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap font-semibold text-white">
                            {formatPkr(b.totalAmount)}
                          </td>
                          <td className="py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                                b.bookingStatus === 'confirmed'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-red-500/15 text-red-400 border border-red-500/30'
                              }`}
                            >
                              {b.bookingStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-4">
              <div className="rounded-2xl p-5 admin-surface">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold text-white">Top Movies by Bookings</h2>
                  <Link to="/admin/reports" className="text-xs font-semibold text-red-200 hover:underline">View reports</Link>
                </div>
                <div className="space-y-3.5">
                  {!topMovies.length && <p className="text-sm text-zinc-400">No movie bookings in this period.</p>}
                  {topMovies.slice(0, 4).map((m, idx) => {
                    const share = Math.round(((m.bookings || 0) / totalMovieBookings) * 100);
                    return (
                      <div key={m.id} className="flex items-center gap-3">
                        <span className="w-5 text-xs font-bold text-zinc-500">{idx + 1}</span>
                        {m.posterPath ? (
                          <img
                            src={m.posterPath}
                            alt={m.title}
                            className="w-9 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-12 rounded-lg bg-white/5 shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{m.title}</p>
                          <p className="text-[11px] text-zinc-400">{m.bookings} bookings • {formatPkr(m.revenue)}</p>
                          <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#E50914]"
                              style={{ width: `${Math.max(share, m.bookings > 0 ? 8 : 0)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_2fr]">
            <div className="rounded-2xl p-5 admin-surface">
              <div>
                <h2 className="text-base font-bold text-white mb-1">Booking Status</h2>
                <p className="text-xs text-zinc-400 mb-4">Confirmed and cancelled in the selected period</p>
              </div>
              <DonutChart
                centerValue={
                  (data?.bookingStatusDistribution?.confirmed ?? 0) +
                  (data?.bookingStatusDistribution?.cancelled ?? 0)
                }
                centerLabel="Bookings"
                segments={[
                  {
                    label: 'Confirmed',
                    value: data?.bookingStatusDistribution?.confirmed ?? 0,
                    color: '#E50914',
                  },
                  {
                    label: 'Cancelled',
                    value: data?.bookingStatusDistribution?.cancelled ?? 0,
                    color: '#52525B',
                  },
                ]}
              />
              <p className="mt-3 text-xs text-zinc-400">Active seat holds now: {data?.activeReservations ?? 0}</p>
            </div>

              <div className="rounded-2xl p-5 admin-surface">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-white">Upcoming Showtimes</h2>
                  <Link to="/admin/showtimes" className="text-xs font-semibold text-red-200 hover:underline">View showtimes</Link>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {!data.upcomingShowtimes?.length && <p className="text-sm text-zinc-400">No upcoming showtimes.</p>}
                  {(data.upcomingShowtimes || []).slice(0, 4).map((s) => (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{s.movieTitle}</p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {s.cinemaName} • {s.hallName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-[#FF4D58]">{formatTimePkt(s.startTime)}</p>
                        <p className="text-[10px] text-zinc-500">{formatDatePkt(s.startTime)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
