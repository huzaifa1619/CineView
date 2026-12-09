import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Clapperboard, ExternalLink, Heart, Home, MapPin, Navigation, Phone } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import CinemaNowShowing from '../components/CinemaNowShowing';
import { fetchCinemaById } from '../services/showtimeService';
import { hasCoordinates } from '../utils/cinemaDistance';
import { getFacilityIcon } from '../utils/cinemaFacilities';
import { usePreferredCinema } from '../hooks/usePreferredCinema';

const CinemaMap = lazy(() => import('../components/CinemaMap'));

const linkStyle = 'inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-neutral-300 hover:text-white focus-visible:outline focus-visible:outline-red-400';

function CinemaArtwork({ cinema }) {
  const [failed, setFailed] = useState(false);
  return <div className="relative grid min-h-64 overflow-hidden rounded-2xl border border-white/10 bg-[#141015] lg:min-h-[21rem]">
    {cinema.imagePath && !failed ? <img src={cinema.imagePath} alt={cinema.name} onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-cover" /> :
      <div className="grid place-content-center justify-items-center gap-3 p-6 text-center">
        <span className="grid size-16 place-items-center rounded-2xl border border-red-400/20 bg-red-950/35 text-red-300"><Clapperboard size={28} aria-hidden="true" /></span>
        <p className="text-sm text-neutral-400">Cinema image unavailable</p>
      </div>}
  </div>;
}

