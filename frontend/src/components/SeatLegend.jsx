import { CinemaChairSvg } from './SeatMap';

const CATEGORY_TEXT_COLORS = {
  standard: '#E2E8F0',
  premium: '#FBBF24',
  vip: '#C4B5FD',
};

export default function SeatLegend({ categories = [] }) {
  return (
    <div
      className="rounded-xl px-4 py-3.5 border flex flex-wrap items-center justify-center gap-x-6 gap-y-3"
      style={{
        background: 'rgba(255, 255, 255, 0.025)',
        borderColor: 'rgba(255, 255, 255, 0.08)',
      }}
      aria-label="Seat Categories and Status Legend"
    >
      {/* Category tiers with visible PKR prices */}
      {categories.map((cat) => {
        const textColor = CATEGORY_TEXT_COLORS[cat.slug] || '#E5E7EB';
        return (
          <div key={cat.id} className="flex items-center gap-2">
            <CinemaChairSvg variant={cat.slug} className="w-7 h-6 flex-shrink-0" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs font-semibold text-white">{cat.name}</span>
              {cat.price != null && (
                <span className="text-xs font-bold" style={{ color: textColor }}>
                  PKR {Number(cat.price).toLocaleString()}
                </span>
              )}
            </div>
          </div>
        );
      })}

      <span className="hidden sm:inline-block w-px h-5 bg-white/10" aria-hidden="true" />

      {/* Seat states */}
      <div className="flex items-center gap-2">
        <CinemaChairSvg variant="selected" className="w-7 h-6 flex-shrink-0" />
        <span className="text-xs font-medium text-neutral-200">Selected</span>
      </div>

      <div className="flex items-center gap-2">
        <CinemaChairSvg variant="booked" showBookedCross className="w-7 h-6 flex-shrink-0" />
        <span className="text-xs font-medium text-neutral-400">Booked</span>
      </div>

      <div className="flex items-center gap-2">
        <CinemaChairSvg variant="locked" showLock className="w-7 h-6 flex-shrink-0" />
        <span className="text-xs font-medium text-neutral-400">Locked</span>
      </div>
    </div>
  );
}
