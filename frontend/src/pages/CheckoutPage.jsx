import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  Smartphone,
  Ticket,
  User,
} from 'lucide-react';
import { useToasts } from '../components/Toasts';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import ReservationCountdown from '../components/ReservationCountdown';
import CustomerBackLink from '../components/CustomerBackLink';
import ScreeningFormatBadge from '../components/ScreeningFormatBadge';
import { getCustomerBack } from '../utils/customerNavigation';
import { checkoutAttempt } from '../utils/checkoutAttempt';
import { useAuth } from '../hooks/useAuth';
import {
  EasypaisaLogo,
  JazzCashLogo,
  MastercardLogo,
  VisaLogo,
} from '../components/PaymentLogos';
import cinemaBg from '../assets/cinema-bg.jpg';
import { getReservation } from '../services/seatService';
import { fetchCheckoutByShowtime, simulatePayment } from '../services/paymentService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function formatHallLabel(showtime) {
  const name = showtime?.hallName || '';
  const type = showtime?.hallType || '';
  if (type && name && !name.toLowerCase().includes(type.toLowerCase())) {
    return `${name} (${type})`;
  }
  return name;
}

function formatCardNumberInput(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const { showtimeId: paramShowtimeId } = useParams();
  const reservationId = searchParams.get('reservationId');
  const showtimeIdParam = paramShowtimeId || searchParams.get('showtimeId');
  return <Checkout key={reservationId || showtimeIdParam} reservationId={reservationId} showtimeIdParam={showtimeIdParam} />;
}

const seatSelection = (path) => path === '/booking';