function LocationPanel({ cinema, address }) {
  const coordinates = hasCoordinates(cinema);
  const destination = coordinates ? `${cinema.latitude},${cinema.longitude}` : address;
  const directionUrl = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination })}`;

  return <section aria-label="Cinema location" className="rounded-2xl border border-white/10 bg-[#151115] p-3">
    {coordinates ? <Suspense fallback={<p role="status" className="grid h-60 place-items-center rounded-xl bg-[#100d12] text-sm text-neutral-300">Loading map…</p>}>
      <CinemaMap key={cinema.id} latitude={cinema.latitude} longitude={cinema.longitude} name={cinema.name} />
    </Suspense> : <div className="grid h-60 place-content-center justify-items-center gap-2 rounded-xl border border-dashed border-white/12 bg-[#100d12] px-4 text-center">
      <MapPin size={26} className="mb-1 text-red-300" aria-hidden="true" />
      <h2 className="text-sm font-semibold text-white">Map location unavailable</h2>
      <p className="max-w-52 text-xs leading-relaxed text-neutral-400">Get directions using the cinema’s address.</p>
    </div>}
    <a href={directionUrl} target="_blank" rel="noopener noreferrer"
      className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-500/55 bg-red-950/60 px-3 text-sm font-semibold text-red-50 hover:bg-red-950 focus-visible:outline focus-visible:outline-red-400">
      <Navigation size={16} aria-hidden="true" /> Get Directions <ExternalLink size={13} aria-hidden="true" />
    </a>
  </section>;
}

function CinemaContent({ id, from }) {
  const { preferredId, disabled, error: preferenceError, retry, setPreferredId, discardUnavailableGuestPreference } = usePreferredCinema();
  const [cinema, setCinema] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchCinemaById(id, { signal: controller.signal }).then(({ cinema: result }) => setCinema(result))
      .catch((failure) => {
        if (controller.signal.aborted) return;
        setError(failure.status ?? 500);
      });
    return () => controller.abort();
  }, [id, attempt]);
  useEffect(() => {
    if (error === 404) discardUnavailableGuestPreference((saved) => String(saved) === id);
  }, [error, id, discardUnavailableGuestPreference]);

  const address = cinema && (cinema.address.toLowerCase().includes(cinema.city.toLowerCase())
    ? cinema.address : `${cinema.address}, ${cinema.city}`);
  const phone = cinema?.phoneNumber?.replace(/[^+\d]/g, '');
  const preferred = cinema && preferredId === cinema.id;
  const preferenceLabel = preferred ? 'Remove preferred cinema' : 'Set as preferred cinema';
  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <Link to="/" className={linkStyle}><Home size={16} aria-hidden="true" /> Home</Link>
        <ChevronRight size={14} className="shrink-0 text-neutral-500" aria-hidden="true" />
        <span aria-current="page" className="break-words text-red-200">{cinema?.name ?? 'Cinema details'}</span>
      </nav>
      <Link to={from} className={linkStyle}><ArrowLeft size={15} aria-hidden="true" />{from === '/' ? 'Back to home' : 'Back to previous page'}</Link>
    </div>
    {error ? <section role="alert" className="rounded-2xl border border-white/10 bg-[#151115] p-6">
      <h1 className="text-2xl font-bold text-white">{[400, 404].includes(error) ? 'Cinema not found' : 'Could not load cinema details'}</h1>
      <p className="mt-2 text-sm text-neutral-300">{[400, 404].includes(error) ? 'Choose an active cinema from Nearby Cinemas.' : 'Please try again.'}</p>
      {![400, 404].includes(error) && <button type="button" className="cv-btn-primary mt-4 rounded-lg px-4 py-2 text-sm"
        onClick={() => { setError(null); setAttempt((value) => value + 1); }}>Try again</button>}
    </section> : !cinema ? <p role="status" className="rounded-2xl border border-white/10 bg-[#151115] p-6 text-sm text-neutral-300">Loading cinema details…</p> :
      <><div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,0.9fr)] xl:gap-8">
        <CinemaArtwork key={cinema.imagePath} cinema={cinema} />
        <section className="min-w-0 py-1 lg:border-r lg:border-white/10 lg:pr-5 xl:pr-8">
          <div className="flex items-start justify-between gap-2">
            <h1 className="min-w-0 break-words text-3xl font-bold tracking-tight text-white xl:text-4xl">{cinema.name}</h1>
            <button type="button" title={preferenceLabel} aria-label={preferenceLabel} aria-pressed={preferred} disabled={disabled}
              onClick={() => setPreferredId(preferred ? null : cinema.id)}
              className={`grid size-9 shrink-0 place-items-center rounded-full border text-red-300 hover:bg-red-950 focus-visible:outline focus-visible:outline-red-400 ${preferred ? 'border-red-400/60 bg-red-950/65' : 'border-white/15 bg-white/5'}`}>
              <Heart size={17} fill={preferred ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </div>
          {preferenceError && <p role="alert" className="mt-2 text-xs text-red-200">{preferenceError}{retry &&
            <button type="button" onClick={retry} className="ml-2 underline">Try again</button>}</p>}
          <address className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-200 not-italic">
            <p className="flex items-start gap-2.5"><MapPin size={18} className="mt-0.5 shrink-0 text-red-300" aria-hidden="true" /><span>{address}</span></p>
            <p className="flex items-center gap-2.5"><Phone size={17} className="shrink-0 text-red-300" aria-hidden="true" />
              {phone ? <a href={`tel:${phone}`} className="hover:text-red-200 hover:underline">{cinema.phoneNumber}</a> : <span className="text-neutral-400">Public phone number unavailable</span>}
            </p>
          </address>
          <h2 className="mt-7 text-lg font-semibold text-white">Facilities</h2>
          {cinema.facilities?.length ? <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {cinema.facilities.map((facility) => {
              const Icon = getFacilityIcon(facility);
              return <li key={facility} className="flex min-w-0 flex-col items-center gap-2 text-center text-xs leading-snug text-neutral-200">
                <span className="grid size-11 place-items-center rounded-xl border border-red-400/20 bg-red-950/40 text-red-200"><Icon size={20} aria-hidden="true" /></span>
                <span className="max-w-full break-words">{facility}</span>
              </li>;
            })}
          </ul> : <p className="mt-2 text-sm text-neutral-400">Facility information unavailable.</p>}
        </section>
        <LocationPanel cinema={cinema} address={address} />
      </div><CinemaNowShowing cinemaId={cinema.id} /></>}
  </>;
}

export default function CinemaDetailsPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const from = typeof state?.from === 'string' && /^\/(?![\/\\])/.test(state.from) ? state.from : '/';
  return <div className="flex min-h-screen flex-col bg-[#080808]">
    <Navbar />
    <main className="mx-auto w-full max-w-[100rem] flex-1 px-[3.5%] pt-23 pb-14">
      <CinemaContent key={id} id={id} from={from} />
    </main>
    <Footer />
  </div>;
}
