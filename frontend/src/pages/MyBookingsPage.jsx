import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  History,
  Layers,
  LogOut,
  MapPin,
  RotateCcw,
  Ticket,
  User,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import BookingCancellation from '../components/BookingCancellation';
import ScreeningFormatBadge from '../components/ScreeningFormatBadge';
import { returnState } from '../utils/customerNavigation';
import cinemaBg from '../assets/cinema-bg.jpg';
import { useAuth } from '../hooks/useAuth';
import { fetchMyBookings } from '../services/ticketService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function formatHallDisplay(showtime) {
  const name = showtime?.hallName || '';
  const type = showtime?.hallType || '';
  if (type && name && !name.toLowerCase().includes(type.toLowerCase())) {
    return `${name} (${type})`;
  }
  return name;
}

export default function MyBookingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({ upcoming: 0, past: 0, all: 0 });
  const requestedTab = params.get('view');
  const activeTab = requestedTab === 'past' || requestedTab === 'all' ? requestedTab : 'upcoming';
  const setActiveTab = (tab) => setParams(tab === 'upcoming' ? {} : { view: tab }, { replace: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMyBookings();
      setBookings(res.bookings || []);
      setCounts(res.counts || { upcoming: 0, past: 0, all: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const filteredBookings = useMemo(() => {
    if (activeTab === 'upcoming') {
      return bookings
        .filter((b) => !b.isPast && b.status === 'confirmed')
        .sort((a, b) => new Date(a.showtime.startTime) - new Date(b.showtime.startTime));
    }
    if (activeTab === 'past') {
      return bookings
        .filter((b) => b.isPast)
        .sort((a, b) => new Date(b.showtime.startTime) - new Date(a.showtime.startTime));
    }
    return [...bookings].sort(
      (a, b) => new Date(b.showtime.startTime) - new Date(a.showtime.startTime)
    );
  }, [bookings, activeTab]);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] relative">
      <Navbar />

      {/* Subtle Cinema Background */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img src={cinemaBg} alt="" className="w-full h-full object-cover opacity-20 blur-[2px]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 25% 15%, rgba(229, 9, 20, 0.14) 0%, rgba(8, 8, 8, 0.94) 65%, #080808 100%)',
          }}
        />
      </div>

      <main className="relative z-10 flex-1 pt-28 pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Account Sidebar (only functional items) */}
            <aside
              className="lg:col-span-3 lg:sticky lg:top-28 rounded-2xl p-5 border"
              style={{
                background: 'rgba(18, 18, 22, 0.9)',
                borderColor: 'rgba(255, 255, 255, 0.1)',
                backdropFilter: 'blur(16px)',
              }}
              aria-label="Account Navigation"
            >
              <div className="flex flex-col items-center text-center pb-5 border-b border-white/10">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center mb-3 border"
                  style={{
                    background: 'rgba(229, 9, 20, 0.12)',
                    borderColor: 'rgba(229, 9, 20, 0.45)',
                  }}
                >
                  <User size={24} className="text-[#E50914]" />
                </div>
                <h2 className="text-base font-bold text-white truncate max-w-full">
                  {user?.fullName}
                </h2>
                <p className="text-xs text-neutral-400 truncate max-w-full mt-0.5">
                  {user?.email}
                </p>
              </div>

              <nav className="pt-4 space-y-1.5">
                <Link
                  to="/my-bookings"
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-white"
                  style={{
                    background: 'linear-gradient(135deg, #E50914 0%, #9E060E 100%)',
                    boxShadow: '0 4px 16px rgba(229, 9, 20, 0.3)',
                  }}
                >
                  <Ticket size={16} />
                  My Bookings
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-neutral-300 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <LogOut size={16} className="text-neutral-400" />
                  Logout
                </button>
              </nav>
            </aside>

            {/* Main Bookings Area */}
            <section className="lg:col-span-9 space-y-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <Ticket size={24} className="text-[#E50914]" />
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    My Bookings
                  </h1>
                </div>
                <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                  View and manage your movie bookings, access your digital tickets and download them anytime.
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="grid grid-cols-3 gap-2.5" role="tablist" aria-label="Booking Filters">
                {[
                  { id: 'upcoming', label: 'Upcoming', count: counts.upcoming, icon: Calendar },
                  { id: 'past', label: 'Past', count: counts.past, icon: History },
                  { id: 'all', label: 'All Bookings', count: counts.all, icon: Layers },
                ].map((tab) => {
                  const active = activeTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition-all"
                      style={{
                        background: active
                          ? 'linear-gradient(135deg, #E50914 0%, #9E060E 100%)'
                          : 'rgba(255, 255, 255, 0.04)',
                        borderColor: active ? '#FF4D58' : 'rgba(255, 255, 255, 0.1)',
                        color: active ? '#FFFFFF' : '#D4D4D8',
                        boxShadow: active ? '0 6px 20px rgba(229, 9, 20, 0.3)' : 'none',
                      }}
                    >
                      <Icon size={15} className="flex-shrink-0" />
                      <span>
                        {tab.label} ({tab.count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Content */}
              {loading ? (
                <div className="space-y-4 animate-pulse">
                  {[1, 2].map((n) => (
                    <div key={n} className="h-36 rounded-2xl bg-white/5 border border-white/10" />
                  ))}
                </div>
              ) : error ? (
                <div
                  className="rounded-2xl p-8 border text-center space-y-4"
                  style={{
                    background: 'rgba(18, 18, 22, 0.9)',
                    borderColor: 'rgba(229, 9, 20, 0.35)',
                  }}
                >
                  <p className="text-sm font-semibold text-white">{error}</p>
                  <button
                    type="button"
                    onClick={loadBookings}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold cv-btn-primary"
                  >
                    <RotateCcw size={14} />
                    Retry
                  </button>
                </div>
              ) : filteredBookings.length === 0 ? (
                <div
                  className="rounded-2xl p-10 border text-center space-y-3"
                  style={{
                    background: 'rgba(18, 18, 22, 0.88)',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                  }}
                >
                  <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center bg-white/5 border border-white/10">
                    <Film size={24} className="text-[#E50914]" />
                  </div>
                  <h2 className="text-lg font-bold text-white">
                    {activeTab === 'upcoming'
                      ? 'No upcoming bookings'
                      : activeTab === 'past'
                      ? 'No past bookings'
                      : 'No bookings yet'}
                  </h2>
                  <p className="text-xs sm:text-sm text-neutral-400">
                    Your next cinema experience is waiting.
                  </p>
                  <div className="pt-2">
                    <Link
                      to="/movies"
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold cv-btn-primary"
                    >
                      Browse Movies
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredBookings.map((booking) => (
                    <article
                      key={booking.id}
                      className="rounded-2xl p-4 sm:p-5 border transition-colors hover:border-[#E50914]/45"
                      style={{
                        background: 'rgba(18, 18, 22, 0.9)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        backdropFilter: 'blur(16px)',
                      }}
                    >
                      <div className="flex flex-col md:flex-row md:items-center gap-5">
                        {/* Left: Poster + Movie & Showtime */}
                        <div className="flex gap-4 flex-1 min-w-0">
                          <div className="w-20 sm:w-24 h-28 sm:h-32 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 border border-white/10">
                            <MovieImage
                              src={booking.movie?.posterPath}
                              alt={booking.movie?.title || 'Movie poster'}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="min-w-0 space-y-2">
                            <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                              {booking.movie?.title}
                            </h2>

                            {booking.movie?.genres?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {booking.movie.genres.map((g) => (
                                  <span
                                    key={g}
                                    className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-300"
                                  >
                                    {g}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="space-y-1 text-xs text-neutral-300">
                              <p className="flex items-center gap-1.5">
                                <MapPin size={12} className="text-[#E50914] flex-shrink-0" />
                                <span className="truncate">
                                  {booking.showtime?.cinemaName} &bull; {formatHallDisplay(booking.showtime)}
                                </span>
                                <ScreeningFormatBadge format={booking.showtime?.screeningFormat} />
                              </p>
                              <p className="flex items-center gap-1.5">
                                <Calendar size={12} className="text-[#E50914] flex-shrink-0" />
                                <span>{formatShowtimeDate(booking.showtime?.startTime)}</span>
                              </p>
                              <p className="flex items-center gap-1.5">
                                <Clock size={12} className="text-[#E50914] flex-shrink-0" />
                                <span>{formatShowtimeTime(booking.showtime?.startTime)}</span>
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Center: Seats, Categories, Total */}
                        <div className="flex flex-col gap-2 md:w-56 border-t md:border-t-0 md:border-l border-white/10 pt-3 md:pt-0 md:pl-5 text-xs">
                          <div className="flex items-center justify-between md:justify-start gap-2">
                            <span className="inline-flex items-center gap-1.5 text-neutral-400">
                              <Armchair size={13} className="text-[#E50914]" />
                              Seats
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {booking.seats.map((s) => (
                                <span
                                  key={s.id}
                                  className="px-2 py-0.5 rounded text-[11px] font-bold bg-white/10 text-white"
                                >
                                  {s.rowLabel}{s.seatNumber}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-between md:justify-start gap-2">
                            <span className="text-neutral-400">Category</span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-white/5 border border-white/10 text-neutral-200">
                              {booking.categories.join(', ')}
                            </span>
                          </div>

                          <div className="flex items-center justify-between md:justify-start gap-2 pt-0.5">
                            <span className="text-neutral-400">Total Amount</span>
                            <span className="text-sm font-extrabold text-white">
                              {formatPkr(booking.totalAmount)}
                            </span>
                          </div>
                        </div>

                        {/* Right: Status & View Ticket */}
                        <div className="flex flex-wrap md:flex-col items-start md:items-end justify-between gap-3 md:w-36 flex-shrink-0">
                           {booking.status === 'cancelled' ? (
                            <span className="rounded-full border border-red-500/30 bg-red-950/50 px-3 py-1 text-[11px] font-bold text-red-200">Cancelled</span>
                          ) : booking.isPast ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-white/5 border border-white/15 text-neutral-300">
                              <History size={12} />
                              Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 border border-emerald-500/40 text-emerald-300">
                              <CheckCircle2 size={12} />
                              Confirmed
                            </span>
                          )}

                          {booking.status === 'confirmed' && <Link
                            to={`/tickets/${booking.bookingReference}`}
                            state={returnState(location)}
                            className="w-full sm:w-auto md:w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cv-btn-primary"
                          >
                            View Ticket
                            <ArrowRight size={14} />
                          </Link>}
                          <Link to={`/booking-confirmation/${booking.bookingReference}`} state={returnState(location)}
                            className="text-xs text-neutral-300 underline-offset-4 hover:underline">Booking Details</Link>
                          <BookingCancellation booking={booking} onCancelled={(result) => {
                            setBookings((items) => items.map((item) => item.id === booking.id
                              ? { ...item, status: result.status, cancellation: result.cancellation } : item));
                            setCounts((previous) => ({ ...previous, upcoming: Math.max(0, previous.upcoming - 1) }));
                            setActiveTab('all');
                          }} />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
