import { formatOccupancy } from '../../utils/formatters';
import { useId, useState } from 'react';

export function MiniSparkline({ color = '#E50914', points = [] }) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(max - min, 1);
  const coords = points.map((p, i) => {
    const x = (i / Math.max(points.length - 1, 1)) * 72;
    const y = 26 - ((p - min) / span) * 20;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg viewBox="0 0 72 30" className="hidden 2xl:block w-14 h-7 shrink-0 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

export function TrendAreaChart({ data = [], valueKey = 'revenue', formatValue = (v) => v, labelSize = 13 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const gradientId = useId();

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-zinc-500">
        No trend data available for this period.
      </div>
    );
  }

  const values = data.map((d) => Number(d[valueKey]) || 0);
  const maxVal = Math.max(4, Math.ceil(Math.max(...values) / 4) * 4);
  const minVal = Math.min(0, Math.floor(Math.min(...values) / 4) * 4);
  const width = 680;
  const height = 220;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const yFor = (value) => padT + chartH - ((value - minVal) / (maxVal - minVal)) * chartH;

  const pts = data.map((d, i) => {
    const x = padL + (i / Math.max(data.length - 1, 1)) * chartW;
    const y = yFor(values[i]);
    return { x, y, ...d };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const baseline = yFor(0).toFixed(1);
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${baseline} L ${pts[0].x.toFixed(1)} ${baseline} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStep = Math.max(1, Math.ceil(data.length / 8));

  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="relative w-full" tabIndex={0} role="group" aria-label={`${valueKey} trend. Use left and right arrow keys to inspect dates.`}
      onBlur={() => setHoverIdx(null)} onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        setHoverIdx((point) => Math.max(0, Math.min(data.length - 1, (point ?? -1) + (event.key === 'ArrowRight' ? 1 : -1))));
      }}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-h-36 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E50914" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#E50914" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((t) => {
          const y = padT + chartH - t * chartH;
          const labelVal = Math.round(minVal + (maxVal - minVal) * t);
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-zinc-400"
                fontSize={labelSize}
              >
                {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(labelVal >= 10000 ? 0 : 1)}K` : labelVal}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke="#E50914" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {pts.map((p, idx) => (
          <g key={p.date || idx}>
            {idx % labelStep === 0 && (
              <text
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-zinc-400"
                fontSize={labelSize}
              >
                {p.label}
              </text>
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 5 : data.length > 90 ? 1 : 2.5}
              fill={hoverIdx === idx ? '#FFFFFF' : '#E50914'}
              stroke="#E50914"
              strokeWidth="2"
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onPointerDown={() => setHoverIdx(idx)}
            />
          </g>
        ))}

        {hovered && (
          <line
            x1={hovered.x}
            x2={hovered.x}
            y1={padT}
            y2={padT + chartH}
            stroke="rgba(255,255,255,0.2)"
            strokeDasharray="3 3"
          />
        )}
      </svg>

      {hovered && (
        <div role="status"
          className="pointer-events-none absolute top-2 right-3 px-3 py-1.5 rounded-lg text-xs border border-white/10"
          style={{ background: 'rgba(18, 18, 24, 0.96)' }}
        >
          <div className="text-zinc-400">{hovered.label}</div>
          <div className="font-semibold text-white">{formatValue(hovered[valueKey])}</div>
        </div>
      )}
      {!values.some((value) => value !== 0) && <p className="text-center text-xs text-zinc-400">No {valueKey} activity in this period.</p>}
    </div>
  );
}

export function DonutChart({ segments = [], centerValue = '0', centerLabel = 'Total' }) {
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center justify-center gap-6 flex-wrap">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="14" />
          {total > 0 &&
            segments.map((seg) => {
              const val = Number(seg.value) || 0;
              const dash = (val / total) * c;
              const dashOffset = -offset;
              offset += dash;
              return (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-bold text-white leading-tight">{centerValue}</span>
          <span className="text-[11px] text-zinc-400">{centerLabel}</span>
        </div>
      </div>

      <div className="space-y-2.5 min-w-[130px]">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round(((Number(seg.value) || 0) / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: seg.color }} />
                <span className="text-zinc-300">{seg.label}</span>
              </div>
              <span className="font-semibold text-white">
                {seg.value} <span className="text-zinc-500 font-normal">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HallOccupancyBarChart({ items = [] }) {
  if (!items || items.length === 0) {
    return <div className="h-44 flex items-center justify-center text-xs text-zinc-500">No hall occupancy data.</div>;
  }

  return (
    <div className="h-44 flex items-end justify-between gap-2 pt-5">
      {items.slice(0, 6).map((h) => {
        const occupancy = Number(h.occupancy) || 0;
        const barHeight = Math.min(100, Math.max(0, occupancy));
        const label = formatOccupancy(occupancy, h.totalSeats);
        return (
          <div key={h.id || h.hallName} tabIndex={0} className="group relative flex-1 flex flex-col items-center gap-1.5 min-w-0" aria-label={`${h.cinemaName}, ${h.hallName}, ${h.totalSeats ? `${label} occupied` : 'no capacity recorded'}`}>
            <span className="text-[11px] font-semibold text-zinc-200">{label}</span>
            <div className="w-full max-w-[36px] h-28 rounded-t-lg bg-white/[0.04] flex items-end overflow-hidden">
              <div
                className="w-full rounded-t-lg transition-all duration-300"
                style={{
                  height: `${barHeight}%`,
                  background: 'linear-gradient(180deg, #FF2430 0%, #8E0810 100%)',
                }}
              />
            </div>
            <span className="text-[10px] text-zinc-400 truncate max-w-full text-center" title={`${h.cinemaName} • ${h.hallName}`}>
              {h.hallName?.replace(/\s*\(.*?\)/g, '')}
            </span>
            <span className="pointer-events-none absolute bottom-full z-10 hidden w-36 max-w-[35vw] rounded-lg border border-white/15 bg-[#191519] p-2 text-xs shadow-xl group-hover:block group-focus:block">{h.cinemaName} · {h.hallName}<br />{h.bookedSeats} of {h.totalSeats} seats booked</span>
          </div>
        );
      })}
    </div>
  );
}
