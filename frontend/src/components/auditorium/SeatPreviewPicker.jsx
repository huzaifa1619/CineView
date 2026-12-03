import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronUp, Lock, Search, X } from 'lucide-react';
import { CHAIR_STYLES } from './chairDesign.js';
import { availabilityFor } from './seatAvailability.js';

export default function SeatPreviewPicker({ chairs, seatId, heldSeats, liveSeatsById, onChoose }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef(null);
  const search = useRef(null);
  const pickerId = useId();
  const rows = useMemo(() => {
    const value = query.replace(/\s+/g, '').toUpperCase();
    const result = new Map();
    for (const chair of chairs) {
      if (!`${chair.rowLabel}${chair.seatNumber}`.toUpperCase().includes(value)) continue;
      if (!result.has(chair.rowLabel)) result.set(chair.rowLabel, []);
      result.get(chair.rowLabel).push(chair);
    }
    return [...result];
  }, [chairs, query]);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const dialog = trigger.current.closest('dialog');
    function dismiss(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    dialog.addEventListener('keydown', dismiss, true);
    search.current.focus();
    return () => dialog.removeEventListener('keydown', dismiss, true);
  }, [open, close]);

  function handleKeys(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = [...event.currentTarget.querySelectorAll('[data-preview-seat]')];
      const current = items.indexOf(event.target);
      const next = event.key === 'ArrowDown' ? items[current + 1] : items[current === -1 ? items.length - 1 : current - 1];
      event.preventDefault();
      (next ?? search.current)?.focus();
    }
  }

  return <>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? pickerId : undefined}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-500/45 bg-red-950/75 px-2.5 font-semibold text-red-50 hover:bg-red-900"
      onClick={() => { setQuery(''); setOpen((previous) => !previous); }}>
      Preview a seat <ChevronUp size={14} aria-hidden="true" className={open ? 'rotate-180' : ''} />
    </button>
    {open && <section id={pickerId} aria-label="Choose a seat to preview" onKeyDown={handleKeys}
      className="absolute inset-x-2 bottom-full mb-2 rounded-xl border border-white/15 bg-[#19151d] p-3 shadow-2xl sm:left-auto sm:right-0 sm:w-80">
      <label className="mb-2 flex items-center gap-2 rounded-lg border border-white/20 bg-[#100e13] px-2.5 text-neutral-300 focus-within:border-red-400">
        <Search size={15} aria-hidden="true" />
        <input ref={search} type="search" value={query} aria-label="Search seat identifier" placeholder="Search seats, e.g. A7"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.closest('section').querySelector('[data-preview-seat]')?.click();
          }}
          className="min-h-10 w-full bg-transparent text-base text-white outline-none placeholder:text-neutral-400 sm:text-sm" />
      </label>
      <div className="max-h-[min(48dvh,19rem)] space-y-3 overflow-y-auto overscroll-contain pr-1">
        {rows.length === 0 && <p role="status" className="p-2 text-neutral-300">No seats match your search.</p>}
        {rows.map(([row, rowChairs]) => <div key={row} role="group" aria-label={`Row ${row}`}>
          <p className="mb-1 px-1 text-xs font-semibold text-neutral-300">Row {row}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {rowChairs.map((chair) => {
              const label = `${chair.rowLabel}${chair.seatNumber}`;
              const category = CHAIR_STYLES[chair.category] ?? CHAIR_STYLES.standard;
              const held = heldSeats.has(chair.id);
              const live = liveSeatsById.get(chair.id);
              const availability = availabilityFor(live);
              return <button key={chair.id} type="button" data-preview-seat={label} aria-current={seatId === chair.id ? 'true' : undefined}
                aria-label={`${label}, ${chair.categoryName ?? category.label}, ${availability.label}`}
                className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-md border px-1 text-sm text-white focus-visible:outline focus-visible:outline-red-300 ${seatId === chair.id ? 'border-red-400 bg-[#641823]' : 'border-white/10 bg-white/5 hover:bg-white/15'}`}
                onClick={() => { onChoose(chair.id); close(); }}>
                <span className="size-2 rounded-full" style={{ backgroundColor: category.color }} aria-hidden="true" />{label}
                {held && <Check size={12} aria-hidden="true" className="text-red-300" />}
                {live?.status === 'locked' && <Lock size={12} aria-hidden="true" className="text-amber-300" />}
                {(live?.status === 'booked' || !live) && <X size={12} aria-hidden="true" className="text-neutral-400" />}
              </button>;
            })}
          </div>
        </div>)}
      </div>
    </section>}
  </>;
}
