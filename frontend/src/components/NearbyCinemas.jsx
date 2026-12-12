import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clapperboard, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { fetchCinemas } from '../services/showtimeService';
import { cinemaDistanceKm } from '../utils/cinemaDistance';
import { usePreferredCinema } from '../hooks/usePreferredCinema';
import { returnState } from '../utils/customerNavigation';

const filterKey = 'cv:nearby-filters';
function readFilters() {
  try {
    const filters = JSON.parse(sessionStorage.getItem(filterKey) || '{}');
    return { query: typeof filters.query === 'string' ? filters.query : '', city: typeof filters.city === 'string' ? filters.city : '' };
  } catch { return { query: '', city: '' }; }
}

const locationMessages = {
  idle: 'Use your location or choose a city.',
  locating: 'Finding your location…',
  denied: 'Location permission denied. Choose a city or allow access in your browser.',
  unavailable: 'Location is unavailable. You can still choose a city.',
  timeout: 'Location timed out. Try again or choose a city.',
  inaccurate: 'Location is too imprecise to rank cinemas. Try again or choose a city.',
};
const control = 'rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-red-400 disabled:opacity-60';
const darkScroll = '[scrollbar-width:thin] [scrollbar-color:#713744_#1b151a]';
const distanceFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 1 });

function CityPicker({ cities, value, onChange }) {
  const id = useId();
  const trigger = useRef(null);
  const listbox = useRef(null);
  const [active, setActive] = useState(null);
  const options = ['', ...cities];
  const open = active !== null;

  useEffect(() => {
    if (open) listbox.current?.focus();
  }, [open]);

  useEffect(() => {
    if (active !== null) listbox.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function dismiss() {
    trigger.current?.focus();
    setActive(null);
  }

  function select(index) {
    onChange(options[index]);
    dismiss();
  }

  function handleKeys(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      dismiss();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(active);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const next = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 }[event.key];
      setActive(Math.max(0, Math.min(options.length - 1, next)));
    }
  }

  return <div className="relative min-w-0 flex-1" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
  }}>
    <button ref={trigger} type="button" aria-label={`Choose city manually: ${value || 'All cities'}`}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
      className={`${control} flex h-full w-full items-center justify-between gap-2 bg-[#211a20] text-left`}
      onClick={() => open ? dismiss() : setActive(Math.max(0, options.indexOf(value)))}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setActive(Math.max(0, options.indexOf(value)));
        }
      }}>
      <span className="truncate">{value || 'All cities'}</span>
      <ChevronDown size={14} aria-hidden="true" className={`shrink-0 text-red-200 ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div ref={listbox} id={id} role="listbox" tabIndex={0} aria-label="Choose city manually"
      aria-activedescendant={`${id}-${active}`} onKeyDown={handleKeys}
      className={`absolute inset-x-0 top-full z-10 mt-1 max-h-[min(10rem,25dvh)] overflow-y-auto overscroll-contain rounded-lg border border-red-400/35 bg-[#21191f] p-1 shadow-xl outline-none ${darkScroll}`}>
      {options.map((option, index) => <div key={option} id={`${id}-${index}`} role="option" aria-selected={option === value}
        onMouseDown={(event) => event.preventDefault()} onClick={() => select(index)}
        className={`flex cursor-pointer items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs text-white hover:bg-red-950/75 ${index === active ? 'bg-red-950/80' : ''}`}>
        <span className="break-words">{option || 'All cities'}</span>
        {option === value && <Check size={13} aria-hidden="true" className="shrink-0 text-red-300" />}
      </div>)}
    </div>}
  </div>;
}

function CinemaImage({ cinema }) {
  const [failed, setFailed] = useState(false);
  return <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-red-400/15 bg-red-950/50 text-red-300">
    {cinema.imagePath && !failed
      ? <img src={cinema.imagePath} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailed(true)} />
      : <Clapperboard size={20} aria-hidden="true" />}
  </div>;
}

