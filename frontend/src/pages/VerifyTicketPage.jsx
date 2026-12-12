import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Armchair,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import cinemaBg from '../assets/cinema-bg.jpg';
import { verifyTicketToken } from '../services/ticketService';
import ScreeningFormatBadge from '../components/ScreeningFormatBadge';
import CustomerBackLink from '../components/CustomerBackLink';
import { formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function formatHallDisplay(v) {
  const name = v?.hallName || '';
  const type = v?.hallType || '';
  if (type && name && !name.toLowerCase().includes(type.toLowerCase())) {
    return `${name} (${type})`;
  }
  return name;
}

const STATUS_META = {
  valid: {
    title: 'Valid Ticket',
    badge: 'Ticket Verified',
    icon: ShieldCheck,
    color: '#22C55E',
    bg: 'rgba(34, 197, 94, 0.14)',
    border: 'rgba(34, 197, 94, 0.5)',
  },
  expired: {
    title: 'Expired Ticket',
    badge: 'Screening Ended',
    icon: Clock,
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.5)',
  },
  unavailable: {
    title: 'Unavailable Ticket',
    badge: 'Not Valid',
    icon: AlertTriangle,
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.5)',
  },
  cancelled: {
    title: 'Cancelled Ticket',
    badge: 'Not Valid for Admission',
    icon: XCircle,
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.5)',
  },
  invalid: {
    title: 'Invalid Ticket',
    badge: 'Unrecognized QR',
    icon: XCircle,
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.5)',
  },
};

export default function VerifyTicketPage() {
  const { token } = useParams();
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const runVerification = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await verifyTicketToken(token);
      setVerification(res.verification);
    } catch (err) {
      setVerification(null);
      setErrorMsg(err.message || 'This ticket verification token is invalid.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    runVerification();
  }, [runVerification]);

  const statusKey = verification?.status || 'invalid';
  const meta = STATUS_META[statusKey] || STATUS_META.invalid;
  const StatusIcon = meta.icon;

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] relative">
      <Navbar />

      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img src={cinemaBg} alt="" className="w-full h-full object-cover opacity-20 blur-[2px]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(229, 9, 20, 0.14) 0%, rgba(8, 8, 8, 0.94) 65%, #080808 100%)',
          }}
        />
      </div>

      <main className="relative z-10 flex-1 pt-24 pb-16 flex items-center">
        <div className="w-full max-w-lg mx-auto px-4 sm:px-6">
          <CustomerBackLink fallback="/" accept={(path) => path === '/' || path === '/movies' || path.startsWith('/tickets/')}
            className="mb-4">Back to CineView</CustomerBackLink>
          {loading ? (
            <div className="h-80 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
          ) : (
            <section
              className="rounded-2xl p-6 sm:p-8 border space-y-6"
              style={{
                background: 'rgba(18, 18, 22, 0.94)',
                borderColor: meta.border,
                boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
                backdropFilter: 'blur(18px)',
              }}
              aria-label="Ticket Verification Result"
            >
              {/* Status Hero */}
              <div className="flex flex-col items-center text-center space-y-3">
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: meta.bg, border: `2px solid ${meta.border}` }}
                >
                  <StatusIcon size={32} style={{ color: meta.color }} />
                </div>
                <div>
                  <span
                    className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold mb-2"
                    style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}
                  >
                    {meta.badge}
                  </span>
                  <h1 className="text-2xl font-extrabold text-white">{meta.title}</h1>
                  <p className="text-xs sm:text-sm text-neutral-300 mt-1">
                    {verification?.message || errorMsg}
                  </p>
                </div>
              </div>

              {/* Minimum Verification Details (no PII or payment info) */}
              {verification ? (
                <div className="rounded-xl p-4 border border-white/10 bg-black/35 space-y-3 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <span className="inline-flex items-center gap-1.5 text-neutral-400">
                      <Ticket size={14} className="text-[#E50914]" />
                      Booking Reference
                    </span>
                    <span className="font-black tracking-wider text-white">
                      {verification.bookingReference}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-neutral-400">
                      <Film size={14} className="text-[#E50914]" />
                      Movie
                    </span>
                    <span className="font-bold text-white text-right">{verification.movieTitle}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-neutral-400">
                      <MapPin size={14} className="text-[#E50914]" />
                      Cinema &amp; Hall
                    </span>
                    <span className="text-neutral-200 text-right">
                      {verification.cinemaName} &bull; {formatHallDisplay(verification)}{' '}
                      <ScreeningFormatBadge format={verification.screeningFormat} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-neutral-400">
                      <Calendar size={14} className="text-[#E50914]" />
                      Date &amp; Time
                    </span>
                    <span className="text-neutral-200 text-right">
                      {formatShowtimeDate(verification.startTime)} &bull;{' '}
                      {formatShowtimeTime(verification.startTime)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="inline-flex items-center gap-1.5 text-neutral-400">
                      <Armchair size={14} className="text-[#E50914]" />
                          {statusKey === 'cancelled' ? 'Previously booked seats' : 'Confirmed Seats'}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {verification.seats?.map((s, i) => (
                        <span
                          key={`${s.rowLabel}${s.seatNumber}-${i}`}
                          className="px-2 py-0.5 rounded text-xs font-bold text-white bg-[#E50914]/25 border border-[#E50914]/50"
                        >
                          {s.rowLabel}{s.seatNumber}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl p-4 border border-white/10 bg-black/35 flex items-center gap-2.5 text-xs text-neutral-300">
                  <ShieldAlert size={16} className="text-red-400 flex-shrink-0" />
                  <span>
                    No valid ticket record matches this QR code. Please verify the ticket at the cinema box office.
                  </span>
                </div>
              )}

            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
