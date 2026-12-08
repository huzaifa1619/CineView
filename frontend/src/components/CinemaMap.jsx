import { useEffect, useMemo, useRef, useState } from 'react';
import { divIcon } from 'leaflet';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import './CinemaMap.css';

const pin = divIcon({
  className: 'cv-cinema-map-pin',
  iconSize: [26, 32],
  iconAnchor: [13, 30],
});
const tileUrl = import.meta.env.VITE_CINEMA_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const attribution = import.meta.env.VITE_CINEMA_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function LocationPicker({ latitude, longitude, onPick, disabled }) {
  const map = useMapEvents({
    click(event) { if (!disabled) onPick(event.latlng.wrap()); },
  });
  useEffect(() => {
    if (latitude == null || longitude == null || map.getBounds().contains([latitude, longitude])) return;
    const timer = setTimeout(() => map.setView([latitude, longitude], Math.max(map.getZoom(), 13)), 300);
    return () => clearTimeout(timer);
  }, [map, latitude, longitude]);
  return null;
}

export default function CinemaMap({ latitude, longitude, name, onPick, disabled = false }) {
  const loaded = useRef(false);
  const [unavailable, setUnavailable] = useState(false);
  const touch = matchMedia('(pointer: coarse)').matches;
  const hasPoint = latitude != null && longitude != null;
  const center = hasPoint ? [latitude, longitude] : [30.4, 70.5];
  const eventHandlers = useMemo(() => ({
    loading: () => { loaded.current = false; },
    tileload: () => { loaded.current = true; setUnavailable(false); },
    load: () => { setUnavailable(!loaded.current); },
  }), []);

  return <div className="relative isolate overflow-hidden rounded-xl" role="region" aria-label={`Map showing ${name}`}>
    <MapContainer center={center} zoom={hasPoint ? 15 : 5} minZoom={2} maxZoom={19} scrollWheelZoom={false} dragging={!touch}
      className="cv-cinema-map h-60 w-full">
      <TileLayer url={tileUrl} attribution={attribution} eventHandlers={eventHandlers}
        referrerPolicy="strict-origin-when-cross-origin" detectRetina={false} />
      {onPick && <LocationPicker latitude={latitude} longitude={longitude} onPick={onPick} disabled={disabled} />}
      {hasPoint && <Marker icon={pin} position={center} title={name} alt={name} draggable={Boolean(onPick) && !disabled}
        eventHandlers={onPick ? { dragend: (event) => { if (!disabled) onPick(event.target.getLatLng().wrap()); } } : undefined} />}
    </MapContainer>
    {unavailable && <p role="status" className="pointer-events-none absolute inset-x-10 top-2 z-[450] rounded-lg bg-[#171318]/95 p-2 text-center text-xs text-white">
      {onPick ? 'Map tiles are unavailable. Enter coordinates below.' : 'Map tiles are unavailable. Directions still work.'}
    </p>}
  </div>;
}
