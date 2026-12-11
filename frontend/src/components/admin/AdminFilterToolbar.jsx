import { useId, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { AdminSearch, control, primary, secondary } from './AdminWorkspace';

export default function AdminFilterToolbar({
  search, setSearch, searchLabel, placeholder, applied, defaults, sortOptions, sortLabel = 'Sort',
  onSort, onApply, onClear, children, quickFilters,
}) {
  const panelId = useId();
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState({});
  const keys = Object.keys(defaults);
  const values = Object.fromEntries(keys.map((key) => [key, applied[key]]));
  const draft = { ...values, ...edits };
  const count = keys.filter((key) => values[key] !== defaults[key]).length;
  const draftCount = keys.filter((key) => draft[key] !== defaults[key]).length;
  const dirty = keys.some((key) => draft[key] !== values[key]);
  const canClear = Boolean(count || search || applied.sort !== sortOptions[0][0]);

  function close() {
    setOpen(false);
    setEdits({});
    trigger.current?.focus({ preventScroll: true });
  }

  return <section aria-label="Filter toolbar" className="admin-surface mb-5 min-w-0 p-3">
    <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
      <div className="min-w-0 grow basis-full sm:basis-64">
        <AdminSearch label={searchLabel} placeholder={placeholder} value={search} onChange={setSearch} />
      </div>
      {quickFilters}
      <button ref={trigger} type="button" className={`${secondary} h-10 py-0`} aria-expanded={open} aria-controls={panelId}
        onClick={() => open ? close() : setOpen(true)}>
        <SlidersHorizontal size={16} aria-hidden="true" /> Filters
        {count > 0 && <span className="rounded-full bg-red-950 px-2 text-xs text-red-200">{count}<span className="sr-only"> active</span></span>}
      </button>
      <label className="min-w-0">
        <span className="sr-only">{sortLabel}</span>
        <select className={`${control} h-10 max-w-full py-0`} value={applied.sort} onChange={(event) => onSort(event.target.value)}>
          {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {canClear && <button type="button" className="h-10 rounded-lg px-2 text-xs text-zinc-300 hover:bg-white/10" onClick={() => { onClear(); close(); }}>Clear filters</button>}
    </div>
    <div id={panelId} inert={open ? undefined : ''} aria-hidden={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="min-h-0 overflow-hidden">
        <div className="mt-3 border-t border-white/10 px-1 pb-1 pt-3">
          <div className="admin-filter-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {children(draft, (change) => setEdits((current) => ({ ...current, ...change })))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">{dirty ? `${draftCount} selected · Apply to update results` : `${count} active ${count === 1 ? 'filter' : 'filters'}`}</p>
            <div className="flex gap-2">
              <button type="button" className="rounded-lg px-3 text-xs text-zinc-300 hover:bg-white/10" onClick={() => setEdits(defaults)}>Clear All</button>
              <button type="button" className={`${primary} h-9 px-3 py-0 text-xs`} onClick={() => { onApply(draft); close(); }}>Apply Filters</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}
