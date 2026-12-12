import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { useToasts } from '../Toasts';
import { hasCoordinates } from '../../utils/cinemaDistance';
import { commonFacilities, getFacilityIcon } from '../../utils/cinemaFacilities';

const CinemaMap = lazy(() => import('../CinemaMap'));
const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const inputStyle = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-white';
const buttonStyle = 'inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50';

export function coordinateError({ latitude, longitude }) {
  const lat = latitude.trim();
  const lng = longitude.trim();
  if (!lat && !lng) return '';
  if (!lat || !lng) return 'Enter both latitude and longitude, or clear both.';
  if (!numberPattern.test(lat) || Math.abs(Number(lat)) > 90) return 'Latitude must be between −90 and 90.';
  if (!numberPattern.test(lng) || Math.abs(Number(lng)) > 180) return 'Longitude must be between −180 and 180.';
  return '';
}

export function CinemaFacilityFields({ values, onChange, existing }) {
  const options = [...new Set([...commonFacilities, ...existing])];
  return <fieldset className="border-t border-white/10 pt-3">
    <legend className="sr-only">Facilities</legend>
    <h3 aria-hidden="true" className="mb-2 font-semibold text-white">Facilities</h3>
    <div className="grid grid-cols-2 gap-2">
      {options.map((label) => {
        const checked = values.includes(label);
        const Icon = getFacilityIcon(label);
        return <label key={label} className={`flex min-w-0 items-center gap-2 rounded-lg border px-2 py-2 text-xs text-neutral-100 ${checked ? 'border-red-400/35 bg-red-950/45' : 'border-white/10 bg-black/20'}`}>
          <input type="checkbox" checked={checked} className="shrink-0 accent-[#E50914]"
            onChange={() => onChange(checked ? values.filter((item) => item !== label) : [...values, label])} />
          <Icon size={15} aria-hidden="true" className="shrink-0 text-red-200" />
          <span className="min-w-0 break-words">{label}</span>
        </label>;
      })}
    </div>
  </fieldset>;
}

export function CinemaLocationFields({ form, update, busy }) {
  const { notify, clear } = useToasts();
  const attempt = useRef(0);
  const [locating, setLocating] = useState(false);
  const noticeKey = 'admin-cinema-location';
  const point = {
    latitude: form.latitude.trim() ? Number(form.latitude) : null,
    longitude: form.longitude.trim() ? Number(form.longitude) : null,
  };
  const valid = !coordinateError(form) && hasCoordinates(point);

  useEffect(() => () => { attempt.current++; }, []);

  function change(fields) {
    attempt.current++;
    setLocating(false);
    clear(noticeKey);
    update(fields);
  }

  function locate() {
    if (!navigator.geolocation) {
      notify('Browser location is unavailable. Use the map or enter coordinates.', { tone: 'warning', key: noticeKey });
      return;
    }
    const request = ++attempt.current;
    setLocating(true);
    clear(noticeKey);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== attempt.current) return;
      setLocating(false);
      if (!hasCoordinates(coords)) {
        notify('A valid location could not be found. Use the map or enter coordinates.', { tone: 'warning', key: noticeKey });
        return;
      }
      update({ latitude: String(coords.latitude), longitude: String(coords.longitude) });
      notify('Current location added to this draft. Review the pin before saving.', { key: noticeKey });
    }, ({ code }) => {
      if (request !== attempt.current) return;
      setLocating(false);
      const reason = ({ 1: 'Location permission was denied.', 3: 'Location request timed out.' })[code] ?? 'Browser location is unavailable.';
      notify(`${reason} Use the map or enter coordinates.`, { tone: 'warning', key: noticeKey });
    }, { timeout: 10000, maximumAge: 0 });
  }

  return <section aria-labelledby="cinema-location-heading" className="min-w-0 self-start space-y-3 rounded-xl border border-white/10 bg-black/15 p-4">
    <h3 id="cinema-location-heading" className="flex items-center gap-2 font-semibold text-white"><MapPin size={18} className="text-red-400" aria-hidden="true" /> Cinema Location</h3>
    <p className="text-xs text-neutral-300">Set the pin by clicking the map, dragging the marker, or entering coordinates.</p>
    <Suspense fallback={<p role="status" className="grid h-60 place-items-center rounded-xl bg-black/30 text-xs">Loading location map…</p>}>
      <CinemaMap name="Cinema location picker" latitude={valid ? point.latitude : null} longitude={valid ? point.longitude : null}
        disabled={busy} onPick={({ lat, lng }) => change({ latitude: String(Number(lat.toFixed(6))), longitude: String(Number(lng.toFixed(6))) })} />
    </Suspense>
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0 text-zinc-300">Latitude
        <input className={`${inputStyle} mt-1`} inputMode="decimal" value={form.latitude}
          onChange={(event) => change({ latitude: event.target.value })} />
      </label>
      <label className="min-w-0 text-zinc-300">Longitude
        <input className={`${inputStyle} mt-1`} inputMode="decimal" value={form.longitude}
          onChange={(event) => change({ longitude: event.target.value })} />
      </label>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={`${buttonStyle} border-red-400/35 bg-red-950/50`} disabled={locating}
        onClick={locate}><LocateFixed size={15} aria-hidden="true" /> {locating ? 'Finding your location…' : 'Use My Current Location'}</button>
      <button type="button" className={buttonStyle} disabled={!form.latitude && !form.longitude && !locating}
        onClick={() => change({ latitude: '', longitude: '' })}>Clear Location</button>
    </div>
  </section>;
}