function Checkout({ reservationId, showtimeIdParam }) {
  const { notify, clear } = useToasts();
  const { user, session, isCurrentSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [expired, setExpired] = useState(false);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');

  const [mobileNumber, setMobileNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');

  const [credsOpen, setCredsOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef('');
  const redirectTimerRef = useRef(null);
  const mounted = useRef(false);
  const paying = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const loadReservation = useCallback(async (signal) => {
    if (!reservationId && !showtimeIdParam) {
      setLoadError('No active reservation found. Please select seats first.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      let resData;
      if (reservationId) {
        const res = await getReservation(reservationId, { signal });
        resData = res.reservation;
      } else {
        const res = await fetchCheckoutByShowtime(showtimeIdParam, { signal });
        resData = res.reservation;
      }

      if (signal.aborted || !isCurrentSession(session)) return;
      if (resData.bookingReference && resData.status === 'confirmed') {
        checkoutAttempt(user.id, resData.id, null);
        navigate(`/booking-confirmation/${resData.bookingReference}`, { replace: true });
        return;
      }
      setReservation(resData);

      // Restore or initialize stable idempotency key for this reservation
      let savedKey = checkoutAttempt(user.id, resData.id);
      if (!savedKey) {
        savedKey = generateIdempotencyKey();
        checkoutAttempt(user.id, resData.id, savedKey);
      }
      idempotencyKeyRef.current = savedKey;

      setExpired(resData.status !== 'active' || Date.parse(resData.expiresAt) <= Date.now() ||
        Date.parse(resData.showtime.startTime) <= Date.now() || !resData.seats.length);
    } catch (err) {
      if (!signal.aborted && isCurrentSession(session)) setLoadError(err.message || 'Unable to load reservation.');
    } finally {
      if (!signal.aborted && isCurrentSession(session)) setLoading(false);
    }
  }, [reservationId, showtimeIdParam, isCurrentSession, session, user.id, navigate]);

  useEffect(() => {
    let controller;
    function revalidate() {
      controller?.abort();
      controller = new AbortController();
      loadReservation(controller.signal);
    }
    function restore(event) {
      if (event.persisted) revalidate();
    }
    revalidate();
    window.addEventListener('pageshow', restore);
    return () => {
      controller?.abort();
      window.removeEventListener('pageshow', restore);
    };
  }, [loadReservation]);

  const handleExpired = useCallback(() => {
    setExpired(true);
    notify('Seat hold expired. Select your seats again.', { tone: 'warning', key: 'reservation-expiry-' + reservation?.id });
    if (reservation?.showtimeId && !redirectTimerRef.current) {
      redirectTimerRef.current = setTimeout(() => {
        const back = getCustomerBack(location, seatSelection);
        if (back?.canPop) navigate(-1);
        else navigate(`/booking?showtimeId=${reservation.showtimeId}`, { replace: true });
      }, 2200);
    }
  }, [reservation?.id, reservation?.showtimeId, location, navigate, notify]);

  // Group seats by category for breakdown (no convenience fees!)
  const categoryBreakdown = useMemo(() => {
    const map = {};
    for (const seat of reservation?.seats || []) {
      const catName = seat.category?.name || 'Standard';
      if (!map[catName]) {
        map[catName] = { count: 0, priceEach: seat.pricePaid, subtotal: 0 };
      }
      map[catName].count += 1;
      map[catName].subtotal += Number(seat.pricePaid);
    }
    return Object.entries(map);
  }, [reservation?.seats]);

  const handleMethodChange = (nextMethod) => {
    setPaymentMethod(nextMethod);
    setFieldErrors({});
    clear('payment-attempt');
  };

  const applyTestCredentials = (outcome) => {
    setFieldErrors({});
    clear('payment-attempt');
    if (paymentMethod === 'card') {
      setCardholderName('Test Customer');
      setCardNumber(outcome === 'success' ? '4242 4242 4242 4242' : '4000 0000 0000 0002');
      setExpiry('12/28');
      setCvv('123');
    } else {
      setMobileNumber(outcome === 'success' ? '03000000001' : '03000000002');
      setVerificationCode('123456');
    }
  };

  const validateForm = () => {
    const errors = {};
    if (paymentMethod === 'card') {
      if (cardholderName.trim().length < 2) {
        errors.cardholderName = 'Enter the cardholder name (at least 2 characters).';
      }
      const digits = cardNumber.replace(/\s+/g, '');
      if (!/^\d{16}$/.test(digits)) {
        errors.cardNumber = 'Card number must be 16 digits.';
      }
      const expMatch = /^(\d{2})\/(\d{2})$/.exec(expiry.trim());
      if (!expMatch) {
        errors.expiry = 'Enter expiry as MM/YY.';
      } else {
        const m = parseInt(expMatch[1], 10);
        const y = 2000 + parseInt(expMatch[2], 10);
        if (m < 1 || m > 12) {
          errors.expiry = 'Invalid month (01–12).';
        } else if (new Date(y, m, 0, 23, 59, 59) < new Date()) {
          errors.expiry = 'Card is expired.';
        }
      }
      if (!/^\d{3}$/.test(cvv.trim())) {
        errors.cvv = 'CVV must be 3 digits.';
      }
    } else {
      const mob = mobileNumber.replace(/[\s-]+/g, '');
      if (!/^03\d{9}$/.test(mob)) {
        errors.mobileNumber = 'Enter a valid 11-digit mobile number (03XXXXXXXXX).';
      }
      if (!/^\d{6}$/.test(verificationCode.trim())) {
        errors.verificationCode = 'Enter the 6-digit demo verification code.';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePayNow = async (e) => {
    e.preventDefault();
    if (paying.current || expired || !reservation) return;
    clear('payment-attempt');

    if (!validateForm()) return;

    paying.current = true;
    setSubmitting(true);
    try {
      // Simulated 1.2s processing delay
      await new Promise((r) => setTimeout(r, 1200));
      if (!mounted.current || !isCurrentSession(session)) return;
      if (Date.parse(reservation.expiresAt) <= Date.now()) {
        handleExpired();
        return;
      }

      const paymentDetails =
        paymentMethod === 'card'
          ? {
              cardholderName: cardholderName.trim(),
              cardNumber: cardNumber.replace(/\s+/g, ''),
              expiry: expiry.trim(),
              cvv: cvv.trim(),
            }
          : {
              mobileNumber: mobileNumber.replace(/[\s-]+/g, ''),
              verificationCode: verificationCode.trim(),
            };

      const res = await simulatePayment({
        reservationId: reservation.id,
        paymentMethod,
        idempotencyKey: idempotencyKeyRef.current,
        paymentDetails,
      });

      if (!mounted.current || !isCurrentSession(session)) return;
      if (res.success && res.booking?.bookingReference) {
        notify('Payment successful. Your booking is confirmed.');
        checkoutAttempt(user.id, reservation.id, null);
        navigate(`/booking-confirmation/${res.booking.bookingReference}`, { replace: true });
      }
    } catch (err) {
      if (!mounted.current || !isCurrentSession(session)) return;
      // A known decline permits a new attempt. Ambiguous failures keep the same key.
      if (err.status === 402) {
        const nextKey = generateIdempotencyKey();
        idempotencyKeyRef.current = nextKey;
        checkoutAttempt(user.id, reservation.id, nextKey);
      }

      if (err.status === 410 || String(err.message || '').toLowerCase().includes('expired')) {
        handleExpired();
      } else {
        const message = err.status === 402
          ? 'Payment declined. Your seats are still reserved. Try again or select another payment method.'
          : `Payment could not be completed. ${err.message || 'Try again or select another payment method.'}`;
        notify(message, { tone: 'error', key: 'payment-attempt' });
      }
    } finally {
      paying.current = false;
      if (mounted.current) setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] relative">
      <Navbar />

      {/* Subtle Cinema Auditorium Background */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src={cinemaBg}
          alt=""
          className="w-full h-full object-cover opacity-20 blur-[2px]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 20%, rgba(229, 9, 20, 0.14) 0%, rgba(8, 8, 8, 0.92) 65%, #080808 100%)',
          }}
        />
      </div>

      <main className="relative z-10 flex-1 pt-20 pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10">
          <CustomerBackLink fallback={reservation?.showtimeId || showtimeIdParam ? `/booking?showtimeId=${reservation?.showtimeId || showtimeIdParam}` : '/movies'}
            accept={seatSelection} className="mb-4">Back to Seat Selection</CustomerBackLink>
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-16 rounded-2xl bg-white/5 border border-white/10" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 h-[460px] rounded-2xl bg-white/5 border border-white/10" />
                <div className="lg:col-span-5 h-[460px] rounded-2xl bg-white/5 border border-white/10" />
              </div>
            </div>
          ) : loadError || !reservation ? (
            <div
              className="max-w-xl mx-auto rounded-2xl p-8 border text-center space-y-4 my-10"
              style={{
                background: 'rgba(18, 18, 22, 0.9)',
                borderColor: 'rgba(255,255,255,0.12)',
                backdropFilter: 'blur(16px)',
              }}
            >
              <h1 className="text-xl font-bold text-white">Checkout Unavailable</h1>
              <p className="text-sm text-neutral-400">
                {loadError || 'This reservation could not be loaded or has expired.'}
              </p>
              <Link
                to={showtimeIdParam ? `/booking?showtimeId=${showtimeIdParam}` : '/movies'}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold cv-btn-primary"
              >
                {showtimeIdParam ? 'Return to Seat Selection' : 'Browse Movies'}
              </Link>
            </div>
          ) : (
            <>
              {/* Checkout Header */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5">
                <div className="flex items-start gap-3.5">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                      Checkout &amp; Payment
                    </h1>
                    <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
                      Complete your payment to confirm your booking.
                    </p>
                  </div>
                </div>

                {reservation.status === 'active' && !expired ? (
                  <ReservationCountdown
                    expiresAt={reservation.expiresAt}
                    onExpired={handleExpired}
                    label="Reservation Expires In:"
                    subtitle="Your selected seats are temporarily reserved."
                  />
                ) : (
                  <div className="px-4 py-2 rounded-xl border border-red-500/50 bg-red-950/60 text-xs font-bold text-red-200">
                    Reservation Expired
                  </div>
                )}
              </div>

              {/* Two-Column Checkout Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Panel: Payment Method & Form */}
                <section
                  className="lg:col-span-7 rounded-2xl p-5 sm:p-6 border"
                  style={{
                    background: 'rgba(18, 18, 22, 0.9)',
                    borderColor: 'rgba(229, 9, 20, 0.25)',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(18px)',
                  }}
                  aria-label="Payment Form"
                >
                  <div className="flex items-center gap-2.5 mb-4">
                    <CreditCard size={18} className="text-[#E50914]" />
                    <h2 className="text-base sm:text-lg font-bold text-white">
                      Choose Payment Method
                    </h2>
                  </div>

                  {/* Method Tabs */}
                  <div className="grid grid-cols-3 gap-2.5 mb-4" role="tablist" aria-label="Payment Methods">
                    {[
                      { id: 'card', label: 'Debit / Credit Card', icon: <CreditCard size={15} className="flex-shrink-0" /> },
                      { id: 'jazzcash', label: 'JazzCash', icon: <JazzCashLogo className="w-5 h-5 flex-shrink-0" /> },
                      { id: 'easypaisa', label: 'Easypaisa', icon: <EasypaisaLogo className="w-5 h-5 flex-shrink-0" /> },
                    ].map((tab) => {
                      const active = paymentMethod === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleMethodChange(tab.id)}
                          disabled={submitting || expired}
                          className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition-all disabled:opacity-50"
                          style={{
                            background: active
                              ? 'linear-gradient(135deg, #E50914 0%, #9E060E 100%)'
                              : 'rgba(255, 255, 255, 0.04)',
                            borderColor: active ? '#FF4D58' : 'rgba(255, 255, 255, 0.12)',
                            color: active ? '#FFFFFF' : '#D4D4D8',
                            boxShadow: active ? '0 0 18px rgba(229, 9, 20, 0.35)' : 'none',
                          }}
                        >
                          {tab.icon}
                          <span className="truncate">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dynamic Form */}
                  <form onSubmit={handlePayNow} noValidate className="space-y-3.5">
                    {paymentMethod === 'card' ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-neutral-300">
                            Card Details
                          </span>
                          <div className="flex items-center gap-1.5">
                            <VisaLogo className="h-5 w-auto" />
                            <MastercardLogo className="h-5 w-auto" />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="cardholderName" className="block text-xs font-medium text-neutral-300 mb-1">
                            Cardholder Name
                          </label>
                          <div className="relative">
                            <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                            <input
                              id="cardholderName"
                              type="text"
                              value={cardholderName}
                              onChange={(e) => {
                                setCardholderName(e.target.value);
                                setFieldErrors((p) => ({ ...p, cardholderName: '' }));
                              }}
                              placeholder="e.g. Muhammad Ali"
                              disabled={submitting || expired}
                              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                            />
                          </div>
                          {fieldErrors.cardholderName && (
                            <p className="text-xs text-red-400 mt-1">{fieldErrors.cardholderName}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="cardNumber" className="block text-xs font-medium text-neutral-300 mb-1">
                            Card Number
                          </label>
                          <div className="relative">
                            <CreditCard size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                            <input
                              id="cardNumber"
                              type="text"
                              inputMode="numeric"
                              value={cardNumber}
                              onChange={(e) => {
                                setCardNumber(formatCardNumberInput(e.target.value));
                                setFieldErrors((p) => ({ ...p, cardNumber: '' }));
                              }}
                              placeholder="4242 4242 4242 4242"
                              maxLength={19}
                              disabled={submitting || expired}
                              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white tracking-wider bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                            />
                          </div>
                          {fieldErrors.cardNumber && (
                            <p className="text-xs text-red-400 mt-1">{fieldErrors.cardNumber}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="cardExpiry" className="block text-xs font-medium text-neutral-300 mb-1">
                              Expiry Date
                            </label>
                            <div className="relative">
                              <Calendar size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                              <input
                                id="cardExpiry"
                                type="text"
                                inputMode="numeric"
                                value={expiry}
                                onChange={(e) => {
                                  setExpiry(formatExpiryInput(e.target.value));
                                  setFieldErrors((p) => ({ ...p, expiry: '' }));
                                }}
                                placeholder="MM/YY"
                                maxLength={5}
                                disabled={submitting || expired}
                                className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                              />
                            </div>
                            {fieldErrors.expiry && (
                              <p className="text-xs text-red-400 mt-1">{fieldErrors.expiry}</p>
                            )}
                          </div>

                          <div>
                            <label htmlFor="cardCvv" className="block text-xs font-medium text-neutral-300 mb-1">
                              CVV
                            </label>
                            <div className="relative">
                              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                              <input
                                id="cardCvv"
                                type="password"
                                inputMode="numeric"
                                value={cvv}
                                onChange={(e) => {
                                  setCvv(e.target.value.replace(/\D/g, '').slice(0, 3));
                                  setFieldErrors((p) => ({ ...p, cvv: '' }));
                                }}
                                placeholder="123"
                                maxLength={3}
                                disabled={submitting || expired}
                                className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                              />
                            </div>
                            {fieldErrors.cvv && (
                              <p className="text-xs text-red-400 mt-1">{fieldErrors.cvv}</p>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300">
                          {paymentMethod === 'jazzcash' ? (
                            <JazzCashLogo className="w-4 h-4" />
                          ) : (
                            <EasypaisaLogo className="w-4 h-4" />
                          )}
                          <span>
                            {paymentMethod === 'jazzcash' ? 'JazzCash Wallet Details' : 'Easypaisa Wallet Details'}
                          </span>
                        </div>

                        <div>
                          <label htmlFor="walletMobile" className="block text-xs font-medium text-neutral-300 mb-1">
                            Mobile Number
                          </label>
                          <div className="relative">
                            <Smartphone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                            <input
                              id="walletMobile"
                              type="tel"
                              inputMode="numeric"
                              value={mobileNumber}
                              onChange={(e) => {
                                setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 11));
                                setFieldErrors((p) => ({ ...p, mobileNumber: '' }));
                              }}
                              placeholder="03000000001"
                              maxLength={11}
                              disabled={submitting || expired}
                              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                            />
                          </div>
                          {fieldErrors.mobileNumber && (
                            <p className="text-xs text-red-400 mt-1">{fieldErrors.mobileNumber}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="walletCode" className="block text-xs font-medium text-neutral-300 mb-1">
                            Verification Code
                          </label>
                          <div className="relative">
                            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                            <input
                              id="walletCode"
                              type="text"
                              inputMode="numeric"
                              value={verificationCode}
                              onChange={(e) => {
                                setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                setFieldErrors((p) => ({ ...p, verificationCode: '' }));
                              }}
                              placeholder="123456"
                              maxLength={6}
                              disabled={submitting || expired}
                              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm text-white tracking-widest bg-white/[0.04] border border-white/15 focus:outline-none focus:border-[#E50914] disabled:opacity-50"
                            />
                          </div>
                          {fieldErrors.verificationCode && (
                            <p className="text-xs text-red-400 mt-1">{fieldErrors.verificationCode}</p>
                          )}
                        </div>
                      </>
                    )}

                    {/* Expandable Test Payment Credentials */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setCredsOpen((v) => !v)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-neutral-300 hover:text-white transition-colors"
                      >
                        <span>Test Payment Credentials</span>
                        {credsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>

                      {credsOpen && (
                        <div className="px-3.5 pb-3.5 pt-1 border-t border-white/10 space-y-2.5 text-[11px] text-neutral-300">
                          {paymentMethod === 'card' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="p-2 rounded-lg bg-black/30 border border-white/10">
                                <p className="font-semibold text-emerald-400">Success Card</p>
                                <p>Number: 4242 4242 4242 4242</p>
                                <p>Expiry: 12/28 &bull; CVV: 123</p>
                              </div>
                              <div className="p-2 rounded-lg bg-black/30 border border-white/10">
                                <p className="font-semibold text-red-400">Declined Card</p>
                                <p>Number: 4000 0000 0000 0002</p>
                                <p>Expiry: 12/28 &bull; CVV: 123</p>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="p-2 rounded-lg bg-black/30 border border-white/10">
                                <p className="font-semibold text-emerald-400">Success Wallet</p>
                                <p>Mobile: 03000000001</p>
                                <p>Code: 123456</p>
                              </div>
                              <div className="p-2 rounded-lg bg-black/30 border border-white/10">
                                <p className="font-semibold text-red-400">Declined Wallet</p>
                                <p>Mobile: 03000000002</p>
                                <p>Code: 123456</p>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => applyTestCredentials('success')}
                              disabled={submitting || expired}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              Use Successful Test Payment
                            </button>
                            <button
                              type="button"
                              onClick={() => applyTestCredentials('failed')}
                              disabled={submitting || expired}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 disabled:opacity-50"
                            >
                              Use Failed Test Payment
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Pay Now Button */}
                    <button
                      type="submit"
                      disabled={submitting || expired}
                      className="w-full cv-btn-primary py-3 px-6 rounded-xl text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          Processing Payment...
                        </>
                      ) : (
                        <>
                          <Lock size={15} />
                          Pay Now
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>

                    <p className="text-center text-[11px] text-neutral-400">
                      Test payment only. No real money will be charged.
                    </p>
                  </form>
                </section>

                {/* Right Panel: Booking Summary */}
                <aside
                  className="lg:col-span-5 rounded-2xl border overflow-hidden lg:sticky lg:top-24"
                  style={{
                    background: 'rgba(18, 18, 22, 0.9)',
                    borderColor: 'rgba(229, 9, 20, 0.25)',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(18px)',
                  }}
                  aria-label="Booking Summary"
                >
                  <div className="px-6 py-4 border-b border-white/10 flex items-center gap-2.5">
                    <Ticket size={18} className="text-[#E50914]" />
                    <h2 className="text-base sm:text-lg font-bold text-white">Booking Summary</h2>
                  </div>

                  {/* Movie & Showtime */}
                  <div className="p-6 border-b border-white/10 flex gap-4">
                    <div className="w-20 h-28 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 border border-white/10">
                      <MovieImage
                        src={reservation.movie?.posterPath}
                        alt={reservation.movie?.title || 'Movie poster'}
                        eager
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-2">
                      <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                        {reservation.movie?.title}
                      </h3>

                      {reservation.movie?.genres?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {reservation.movie.genres.map((g) => (
                            <span
                              key={g}
                              className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-300"
                            >
                              {g}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="space-y-1 pt-0.5 text-xs text-neutral-300">
                        <p className="flex items-center gap-1.5">
                          <MapPin size={12} className="text-[#E50914] flex-shrink-0" />
                          <span>
                            {reservation.showtime?.cinemaName} &bull; {formatHallLabel(reservation.showtime)}{' '}
                            <ScreeningFormatBadge format={reservation.showtime?.screeningFormat} />
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Calendar size={12} className="text-[#E50914] flex-shrink-0" />
                          <span>{formatShowtimeDate(reservation.showtime?.startTime)}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#E50914] flex-shrink-0" />
                          <span>{formatShowtimeTime(reservation.showtime?.startTime)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Selected Seats */}
                  <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-neutral-300">
                      <Armchair size={14} className="text-[#E50914]" />
                      Selected Seats
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {reservation.seats?.map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-0.5 rounded-md text-xs font-bold text-white bg-[#E50914]/20 border border-[#E50914]/45"
                        >
                          {s.rowLabel}{s.seatNumber}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Category-Wise Breakdown (no extra fees) */}
                  <div className="px-6 py-4 border-b border-white/10 space-y-2">
                    {categoryBreakdown.map(([catName, info]) => (
                      <div key={catName} className="flex items-center justify-between text-xs">
                        <span className="text-neutral-300">
                          {catName} &times; {info.count}{' '}
                          <span className="text-neutral-500">({formatPkr(info.priceEach)} each)</span>
                        </span>
                        <span className="font-semibold text-white">{formatPkr(info.subtotal)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Total Amount */}
                  <div className="px-6 py-5 flex items-center justify-between">
                    <span className="text-base font-bold text-white">Total Amount</span>
                    <span className="text-2xl font-black text-[#E50914]">
                      {formatPkr(reservation.totalAmount)}
                    </span>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
