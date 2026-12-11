import { Fragment, useRef } from 'react';

function selectionState(seats, selected) {
  const count = seats.filter(({ id }) => selected.has(id)).length;
  if (count === 0) return false;
  return count === seats.length ? true : 'mixed';
}

export default function HallSeatGrid({ seats, columns, selected, setSelected, selectMode, onPaint, disabled }) {
  const drag = useRef(null);
  const suppressClick = useRef(false);
  const rows = new Map();
  const byColumn = new Map();
  const byId = new Map();
  for (const seat of seats) {
    if (!rows.has(seat.rowLabel)) rows.set(seat.rowLabel, []);
    if (!byColumn.has(seat.seatNumber)) byColumn.set(seat.seatNumber, []);
    rows.get(seat.rowLabel).push(seat);
    byColumn.get(seat.seatNumber).push(seat);
    byId.set(String(seat.id), seat);
  }

  function toggleGroup(group) {
    setSelected((previous) => {
      const next = new Set(previous);
      const remove = group.every(({ id }) => next.has(id));
      for (const { id } of group) {
        if (remove) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function start(event, seat) {
    suppressClick.current = false;
    if (disabled || event.button !== 0 || event.pointerType === 'touch') return;
    drag.current = {
      pointer: event.pointerId,
      start: seat,
      x: event.clientX,
      y: event.clientY,
      base: event.ctrlKey || event.metaKey ? selected : [],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const gesture = drag.current;
    if (disabled || gesture?.pointer !== event.pointerId) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-hall-seat]');
    const end = byId.get(target?.dataset.hallSeat);
    if (!end || end === gesture.end || (!gesture.end && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 5)) return;
    gesture.end = end;
    suppressClick.current = true;
    const [firstRow, lastRow] = [gesture.start.rowLabel, end.rowLabel].sort();
    const firstCol = Math.min(gesture.start.seatNumber, end.seatNumber);
    const lastCol = Math.max(gesture.start.seatNumber, end.seatNumber);
    setSelected(new Set([...gesture.base, ...seats.filter((seat) => seat.rowLabel >= firstRow && seat.rowLabel <= lastRow &&
      seat.seatNumber >= firstCol && seat.seatNumber <= lastCol).map(({ id }) => id)]));
  }

  function end(event) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }

  function click(event, seat) {
    if (event.detail > 0 && suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (event.ctrlKey || event.metaKey || (selectMode && event.detail === 0)) toggleGroup([seat]);
    else if (selectMode) setSelected(new Set([seat.id]));
    else onPaint(seat);
  }

  return <div className="rounded-xl border border-white/10 bg-black/25 p-3">
    <div className="admin-seat-screen">SCREEN</div>
    <div className="admin-seat-grid-scroll" tabIndex={0} role="region" aria-label="Seating grid"
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <div className="admin-seat-grid" style={{ gridTemplateColumns: `1.6rem repeat(${columns}, 2.1rem)` }}>
        <span aria-hidden="true" />
        {Array.from({ length: columns }, (_, index) => {
          const column = index + 1;
          const group = byColumn.get(column) ?? [];
          return <button key={column} type="button" className="admin-seat-label" disabled={disabled || !group.length}
            aria-label={`Select column ${column}`} aria-pressed={selectionState(group, selected)}
            onClick={() => toggleGroup(group)}>{column}</button>;
        })}
        {[...rows].map(([label, row]) => <Fragment key={label}>
          <button type="button" className="admin-seat-label col-start-1" disabled={disabled}
            aria-label={`Select row ${label}`} aria-pressed={selectionState(row, selected)}
            onClick={() => toggleGroup(row)}>{label}</button>
          {row.map((seat) => <button key={seat.id} type="button" disabled={disabled} data-hall-seat={seat.id}
            onPointerDown={(event) => start(event, seat)} onClick={(event) => click(event, seat)}
            aria-pressed={!disabled && selected.has(seat.id)}
            aria-label={seat.rowLabel + seat.seatNumber + ', ' + (seat.isAisle ? 'Aisle' : seat.categoryName + (seat.isActive ? ' available' : ' unavailable'))}
            className={'admin-seat-chip h-8 rounded-md border text-xs font-semibold ' +
              (seat.isAisle ? 'border-dashed border-white/15 text-zinc-400' : !seat.isActive ? 'border-zinc-600 bg-zinc-800 text-zinc-400 line-through' : 'text-white hover:brightness-125')}
            style={{ gridColumn: seat.seatNumber + 1, ...(seat.isActive && !seat.isAisle ? { backgroundColor: seat.colorHex + '40', borderColor: seat.colorHex } : {}) }}>
            {seat.isAisle ? '·' : seat.rowLabel + seat.seatNumber}
          </button>)}
        </Fragment>)}
      </div>
    </div>
  </div>;
}
