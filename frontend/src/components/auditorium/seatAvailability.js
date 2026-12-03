export const SEAT_AVAILABILITY = {
  available: { label: 'Available', accent: '#b2b0bf', dot: '#b2b0bf' },
  mine: { label: 'In your hold', accent: '#f12245', dot: '#ff4967' },
  locked: { label: 'Held by another customer', accent: '#b57532', dot: '#e9a34f' },
  booked: { label: 'Booked', accent: '#55586e', dot: '#888ca6' },
  unavailable: { label: 'Unavailable', accent: '#55586e', dot: '#888ca6' },
};

export function availabilityFor(seat) {
  return SEAT_AVAILABILITY[seat?.status] ?? SEAT_AVAILABILITY.unavailable;
}
