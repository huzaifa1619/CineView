import { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';

export default function ReservationCountdown({ expiresAt, onExpired }) {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const diff = Math.floor((new Date(expiresAt) - Date.now()) / 1000);
    return Math.max(0, diff);
  });

  useEffect(() => {
    if (!expiresAt) return;

    const tick = () => {
      const diff = Math.floor((new Date(expiresAt) - Date.now()) / 1000);
      const remaining = Math.max(0, diff);
      setSecondsLeft(remaining);
      if (remaining === 0 && onExpired) onExpired();
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpired]);

  const mins = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
  const secs = (secondsLeft % 60).toString().padStart(2, '0');
  const isUrgent = secondsLeft <= 60;

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 rounded-xl border"
      style={{
        background: isUrgent ? 'rgba(229, 9, 20, 0.15)' : 'rgba(229, 9, 20, 0.08)',
        borderColor: '#E50914',
      }}
    >
      <Lock size={14} style={{ color: '#E50914' }} />
      <span className="text-xs font-medium" style={{ color: '#A3A3A3' }}>
        Seat Hold Expires In
      </span>
      <span
        className="text-sm font-black tabular-nums"
        style={{ color: '#E50914', minWidth: '2.8rem', textAlign: 'center' }}
      >
        {mins}:{secs}
      </span>
    </div>
  );
}
