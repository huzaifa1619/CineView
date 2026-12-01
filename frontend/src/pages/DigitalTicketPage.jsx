import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Armchair,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Film,
  Loader2,
  MapPin,
  Share2,
  Ticket,
  User,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import BrandLogo from '../components/BrandLogo';
import cinemaBg from '../assets/cinema-bg.jpg';
import { downloadTicketPdf, fetchDigitalTicket } from '../services/ticketService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function formatHallDisplay(showtime) {
  const name = showtime?.hallName || '';
  const type = showtime?.hallType || '';
  if (type && name && !name.toLowerCase().includes(type.toLowerCase())) {
    return `${name} (${type})`;
  }
  return name;
}

export default function DigitalTicketPage() {
  const { bookingReference } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [shareNote, setShareNote] = useState('');

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchDigitalTicket(bookingReference);
      setTicket(res.ticket);
    } catch (err) {
      setError(err.message || 'Unable to load digital ticket.');
    } finally {
      setLoading(false);
    }
  }, [bookingReference]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  const handleDownloadPdf = async () => {
    if (!ticket || downloading) return;
    setDownloading(true);
    try {
      await downloadTicketPdf(ticket.bookingReference);
    } catch (err) {
      setShareNote(err.message || 'Could not download PDF.');
      setTimeout(() => setShareNote(''), 3000);
    } finally {
      setDownloading(false);
    }
  };

  const handleShareTicket = async () => {
    if (!ticket) return;
    const seatList = ticket.seats.map((s) => `${s.rowLabel}${s.seatNumber}`).join(', ');
    const shareText = [
      `CineView Ticket — ${ticket.movie?.title}`,
      `${ticket.showtime?.cinemaName} • ${formatHallDisplay(ticket.showtime)}`,
      `${formatShowtimeDate(ticket.showtime?.startTime)} at ${formatShowtimeTime(ticket.showtime?.startTime)}`,
      `Seats: ${seatList}`,
      `Booking Reference: ${ticket.bookingReference}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `CineView Ticket: ${ticket.movie?.title}`,
          text: shareText,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setShareNote('Ticket summary copied to clipboard!');
      setTimeout(() => setShareNote(''), 2500);
    } catch {
      setShareNote('Sharing is unavailable on this browser.');
      setTimeout(() => setShareNote(''), 2500);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] relative">
      <Navbar />

      {/* Cinema Auditorium Background */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img src={cinemaBg} alt="" className="w-full h-full object-cover opacity-25 blur-[2px]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(229, 9, 20, 0.16) 0%, rgba(8, 8, 8, 0.92) 65%, #080808 100%)',
          }}
        />
      </div>

      <main className="relative z-10 flex-1 pt-28 pb-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="flex items-start gap-3.5 mb-7">
            <Link
              to="/my-bookings"
              aria-label="Back to My Bookings"
              className="mt-0.5 w-9 h-9 rounded-full flex items-center justify-center border border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10 hover:text-white transition-colors flex-shrink-0"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                My Ticket
              </h1>
              <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
                Your digital cinema ticket. Show this QR code at the cinema.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-80 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
          ) : error || !ticket ? (
            <div
              className="max-w-xl mx-auto rounded-2xl p-8 border text-center space-y-4 my-10"
              style={{
                background: 'rgba(18, 18, 22, 0.9)',
                borderColor: 'rgba(229, 9, 20, 0.35)',
                backdropFilter: 'blur(16px)',
              }}
            >
              <h2 className="text-xl font-bold text-white">Ticket Unavailable</h2>
              <p className="text-sm text-neutral-400">
                {error || 'The requested ticket could not be loaded.'}
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Link
                  to="/my-bookings"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold cv-btn-primary"
                >
                  My Bookings
                </Link>
                <Link
                  to="/"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold border border-white/15 text-neutral-200 hover:bg-white/5"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Physical-Style Digital Cinema Ticket */}
              <article
                className="relative rounded-2xl border overflow-hidden"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(16,16,20,0.96) 0%, rgba(28,10,14,0.94) 100%)',
                  borderColor: 'rgba(229, 9, 20, 0.5)',
                  boxShadow:
                    '0 0 42px rgba(229, 9, 20, 0.18), 0 24px 60px rgba(0,0,0,0.7)',
                }}
                aria-label="Digital Cinema Ticket"
              >
                {/* Decorative edge cutouts */}
                <span
                  aria-hidden="true"
                  className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#080808] border border-[#E50914]/40 z-20"
                />
                <span
                  aria-hidden="true"
                  className="hidden md:block absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-5 h-5 rounded-full bg-[#080808] border border-[#E50914]/40 z-20"
                />

                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left + Center: Poster & Ticket Details */}
                  <div className="md:col-span-8 p-6 sm:p-7 flex flex-col sm:flex-row gap-6 relative">
                    {/* Perforation notches on desktop */}
                    <span
                      aria-hidden="true"
                      className="hidden md:block absolute right-0 top-0 -translate-y-1/2 translate-x-1/2 w-6 h-6 rounded-full bg-[#080808] border border-[#E50914]/45 z-20"
                    />
                    <span
                      aria-hidden="true"
                      className="hidden md:block absolute right-0 bottom-0 translate-y-1/2 translate-x-1/2 w-6 h-6 rounded-full bg-[#080808] border border-[#E50914]/45 z-20"
                    />

                    {/* Movie Poster */}
                    <div className="w-36 sm:w-44 h-52 sm:h-64 mx-auto sm:mx-0 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 border border-white/15 shadow-lg">
                      <MovieImage
                        src={ticket.movie?.posterPath}
                        alt={ticket.movie?.title || 'Movie poster'}
                        eager
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Ticket Information */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between space-y-4">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                          <BrandLogo size="sm" />
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 border border-emerald-500/45 text-emerald-300">
                            <CheckCircle2 size={13} />
                            {ticket.isPast ? 'Screening Ended' : 'Confirmed Ticket'}
                          </span>
                        </div>

                        <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                          {ticket.movie?.title}
                        </h2>

                        {ticket.movie?.genres?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {ticket.movie.genres.map((g) => (
                              <span
                                key={g}
                                className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-white/5 border border-white/10 text-neutral-300"
                              >
                                {g}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-neutral-300 pt-2 border-t border-white/10">
                        <p className="flex items-center gap-2">
                          <MapPin size={13} className="text-[#E50914] flex-shrink-0" />
                          <span className="truncate">{ticket.showtime?.cinemaName}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Film size={13} className="text-[#E50914] flex-shrink-0" />
                          <span>
                            {formatHallDisplay(ticket.showtime)} &bull;{' '}
                            <strong className="text-white">{ticket.showtime?.screeningFormat}</strong>
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Calendar size={13} className="text-[#E50914] flex-shrink-0" />
                          <span>{formatShowtimeDate(ticket.showtime?.startTime)}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Clock size={13} className="text-[#E50914] flex-shrink-0" />
                          <span>{formatShowtimeTime(ticket.showtime?.startTime)}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
                        <div className="flex items-center gap-2">
                          <Armchair size={14} className="text-[#E50914]" />
                          <span className="text-neutral-400">Seats:</span>
                          <div className="flex flex-wrap gap-1">
                            {ticket.seats.map((s) => (
                              <span
                                key={s.id}
                                className="px-2 py-0.5 rounded font-bold text-white bg-[#E50914]/25 border border-[#E50914]/50"
                              >
                                {s.rowLabel}{s.seatNumber}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="text-neutral-300">
                          <span className="text-neutral-400">Category: </span>
                          <strong className="text-white">{ticket.categories.join(', ')}</strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
                        <div>
                          <span className="flex items-center gap-1 text-[11px] text-neutral-400">
                            <User size={11} className="text-[#E50914]" /> Customer
                          </span>
                          <p className="font-bold text-white truncate mt-0.5">{ticket.customerName}</p>
                        </div>
                        <div>
                          <span className="flex items-center gap-1 text-[11px] text-neutral-400">
                            <Ticket size={11} className="text-[#E50914]" /> Reference
                          </span>
                          <p
                            data-testid="ticket-booking-reference"
                            className="font-bold text-white tracking-wide mt-0.5"
                          >
                            {ticket.bookingReference}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400">
                            <CreditCard size={11} className="text-[#E50914]" /> Total Paid
                          </span>
                          <p className="font-black text-[#FF4D58] text-sm mt-0.5">
                            {formatPkr(ticket.totalAmount)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Stub: Perforated QR Section */}
                  <div className="md:col-span-4 p-6 sm:p-7 border-t md:border-t-0 md:border-l border-dashed border-[#E50914]/45 flex flex-col items-center justify-center gap-3 bg-black/25">
                    <div className="p-3 rounded-2xl bg-white shadow-xl">
                      <img
                        src={ticket.qrDataUrl}
                        alt={`QR verification code for ${ticket.bookingReference}`}
                        data-testid="ticket-qr-image"
                        className="w-40 h-40 sm:w-44 sm:h-44 object-contain"
                      />
                    </div>
                    <p className="text-xs font-medium text-neutral-300">Scan at Cinema</p>
                  </div>
                </div>
              </article>

              {/* Action Buttons */}
              <div className="flex flex-col items-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloading}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold cv-btn-primary disabled:opacity-60"
                  >
                    {downloading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Generating PDF...
                      </>
                    ) : (
                      <>
                        <Download size={16} />
                        Download Ticket (PDF)
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleShareTicket}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-[#E50914]/45 bg-black/50 text-white hover:bg-white/10 transition-colors"
                  >
                    <Share2 size={15} />
                    Share Ticket
                  </button>

                  <Link
                    to="/my-bookings"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-[#E50914]/45 bg-black/50 text-white hover:bg-white/10 transition-colors"
                  >
                    <Calendar size={15} />
                    My Bookings
                  </Link>
                </div>

                {shareNote && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <Check size={14} />
                    {shareNote}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
