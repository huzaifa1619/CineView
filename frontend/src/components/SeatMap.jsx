import { useId, useState } from 'react';
import { Lock } from 'lucide-react';

const PALETTES = {
  standard: {
    top: '#8492A6',
    mid: '#5B6779',
    bot: '#3E4756',
    seatTop: '#4A5568',
    seatBot: '#2D3748',
    arm: '#475569',
    rim: 'rgba(226, 232, 240, 0.35)',
    text: '#F8FAFC',
    glow: 'rgba(148, 163, 184, 0.35)',
  },
  premium: {
    top: '#F59E0B',
    mid: '#C97A16',
    bot: '#8A4F0B',
    seatTop: '#A8620E',
    seatBot: '#6B3B06',
    arm: '#92540A',
    rim: 'rgba(253, 224, 71, 0.42)',
    text: '#FFFBEB',
    glow: 'rgba(245, 158, 11, 0.4)',
  },
  vip: {
    top: '#A78BFA',
    mid: '#7C3AED',
    bot: '#5222A8',
    seatTop: '#6328C7',
    seatBot: '#3E1684',
    arm: '#5B21B6',
    rim: 'rgba(221, 214, 254, 0.42)',
    text: '#F5F3FF',
    glow: 'rgba(139, 92, 246, 0.45)',
  },
  selected: {
    top: '#FF4D58',
    mid: '#E50914',
    bot: '#9E060E',
    seatTop: '#C40812',
    seatBot: '#7F040B',
    arm: '#B91C1C',
    rim: 'rgba(254, 202, 202, 0.55)',
    text: '#FFFFFF',
    glow: 'rgba(229, 9, 20, 0.7)',
  },
  booked: {
    top: '#26272B',
    mid: '#1E1F23',
    bot: '#151619',
    seatTop: '#1A1B1E',
    seatBot: '#121316',
    arm: '#1B1C20',
    rim: 'rgba(255, 255, 255, 0.05)',
    text: '#4B5563',
    glow: 'none',
  },
  locked: {
    top: '#322E3B',
    mid: '#26222E',
    bot: '#1B1822',
    seatTop: '#211E28',
    seatBot: '#16141B',
    arm: '#24202C',
    rim: 'rgba(255, 255, 255, 0.08)',
    text: '#9CA3AF',
    glow: 'none',
  },
};

export function CinemaChairSvg({
  variant = 'standard',
  seatNumber = '',
  className = 'w-9 h-8 sm:w-11 sm:h-10',
  showLock = false,
  showBookedCross = false,
}) {
  const uid = useId().replace(/:/g, '');
  const p = PALETTES[variant] || PALETTES.standard;
  const backGradId = `cb-${uid}`;
  const seatGradId = `cs-${uid}`;

  return (
    <svg
      viewBox="0 0 44 40"
      className={className}
      aria-hidden="true"
      style={{
        filter:
          variant === 'selected'
            ? `drop-shadow(0 0 8px ${p.glow}) drop-shadow(0 3px 3px rgba(0,0,0,0.65))`
            : 'drop-shadow(0 3px 3px rgba(0,0,0,0.55))',
      }}
    >
      <defs>
        <linearGradient id={backGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.top} />
          <stop offset="55%" stopColor={p.mid} />
          <stop offset="100%" stopColor={p.bot} />
        </linearGradient>
        <linearGradient id={seatGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.seatTop} />
          <stop offset="100%" stopColor={p.seatBot} />
        </linearGradient>
      </defs>

      {/* Floor shadow */}
      <ellipse cx="22" cy="37.5" rx="16.5" ry="2.2" fill="rgba(0,0,0,0.55)" />

      {/* Left & Right Armrests */}
      <rect x="2.5" y="13" width="5.5" height="20" rx="2.75" fill={p.arm} stroke={p.rim} strokeWidth="0.6" />
      <rect x="36" y="13" width="5.5" height="20" rx="2.75" fill={p.arm} stroke={p.rim} strokeWidth="0.6" />

      {/* Cushioned Backrest */}
      <rect
        x="7"
        y="3.5"
        width="30"
        height="22.5"
        rx="6"
        fill={`url(#${backGradId})`}
        stroke={p.rim}
        strokeWidth="0.8"
      />
      {/* Top cushion highlight seam */}
      <line x1="11" y1="6.5" x2="33" y2="6.5" stroke={p.rim} strokeWidth="1" strokeLinecap="round" />

      {/* Cushioned Seat Base */}
      <rect
        x="6.5"
        y="24.5"
        width="31"
        height="10.5"
        rx="4"
        fill={`url(#${seatGradId})`}
        stroke={p.rim}
        strokeWidth="0.7"
      />
      {/* Front cushion edge */}
      <line x1="10" y1="33" x2="34" y2="33" stroke="rgba(0,0,0,0.4)" strokeWidth="1.2" strokeLinecap="round" />

      {/* Seat Number / Status */}
      {showBookedCross ? (
        <g stroke="#4B5563" strokeWidth="1.8" strokeLinecap="round">
          <line x1="18" y1="11.5" x2="26" y2="19.5" />
          <line x1="26" y1="11.5" x2="18" y2="19.5" />
        </g>
      ) : showLock ? (
        <g transform="translate(15.5, 9.5)" fill="none" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1.5" y="5.5" width="10" height="7" rx="1.5" fill="rgba(17,24,39,0.55)" />
          <path d="M3.5 5.5V4a3 3 0 0 1 6 0v1.5" />
        </g>
      ) : seatNumber !== '' ? (
        <text
          x="22"
          y="18"
          textAnchor="middle"
          fill={p.text}
          fontSize="11"
          fontWeight="700"
          fontFamily="Inter, system-ui, sans-serif"
          style={{ userSelect: 'none' }}
        >
          {seatNumber}
        </text>
      ) : null}
    </svg>
  );
}

