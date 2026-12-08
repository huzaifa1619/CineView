const occupancyNumber = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 1 });

export function formatOccupancy(rate, capacity) {
  return rate == null || capacity === 0 ? '—' : `${occupancyNumber.format(rate)}%`;
}

export function formatDuration(minutes) {
  if (!Number.isFinite(Number(minutes)) || Number(minutes) <= 0) return '—';
  const total = Number(minutes);
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatReleaseDate(dateValue) {
  if (!dateValue) return 'TBA';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'TBA';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getReleaseYear(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  return String(date.getUTCFullYear());
}

/**
 * Generates seven days in Pakistan time, starting at a requested date outside the default week.
 */
export function getPakistan7DayRange(startDate) {
  const days = [];
  const now = Date.now();
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const daySix = new Date(now + 6 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const requested = /^\d{4}-\d{2}-\d{2}$/.test(startDate ?? '') ? Date.parse(`${startDate}T12:00:00+05:00`) : NaN;
  const start = startDate > daySix && Number.isFinite(requested) &&
    new Date(requested).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }) === startDate ? requested : now;
  for (let i = 0; i < 7; i += 1) {
    const target = new Date(start + i * 86400000);
    const pktDateStr = target.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    const dayLabel = target.toLocaleDateString('en-US', {
      weekday: 'short',
      timeZone: 'Asia/Karachi',
    });
    const dateLabel = target.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Karachi',
    });
    days.push({
      dateStr: pktDateStr,
      dayLabel,
      dateLabel,
      isToday: pktDateStr === today,
    });
  }
  return days;
}

export function formatShowtimeTime(isoValue) {
  if (!isoValue) return '—';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  });
}

export function formatShowtimeDate(isoValue) {
  if (!isoValue) return '—';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

export function formatPkr(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'PKR —';
  return `PKR ${num.toLocaleString('en-PK')}`;
}