export default function NearbyCinemas({ onOpen, openHandle }) {
  const location = useLocation();
  const { preferredId, discardUnavailableGuestPreference } = usePreferredCinema();
  const id = useId();
  const trigger = useRef(null);
  const popup = useRef(null);
  const searchInput = useRef(null);
  const locationAttempt = useRef(0);
  const listPending = useRef(false);
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [position, setPosition] = useState(null);
  const [locationStatus, setLocationStatus] = useState('idle');
  const [filters, setFilters] = useState(readFilters);
  const { query, city } = filters;
  const setQuery = (value) => setFilters((current) => ({ ...current, query: value }));
  const setCity = (value) => setFilters((current) => ({ ...current, city: value }));
  useEffect(() => {
    try { sessionStorage.setItem(filterKey, JSON.stringify(filters)); } catch { /* Keep filters in this component. */ }
  }, [filters]);

  const cities = useMemo(() => [...new Set((catalog ?? []).map((cinema) => cinema.city))]
    .sort((a, b) => a.localeCompare(b)), [catalog]);
  const ranked = useMemo(() => (catalog ?? [])
    .map((cinema) => ({ cinema, distance: position ? cinemaDistanceKm(position, cinema) : null }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.cinema.name.localeCompare(b.cinema.name)),
  [catalog, position]);
  const { results, nearestId } = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matching = ranked.filter(({ cinema }) => (!city || cinema.city === city) &&
      (!term || cinema.name.toLowerCase().includes(term) || cinema.city.toLowerCase().includes(term)));
    const nearestId = matching[0]?.distance != null ? matching[0].cinema.id : null;
    const preferredIndex = matching.findIndex(({ cinema }) => cinema.id === preferredId);
    if (preferredIndex > 0) {
      const [preferred] = matching.splice(preferredIndex, 1);
      matching.unshift(preferred);
    }
    return { results: matching, nearestId };
  }, [ranked, query, city, preferredId]);
  const hasMappedCinemas = ranked[0]?.distance != null;

  function close() {
    locationAttempt.current++;
    setOpen(false);
    setPosition(null);
    setLocationStatus('idle');
  }

  useEffect(() => {
    popup.current.inert = !open;
    if (!open) return;
    searchInput.current?.focus({ preventScroll: true });
    const outside = (event) => {
      if (popup.current.contains(event.target) || trigger.current.contains(event.target)) return;
      if (popup.current.contains(document.activeElement)) trigger.current.focus({ preventScroll: true });
      close();
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      trigger.current.focus({ preventScroll: true });
      close();
    };
    const focusOutside = (event) => {
      if (!popup.current.contains(event.target) && !trigger.current.contains(event.target)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    document.addEventListener('focusin', focusOutside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('focusin', focusOutside);
    };
  }, [open]);

  useEffect(() => () => {
    locationAttempt.current++;
  }, []);

  useEffect(() => {
    if (!catalog) return;
    discardUnavailableGuestPreference((saved) => !catalog.some((cinema) => cinema.id === saved));
    if (city && !cities.includes(city)) setFilters((current) => ({ ...current, city: '' }));
  }, [catalog, cities, city, discardUnavailableGuestPreference]);

  async function loadCinemas() {
    if (listPending.current) return;
    listPending.current = true;
    setLoadError('');
    try {
      const response = await fetchCinemas();
      setCatalog(response.cinemas);
    } catch {
      setLoadError('Cinemas could not be loaded. Please try again.');
    } finally {
      listPending.current = false;
    }
  }

  function openPopup() {
    if (open) return;
    onOpen();
    setOpen(true);
    if (catalog === null && !loadError) loadCinemas();
  }

  useImperativeHandle(openHandle, () => ({ open: openPopup }));

  function toggle() {
    if (open) close();
    else openPopup();
  }

  function locate() {
    const attempt = ++locationAttempt.current;
    setPosition(null);
    if (!navigator.geolocation) {
      setLocationStatus('unavailable');
      return;
    }
    setLocationStatus('locating');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (attempt !== locationAttempt.current) return;
      if (!Number.isFinite(coords.accuracy) || coords.accuracy > 5000) {
        setLocationStatus('inaccurate');
        return;
      }
      if (cinemaDistanceKm(coords, coords) === null) {
        setLocationStatus('unavailable');
        return;
      }
      setPosition({ latitude: coords.latitude, longitude: coords.longitude });
      setLocationStatus('located');
    }, ({ code }) => {
      if (attempt === locationAttempt.current) setLocationStatus(({ 1: 'denied', 3: 'timeout' })[code] ?? 'unavailable');
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 });
  }

  const status = locationStatus === 'located'
    ? hasMappedCinemas ? 'Location found. Distances are straight-line estimates.' : 'Location found. These cinemas don’t have map coordinates yet. Browse by city or cinema name.'
    : locationMessages[locationStatus];

  return <>
    <button ref={trigger} type="button" title="Find Nearby Cinemas" aria-label="Find Nearby Cinemas"
      aria-expanded={open} aria-controls={id} aria-haspopup="dialog" onClick={toggle}
      className={`grid size-8 shrink-0 place-items-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-red-400 ${open
        ? 'border-red-500/55 bg-red-950/70 text-red-200' : 'border-white/10 bg-white/[0.06] text-neutral-300 hover:bg-white/10 hover:text-white'}`}>
      <MapPin size={16} aria-hidden="true" />
    </button>
    <section ref={popup} id={id} role="dialog" aria-labelledby={`${id}-title`} aria-hidden={!open}
      className={`absolute right-0 top-full mt-2.5 flex max-h-[calc(100dvh-5rem)] w-[min(26rem,93vw)] origin-top-right flex-col overflow-hidden rounded-2xl border border-red-400/25 bg-[#171316]/95 text-white shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-[opacity,transform,scale] duration-150 motion-reduce:transition-none ${open
        ? 'translate-y-0 scale-100 opacity-100' : 'pointer-events-none -translate-y-1 scale-[0.98] opacity-0'}`}>
      <div className="flex items-start gap-3 border-b border-white/10 bg-gradient-to-br from-red-950/60 to-transparent p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-300"><MapPin size={19} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="text-base font-bold">Nearby Cinemas</h2>
          <p role="status" className="mt-0.5 text-xs leading-relaxed text-neutral-300">{status}</p>
        </div>
        <button type="button" aria-label="Close nearby cinemas" className="rounded-lg p-1 text-neutral-300 hover:bg-white/10"
          onClick={() => { trigger.current.focus({ preventScroll: true }); close(); }}><X size={17} aria-hidden="true" /></button>
      </div>
      <div className="shrink-0 space-y-2 p-3">
        <label className="relative block">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 text-neutral-400" />
          <input ref={searchInput} aria-label="Search cinema or city" placeholder="Search cinema or city…" type="search" value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="cv-input w-full rounded-xl py-2 pr-3 pl-9 text-sm" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={locate} disabled={locationStatus === 'locating'} className={`${control} inline-flex items-center gap-1.5 border-red-400/35 bg-red-950/60`}>
            <LocateFixed size={14} aria-hidden="true" />{locationStatus === 'located' ? 'Refresh location' : 'Use current location'}
          </button>
          <CityPicker key={open ? 'open' : 'closed'} cities={cities} value={city} onChange={setCity} />
        </div>
      </div>
      <div aria-label="Cinema results" className={`min-h-0 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3 ${darkScroll}`}>
        {loadError ? <div className="rounded-xl border border-red-400/20 p-3 text-xs">
          <p role="alert" className="mb-2 text-red-200">{loadError}</p>
          <button type="button" onClick={loadCinemas} className={control}>Try again</button>
        </div> : catalog === null ? <p role="status" className="p-3 text-sm text-neutral-300">Loading cinemas…</p>
          : results.length === 0 ? <p role="status" className="p-3 text-sm text-neutral-300">{query.trim() || city ? 'No cinemas match your search.' : 'No cinemas are currently available.'}</p>
          : results.map(({ cinema, distance }) => {
            const nearest = cinema.id === nearestId;
            const preferred = cinema.id === preferredId;
            const border = preferred ? 'border-red-400/35' : nearest ? 'border-red-500/55' : 'border-white/10';
            return <article key={cinema.id} className={`flex gap-2.5 rounded-xl border p-2.5 ${border} ${nearest ? 'bg-red-950/45' : 'bg-white/[0.04]'}`}>
              <CinemaImage key={cinema.imagePath} cinema={cinema} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="break-words text-sm font-bold">{cinema.name}</h3>
                  {nearest && <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-200">Nearest</span>}
                  {preferred && <span className="rounded-full border border-red-400/30 px-2 py-0.5 text-[11px] text-red-200">Preferred</span>}
                </div>
                <p className="mt-0.5 text-xs text-neutral-300">{cinema.city}{distance !== null && <span className="ml-2 font-semibold text-red-200">{distanceFormat.format(distance)} km</span>}</p>
                <p className="mt-1 break-words text-xs leading-relaxed text-neutral-300">{cinema.address}</p>
                <Link to={`/cinemas/${cinema.id}`} state={returnState(location)} onClick={close}
                  className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-950/45 px-2.5 py-1 text-xs font-semibold text-red-100 hover:bg-red-950">
                  View Cinema <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </article>;
          })}
      </div>
    </section>
  </>;
}