function SeatButton({ seat, isSelected, onClick, onHover }) {
  const { status, category, seatNumber } = seat;
  const selectable = status === 'available' || status === 'mine';

  let variant = category?.slug || 'standard';
  if (status === 'booked') variant = 'booked';
  else if (status === 'locked') variant = 'locked';
  else if (isSelected || status === 'mine') variant = 'selected';

  const priceText = seat.price != null ? `PKR ${Number(seat.price).toLocaleString()}` : '';
  const tooltipText =
    status === 'booked'
      ? `Seat ${seat.rowLabel}${seatNumber} • Booked`
      : status === 'locked'
      ? `Seat ${seat.rowLabel}${seatNumber} • Held by another user`
      : `Seat ${seat.rowLabel}${seatNumber} • ${category.name}${priceText ? ` • ${priceText}` : ''}`;

  return (
    <button
      type="button"
      disabled={!selectable}
      onClick={() => selectable && onClick(seat)}
      onMouseEnter={() => onHover(seat)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(seat)}
      onBlur={() => onHover(null)}
      title={tooltipText}
      aria-label={`Seat ${seat.rowLabel}${seatNumber} ${category.name} ${status}`}
      className={`group relative flex items-center justify-center rounded-lg p-0.5 transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] ${
        selectable
          ? 'cursor-pointer hover:-translate-y-0.5 hover:scale-105 hover:brightness-110 active:scale-95'
          : 'cursor-not-allowed opacity-85'
      }`}
    >
      <CinemaChairSvg
        variant={variant}
        seatNumber={seatNumber}
        showLock={status === 'locked'}
        showBookedCross={status === 'booked'}
      />
    </button>
  );
}

