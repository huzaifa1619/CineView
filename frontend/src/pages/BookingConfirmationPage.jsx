import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Armchair,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Home,
  Loader2,
  MapPin,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { useToasts } from '../components/Toasts';
import Navbar from '../components/Navbar';
import BookingCancellation from '../components/BookingCancellation';
import CustomerBackLink from '../components/CustomerBackLink';
import ScreeningFormatBadge from '../components/ScreeningFormatBadge';
import { returnState } from '../utils/customerNavigation';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import { EasypaisaLogo, JazzCashLogo } from '../components/PaymentLogos';
import cinemaBg from '../assets/cinema-bg.jpg';
import { fetchBookingByReference } from '../services/paymentService';
import { downloadTicketPdf } from '../services/ticketService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function formatHallLabel(showtime) {
  const name = showtime?.hallName || '';
  const type = showtime?.hallType || '';
  if (type && name && !name.toLowerCase().includes(type.toLowerCase())) {
    return `${name} (${type})`;
  }
  return name;
}

function formatMethodLabel(method) {
  if (method === 'card') return 'Debit / Credit Card';
  if (method === 'jazzcash') return 'JazzCash';
  if (method === 'easypaisa') return 'Easypaisa';
  return method || 'Simulated Payment';
}

export default function BookingConfirmationPage() {
  const location = useLocation();
  const { notify } = useToasts();
  const { bookingReference } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const loadBooking = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchBookingByReference(bookingReference);
      setBooking(res.booking);
    } catch (err) {
      setError(err.message || 'Unable to load booking confirmation.');
    } finally {
      setLoading(false);
    }
  }, [bookingReference]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  const categoryBreakdown = useMemo(() => {
    const map = {};
    for (const s of booking?.seats || []) {
      const name = s.categoryName || 'Standard';
      if (!map[name]) {
        map[name] = { count: 0, priceEach: s.price, subtotal: 0 };
      }
      map[name].count += 1;
      map[name].subtotal += Number(s.price);
    }
    return Object.entries(map);
  }, [booking?.seats]);

  const handleCopyReference = async () => {
    if (!booking?.bookingReference) return;
    try {
      await navigator.clipboard.writeText(booking.bookingReference);
    } catch {
      const el = document.createElement('textarea');
      el.value = booking.bookingReference;
      document.body.appendChild(el);
      el.select();
      try {
        if (!document.execCommand('copy')) throw new Error();
      } catch {
        notify('Could not copy the booking reference.', { tone: 'error', duration: 6000 });
        return;
      } finally {
        el.remove();
      }
    }
    notify('Booking reference copied!');
  };

  const cancelled = booking?.status === 'cancelled';

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] relative">
      <Navbar />

      {/* Cinematic Auditorium Background */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src={cinemaBg}
          alt=""
          className="w-full h-full object-cover opacity-25 blur-[2px]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(229, 9, 20, 0.16) 0%, rgba(8, 8, 8, 0.9) 62%, #080808 100%)',
          }}
        />
      </div>

      <main className="relative z-10 flex-1 pt-28 sm:pt-32 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <CustomerBackLink fallback="/my-bookings" accept={(path) => path === '/my-bookings'} className="mb-4">
            Back to My Bookings
          </CustomerBackLink>
          {loading ? (
            <div className="h-96 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
          ) : error || !booking ? (
            <div
              className="max-w-xl mx-auto rounded-2xl p-8 border text-center space-y-4 my-10"
              style={{
                background: 'rgba(18, 18, 22, 0.9)',
                borderColor: 'rgba(229, 9, 20, 0.35)',
                backdropFilter: 'blur(16px)',
              }}
            >
              <h1 className="text-xl font-bold text-white">Booking Not Found</h1>
              <p className="text-sm text-neutral-400">
                {error || 'The requested booking confirmation could not be retrieved.'}
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Link
                  to="/movies"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold border border-white/15 text-neutral-200 hover:bg-white/5"
                >
                  Browse Movies
                </Link>
                <Link
                  to="/"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold cv-btn-primary"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Success Hero */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-center sm:text-left">
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{
                    background: cancelled ? 'rgba(229, 9, 20, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                    border: cancelled ? '2px solid #E50914' : '2px solid #22C55E',
                    boxShadow: cancelled ? undefined : '0 0 28px rgba(34, 197, 94, 0.45)',
                  }}
                >
                  {cancelled ? <Ticket size={34} className="text-red-300" /> : <CheckCircle2 size={34} className="text-emerald-400" />}
                </div>
                <div>
                  <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                    {cancelled ? 'Booking Cancelled' : 'Booking Confirmed!'}
                  </h1>
                  <p className="text-sm text-neutral-300 mt-1">
                    {cancelled ? 'These tickets are no longer valid for admission.' : 'Your movie tickets have been successfully booked.'}
                  </p>
                </div>
              </div>

              {/* Glowing Red-Bordered Confirmation Card */}
              <section
                className="rounded-2xl border overflow-hidden"
                style={{
                  background: 'rgba(16, 16, 20, 0.9)',
                  borderColor: 'rgba(229, 9, 20, 0.45)',
                  boxShadow:
                    '0 0 40px rgba(229, 9, 20, 0.16), 0 24px 60px rgba(0, 0, 0, 0.65)',
                  backdropFilter: 'blur(20px)',
                }}
                aria-label="Booking Confirmation Summary"
              >
                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left: Movie, Showtime, Seats & Total */}
                  <div className="md:col-span-7 p-6 sm:p-8 border-b md:border-b-0 md:border-r border-white/10 space-y-6">
                    <div className="flex gap-4 sm:gap-5">
                      <div className="w-24 sm:w-28 h-36 sm:h-40 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 border border-[#E50914]/35">
                        <MovieImage
                          src={booking.movie?.posterPath}
                          alt={booking.movie?.title || 'Movie poster'}
                          eager
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 space-y-2.5">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                          {booking.movie?.title}
                        </h2>

                        {booking.movie?.genres?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {booking.movie.genres.map((g) => (
                              <span
                                key={g}
                                className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-white/5 border border-white/10 text-neutral-300"
                              >
                                {g}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1.5 pt-1 text-xs sm:text-sm text-neutral-300">
                          <p className="flex items-center gap-2">
                            <MapPin size={14} className="text-[#E50914] flex-shrink-0" />
                            <span>
                              {booking.showtime?.cinemaName} &bull; {formatHallLabel(booking.showtime)}{' '}
                              <ScreeningFormatBadge format={booking.showtime?.screeningFormat} />
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <Calendar size={14} className="text-[#E50914] flex-shrink-0" />
                            <span>{formatShowtimeDate(booking.showtime?.startTime)}</span>
                          </p>
                          <p className="flex items-center gap-2">
                            <Clock size={14} className="text-[#E50914] flex-shrink-0" />
                            <span>{formatShowtimeTime(booking.showtime?.startTime)}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Confirmed Seats */}
                    <div className="pt-4 border-t border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-neutral-300">
                          <Armchair size={15} className="text-[#E50914]" />
                          Confirmed Seats
                        </span>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {booking.seats?.map((s) => (
                            <span
                              key={s.id}
                              className="px-2.5 py-1 rounded-md text-xs font-bold text-white bg-[#E50914]/20 border border-[#E50914]/50"
                            >
                              {s.rowLabel}{s.seatNumber}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Category-wise price breakdown */}
                      <div className="space-y-1.5 pt-1">
                        {categoryBreakdown.map(([catName, info]) => (
                          <div key={catName} className="flex items-center justify-between text-xs sm:text-sm">
                            <span className="text-neutral-400">
                              {catName} &times; {info.count} ({formatPkr(info.priceEach)})
                            </span>
                            <span className="font-semibold text-neutral-100">
                              {formatPkr(info.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-base font-bold text-white">Total Paid</span>
                        <span className="text-2xl font-black text-[#E50914]">
                          {formatPkr(booking.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Booking Reference & Payment Details (Module 5 Scope) */}
                  <div className="md:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white/[0.015]">
                    <div className="space-y-4">
                      <div className="text-center">
                        <p className="text-xs font-medium text-neutral-400 uppercase tracking-wider mb-2.5">
                          Booking Reference
                        </p>
                        <div
                          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border"
                          style={{
                            background: 'rgba(229, 9, 20, 0.08)',
                            borderColor: 'rgba(229, 9, 20, 0.5)',
                            boxShadow: '0 0 20px rgba(229, 9, 20, 0.15)',
                          }}
                        >
                          <Ticket size={18} className="text-[#E50914] flex-shrink-0" />
                          <span
                            data-testid="booking-reference"
                            className="text-lg sm:text-xl font-black tracking-widest text-white select-all"
                          >
                            {booking.bookingReference}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyReference}
                            aria-label="Copy booking reference"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-200 transition-colors"
                          >
                            <Copy size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Payment Status Card */}
                      <div className="rounded-xl p-4 border border-white/10 bg-black/30 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-neutral-400">Payment Status</span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                            <ShieldCheck size={13} />
                            Payment Successful
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-neutral-400">Booking Status</span>
                          <span className="font-bold text-white capitalize">
                            {booking.status}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-neutral-400">Payment Method</span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                            {booking.payment?.method === 'jazzcash' ? (
                              <JazzCashLogo className="w-4 h-4 flex-shrink-0" />
                            ) : booking.payment?.method === 'easypaisa' ? (
                              <EasypaisaLogo className="w-4 h-4 flex-shrink-0" />
                            ) : (
                              <CreditCard size={13} className="text-[#E50914]" />
                            )}
                            {formatMethodLabel(booking.payment?.method)}
                          </span>
                        </div>

                        {booking.payment?.transactionRef && (
                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                            <span className="text-neutral-400">Transaction Ref</span>
                            <span className="font-mono text-[11px] text-neutral-200 truncate">
                              {booking.payment.transactionRef}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-center text-neutral-400 leading-relaxed">
                      Please save your booking reference for future reference.
                    </p>
                  </div>
                </div>
              </section>

              {/* Action & Navigation Buttons */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {!cancelled && <>
                  <Link
                    to={`/tickets/${booking.bookingReference}`}
                    state={returnState(location)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl text-sm font-bold cv-btn-primary"
                  >
                    <Ticket size={16} />
                    View Ticket
                  </Link>

                  <button
                    type="button"
                    disabled={downloading}
                    onClick={async () => {
                      if (downloading) return;
                      setDownloading(true);
                      try {
                        await downloadTicketPdf(booking.bookingReference);
                        notify('Ticket PDF downloaded.');
                      } catch (error) {
                        notify(`Ticket download failed. ${error.message}`, { tone: 'error', duration: 6500 });
                      } finally {
                        setDownloading(false);
                      }
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-[#E50914]/45 bg-black/50 text-white hover:bg-white/10 transition-colors disabled:opacity-60"
                  >
                    {downloading ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Downloading...
                      </>
                    ) : (
                      <>
                        <Download size={15} />
                        Download Ticket
                      </>
                    )}
                  </button>
                  </>}

                  <Link
                    to="/my-bookings"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-white/15 bg-black/40 text-neutral-200 hover:bg-white/10 transition-colors"
                  >
                    <Calendar size={15} />
                    My Bookings
                  </Link>
                </div>

                <div className="text-center">
                  <BookingCancellation booking={booking} onCancelled={(result) => {
                    setBooking((current) => ({ ...current, status: result.status, cancellation: result.cancellation }));
                  }} />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                  <Link
                    to="/movies"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
                  >
                    <ArrowLeft size={14} />
                    Book Another Movie
                  </Link>
                  <span className="text-neutral-600" aria-hidden="true">&bull;</span>
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
                  >
                    <Home size={14} />
                    Back to Home
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