export default function SeatMap({ seats, selectedSeatIds, onSeatClick }) {
  const [hoveredSeat, setHoveredSeat] = useState(null);

  if (!seats || seats.length === 0) return null;

  // Group seats by row
  const rowMap = new Map();
  for (const seat of seats) {
    if (!rowMap.has(seat.rowLabel)) rowMap.set(seat.rowLabel, []);
    rowMap.get(seat.rowLabel).push(seat);
  }
  for (const [, rowSeats] of rowMap) {
    rowSeats.sort((a, b) => a.seatNumber - b.seatNumber);
  }
  const rows = Array.from(rowMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  const maxRowCols = Math.max(...rows.map(([, r]) => r.length), 10);
  const aisleAfter = Math.ceil(maxRowCols / 2);

  return (
    <div className="w-full">
      {/* Curved Silver-White Cinema Screen */}
      <div className="flex flex-col items-center mb-5 px-4">
        <div className="w-full max-w-2xl relative">
          <svg viewBox="0 0 600 72" className="w-full h-14 sm:h-16 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="cvScreenEdge" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
                <stop offset="20%" stopColor="#E2E8F0" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="80%" stopColor="#E2E8F0" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id="cvScreenBeam" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.16" />
                <stop offset="60%" stopColor="#94A3B8" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Ambient projection cone under screen */}
            <path
              d="M 24 22 Q 300 -4 576 22 L 540 68 Q 300 46 60 68 Z"
              fill="url(#cvScreenBeam)"
            />

            {/* Curved illuminated screen edge */}
            <path
              d="M 20 22 Q 300 -6 580 22"
              fill="none"
              stroke="url(#cvScreenEdge)"
              strokeWidth="5.5"
              strokeLinecap="round"
              style={{ filter: 'drop-shadow(0 2px 10px rgba(226, 232, 240, 0.35))' }}
            />
          </svg>
          <div className="text-center -mt-7 pb-2">
            <span className="text-[11px] sm:text-xs font-semibold tracking-[0.55em] text-neutral-400 select-none">
              SCREEN
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Hover Status Pill (fixed height so polling never shifts layout) */}
      <div className="h-7 mb-2 flex items-center justify-center">
        {hoveredSeat ? (
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border"
            style={{
              background: 'rgba(24, 24, 28, 0.92)',
              borderColor: 'rgba(255, 255, 255, 0.14)',
              color: '#F3F4F6',
            }}
          >
            <span className="font-bold text-white">
              Seat {hoveredSeat.rowLabel}{hoveredSeat.seatNumber}
            </span>
            <span className="text-neutral-500">&bull;</span>
            <span style={{ color: hoveredSeat.category?.color || '#E5E7EB' }}>
              {hoveredSeat.category?.name}
            </span>
            {hoveredSeat.price != null && (
              <>
                <span className="text-neutral-500">&bull;</span>
                <span className="font-semibold text-white">
                  PKR {Number(hoveredSeat.price).toLocaleString()}
                </span>
              </>
            )}
            {hoveredSeat.status === 'booked' && (
              <span className="text-neutral-400">(Booked)</span>
            )}
            {hoveredSeat.status === 'locked' && (
              <span className="inline-flex items-center gap-1 text-neutral-400">
                <Lock size={10} /> Held
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-neutral-500">
            Hover or tap a seat to view category and price
          </span>
        )}
      </div>

      {/* Auditorium Seating Rows */}
      <div className="w-full overflow-x-auto pb-2">
        <div className="min-w-max mx-auto flex flex-col items-center gap-2 px-2">
          {rows.map(([rowLabel, rowSeats], rowIdx) => {
            const prevRowCategory =
              rowIdx > 0 ? rows[rowIdx - 1][1][0]?.category?.slug : null;
            const currRowCategory = rowSeats[0]?.category?.slug;
            const isNewZone = prevRowCategory && currRowCategory !== prevRowCategory;

            return (
              <div
                key={rowLabel}
                className={`flex items-center justify-center gap-2 sm:gap-3 ${
                  isNewZone ? 'mt-2.5' : ''
                }`}
              >
                {/* Left row label */}
                <span className="text-xs sm:text-sm font-bold w-5 text-right flex-shrink-0 text-neutral-400 select-none">
                  {rowLabel}
                </span>

                {/* Seats with centered symmetrical aisle + subtle floor marker */}
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {rowSeats.map((seat, idx) => {
                    const prevSeat = rowSeats[idx - 1];
                    const showAisle =
                      prevSeat &&
                      prevSeat.seatNumber <= aisleAfter &&
                      seat.seatNumber > aisleAfter;
                    return (
                      <div key={seat.id} className="flex items-center gap-1 sm:gap-1.5">
                        {showAisle && (
                          <div
                            className="w-6 sm:w-10 flex items-center justify-center flex-shrink-0"
                            aria-hidden="true"
                          >
                            <span
                              className="w-1 h-4 rounded-full"
                              style={{
                                background: 'rgba(229, 9, 20, 0.22)',
                                boxShadow: '0 0 8px rgba(229, 9, 20, 0.25)',
                              }}
                            />
                          </div>
                        )}
                        <SeatButton
                          seat={seat}
                          isSelected={selectedSeatIds.has(seat.id)}
                          onClick={onSeatClick}
                          onHover={setHoveredSeat}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Right row label */}
                <span className="text-xs sm:text-sm font-bold w-5 text-left flex-shrink-0 text-neutral-400 select-none">
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
