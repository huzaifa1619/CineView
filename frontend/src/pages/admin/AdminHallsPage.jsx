import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Armchair, BarChart3, Building2, Grid3X3, MousePointer2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AdminEditPanel, AdminEditor, useAdminLeaveGuard } from '../../components/admin/AdminEditor';
import { AdminButton, AdminConfirm, AdminEmpty, AdminFormActions, AdminNotice, formatPkr } from '../../components/admin/AdminUi';
import { AdminField, AdminQueryState, AdminSelect, control, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { useToasts } from '../../components/Toasts';
import { isRequestUnavailable } from '../../services/api';
import HallSeatGrid from '../../components/admin/HallSeatGrid';
import { createAdminHall, deleteAdminHall, fetchAdminCinemas, fetchAdminHalls, fetchHallLayout, updateAdminHall, updateHallLayout } from '../../services/adminService';
import formats from '../../../../shared/screeningFormats.json';

const root = '/admin/cinemas/halls';
const parent = { to: '/admin/cinemas', label: 'Cinemas' };
const types = ['Standard', 'IMAX', 'Dolby Atmos', 'VIP'];
const locationOf = (cinema, hall) => root + '?cinema=' + cinema + '&hall=' + hall;
const fieldsFor = (hall, cinema) => ({
  cinemaId: String(hall?.cinemaId ?? cinema ?? ''), name: hall?.name ?? '',
  totalRows: hall?.totalRows ?? 8, totalCols: hall?.totalCols ?? 12,
  hallType: hall?.hallType ?? 'Standard', supportedFormats: hall?.supportedFormats ?? ['2D'], isActive: hall?.isActive ?? true,
});
const gridFor = (layout) => ({
  rows: String(layout.hall.totalRows), cols: String(layout.hall.totalCols),
  aisles: Array.from({ length: layout.hall.totalCols }, (_, index) => index + 1)
    .filter((column) => layout.seats.filter((seat) => seat.isAisle && seat.seatNumber === column).length === layout.hall.totalRows)
    .join(', '),
});

async function loadVenues() {
  const [{ cinemas }, { halls }] = await Promise.all([fetchAdminCinemas(), fetchAdminHalls()]);
  return { cinemas, halls };
}

function HallFields({ form, update, cinemas, creating, savedFormats = [] }) {
  const choices = [...new Set([...formats, ...savedFormats])];
  const updateFormat = (format) => update({
    supportedFormats: form.supportedFormats.includes(format)
      ? form.supportedFormats.filter((value) => value !== format) : [...form.supportedFormats, format],
  });
  return <div className="grid gap-3">
    <AdminSelect id="hall-cinema" label="Cinema *" required value={form.cinemaId} onChange={(cinemaId) => update({ cinemaId })}
      options={ [['', 'Select a cinema'], ...cinemas.filter((item) => item.isActive || String(item.id) === form.cinemaId).map(({ id, name }) => [id, name])] } />
    <AdminField label="Hall Name *"><input id="hall-name" className={control} required maxLength={100}
      value={form.name} onChange={(event) => update({ name: event.target.value })} /></AdminField>
    <AdminSelect id="hall-type" label="Hall Type" value={form.hallType} onChange={(hallType) => update({ hallType })}
      options={types.map((type) => [type, type])} />
    {creating && <div className="grid grid-cols-2 gap-3">
      <AdminField label="Rows"><input id="hall-rows" type="number" min="2" max="26" required className={control}
        value={form.totalRows} onChange={(event) => update({ totalRows: event.target.value })} /></AdminField>
      <AdminField label="Seats per row"><input id="hall-cols" type="number" min="4" max="30" required className={control}
        value={form.totalCols} onChange={(event) => update({ totalCols: event.target.value })} /></AdminField>
    </div>}
    <fieldset><legend className="mb-2 text-xs text-zinc-300">Supported Screening Formats</legend>
      <div className="flex flex-wrap gap-1.5">{choices.map((format) => <button key={format} type="button"
        title={formats.includes(format) ? undefined : 'Legacy format for existing screenings'}
        aria-pressed={form.supportedFormats.includes(format)} onClick={() => updateFormat(format)}
        className="rounded-lg border border-white/15 bg-black/20 px-2.5 py-1.5 text-xs aria-pressed:border-red-400/70 aria-pressed:bg-red-950">{format}</button>)}</div>
    </fieldset>
    <label className="flex items-center gap-2"><input type="checkbox" className="accent-red-600" checked={form.isActive}
      onChange={(event) => update({ isActive: event.target.checked })} /> Hall is Active</label>
  </div>;
}

function CreateHall({ cinemas, preferredCinema }) {
  const navigate = useNavigate();
  const { notify, clear } = useToasts();
  const [form, setForm] = useState(() => fieldsFor(null, preferredCinema ?? cinemas.find(({ isActive }) => isActive)?.id));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const guard = useAdminLeaveGuard(dirty, saving);

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    if (!form.supportedFormats.length) { setError('Select at least one screening format.'); return; }
    setError('');
    clear('hall-create');
    setSaving(true);
    try {
      const { hall } = await createAdminHall(form);
      guard.finish(locationOf(hall.cinemaId, hall.id), 'Hall added with its seating layout.');
    } catch (failure) {
      const message = failure.message || 'Could not add this hall.';
      if (failure.status === 400) setError(message);
      else notify(message, { tone: 'error', key: 'hall-create' });
    }
    finally { setSaving(false); }
  }

  return <form className="max-w-3xl space-y-4" onSubmit={save}>
    <AdminEditPanel title="Hall Details" icon={Building2}>
      <fieldset disabled={saving}><HallFields form={form} cinemas={cinemas} creating
        update={(changes) => { setDirty(true); setForm((current) => ({ ...current, ...changes })); }} /></fieldset>
    </AdminEditPanel>
    <div className="admin-edit-footer">{error && <AdminNotice error>{error}</AdminNotice>}
      <AdminFormActions busy={saving} label="Save Hall" onCancel={() => navigate(root)} />
    </div>
    {guard.dialog}
  </form>;
}

function HallWorkspace({ initial, currentHall, cinemas, halls, cinemaId, onSelectCinema, onSelectHall, reloadVenues }) {
  const [layout, setLayout] = useState(initial);
  const [hall, setHall] = useState(currentHall);
  const [form, setForm] = useState(() => fieldsFor(currentHall));
  const [grid, setGrid] = useState(() => gridFor(initial));
  const [edits, setEdits] = useState({});
  const [prices, setPrices] = useState(initial.categoryPrices);
  const [paint, setPaint] = useState('select');
  const [selected, setSelected] = useState(() => new Set());
  const [saving, setSaving] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [layoutError, setLayoutError] = useState('');
  const { notify, clear } = useToasts();
  const storedSeats = useMemo(() => new Map(layout.seats.map((seat) => [seat.id, seat])), [layout.seats]);
  const selectedSeats = Array.from(selected, (id) => edits[id] ?? storedSeats.get(id));
  const makeAisles = selectedSeats.some((seat) => !seat.isAisle);
  const disableSeats = selectedSeats.some((seat) => !seat.isAisle && seat.isActive);
  const selecting = paint === 'select' || selected.size > 0;
  const layoutErrorKey = `hall-layout-${hall.id}`;
  const detailsErrorKey = `hall-details-${hall.id}`;
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const hallDirty = JSON.stringify(form) !== JSON.stringify(fieldsFor(hall));
  const structural = JSON.stringify(grid) !== JSON.stringify(gridFor(layout));
  const seatChanges = Object.values(edits);
  const priceChanges = prices.filter((price) => Number(price.price) !== Number(layout.categoryPrices.find((entry) => entry.categoryId === price.categoryId)?.price));
  const layoutDirty = structural || seatChanges.length > 0 || priceChanges.length > 0;
  const guard = useAdminLeaveGuard(hallDirty || layoutDirty, Boolean(saving));
  const rows = Number(grid.rows);
  const cols = Number(grid.cols);
  const aisleCols = grid.aisles.trim() ? grid.aisles.split(',').map((value) => value.trim() ? Number(value.trim()) - 1 : -1) : [];
  const validGrid = Number.isInteger(rows) && rows >= 2 && rows <= 26 && Number.isInteger(cols) && cols >= 4 && cols <= 30
    && aisleCols.every((col) => Number.isInteger(col) && col >= 0 && col < cols);

  function reset(next = layout) {
    setGrid(gridFor(next));
    setEdits({});
    setSelected(new Set());
    setPrices(next.categoryPrices);
    setLayoutError('');
    clear(layoutErrorKey);
  }

  function stageSeats(ids, change) {
    setEdits((previous) => {
      const changed = { ...previous };
      for (const id of ids) {
        const stored = storedSeats.get(id);
        const next = change(changed[id] ?? stored);
        if (stored.categoryId === next.categoryId && stored.isAisle === next.isAisle && stored.isActive === next.isActive) delete changed[id];
        else changed[id] = next;
      }
      return changed;
    });
  }

  function withCategory(seat, category) {
    return { ...seat, categoryId: category.id, categorySlug: category.slug, categoryName: category.name, colorHex: category.colorHex };
  }

  function paintSeat(seat) {
    if (structural || saving) return;
    setLayoutError('');
    stageSeats([seat.id], (current) => {
      if (paint === 'aisle') return { ...current, isAisle: !current.isAisle, isActive: current.isAisle };
      if (paint === 'inactive') return { ...current, isAisle: false, isActive: !current.isActive };
      const category = layout.categories.find(({ id }) => id === paint);
      return { ...withCategory(current, category), isAisle: false, isActive: true };
    });
  }

  function chooseTool(tool) {
    if (structural || saving) return;
    if (!selected.size) {
      setPaint(tool);
      return;
    }

    setLayoutError('');
    const category = layout.categories.find(({ id }) => id === tool);
    stageSeats(selected, (seat) => {
      if (category) return withCategory(seat, category);
      if (tool === 'aisle') return { ...seat, isAisle: makeAisles, isActive: !makeAisles };
      return seat.isAisle ? seat : { ...seat, isActive: !disableSeats };
    });
  }

  async function saveDetails(event) {
    event.preventDefault();
    if (saving || !hallDirty) return;
    if (layoutDirty) { setDetailsError('Save or cancel the seating edits before saving hall details.'); return; }
    if (!form.supportedFormats.length) { setDetailsError('Select at least one screening format.'); return; }
    setSaving('hall');
    setDetailsError('');
    clear(detailsErrorKey);
    try {
      const { hall: updated } = await updateAdminHall(hall.id, form);
      if (updated.cinemaId !== hall.cinemaId) {
        guard.finish(locationOf(updated.cinemaId, updated.id), 'Hall moved.');
        reloadVenues();
      } else { setHall(updated); setForm(fieldsFor(updated)); notify('Hall details saved.'); }
    } catch (failure) {
      if (failure.status === 400) setDetailsError(failure.message);
      else notify(failure.message, { tone: 'error', key: detailsErrorKey });
    }
    finally { setSaving(''); }
  }

  async function saveLayout() {
    if (saving || !layoutDirty) return;
    setLayoutError('');
    clear(layoutErrorKey);
    if (structural && (!validGrid || layout.hasProtectedSeats)) {
      setLayoutError(layout.hasProtectedSeats ? 'Existing reservations or bookings protect the layout structure.' : 'Enter 2–26 rows, 4–30 columns, and valid aisle columns.');
      return;
    }
    if (prices.some(({ price }) => !Number.isFinite(Number(price)) || Number(price) < 0.01 || Number(price) > 99999999.99)) {
      setLayoutError('Enter a valid positive price for each category.'); return;
    }
    setSaving('layout');
    try {
      const changes = structural ? { regenerateGrid: true, totalRows: rows, totalCols: cols, aisleCols: [...new Set(aisleCols)] }
        : { seats: seatChanges.map(({ id, categoryId, isAisle, isActive }) => ({ id, categoryId, isAisle, isActive })) };
      const saved = await updateHallLayout(hall.id, {
        ...changes, categoryPrices: priceChanges.map(({ categoryId, price }) => ({ categoryId, price: Number(price) })),
      });
      setLayout(saved);
      reset(saved);
      notify('Seating layout and hall pricing saved.');
    } catch (failure) {
      if (failure.status === 400) setLayoutError(failure.message);
      else notify(failure.message, { tone: 'error', key: layoutErrorKey });
    }
    finally { setSaving(''); }
  }

  async function remove() {
    if (saving) return;
    setSaving('remove');
    setRemoveError('');
    try {
      const result = await deleteAdminHall(hall.id);
      guard.finish(root + '?cinema=' + hall.cinemaId, result.message, { tone: result.deactivated ? 'warning' : 'success' });
      reloadVenues();
    } catch (failure) {
      if (isRequestUnavailable(failure)) notify('Hall removal could not be confirmed. Please try again.', { tone: 'error' });
      else setRemoveError(failure.message);
    }
    finally { setSaving(''); }
  }

  const preview = structural && validGrid;
  const seats = preview ? Array.from({ length: rows * cols }, (_, index) => {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const slug = row >= rows - 2 ? 'vip' : row >= Math.floor(rows / 2) ? 'premium' : 'standard';
    const category = layout.categories.find((item) => item.slug === slug);
    const isAisle = aisleCols.includes(col);
    return { id: 'draft-' + index, rowLabel: String.fromCharCode(65 + row), seatNumber: col + 1,
      isAisle, isActive: !isAisle, categoryId: category?.id, colorHex: category?.colorHex, categoryName: category?.name };
  }) : layout.seats.map((seat) => edits[seat.id] ?? seat);
  const capacity = seats.filter((seat) => seat.isActive && !seat.isAisle);
  const gridColumns = preview ? cols : layout.hall.totalCols;
  const shownAisles = seatChanges.length ? gridFor({ hall: layout.hall, seats }).aisles : grid.aisles;

  return <div className="space-y-4">
    <HallSelector {...{ cinemas, cinemaId, onSelectCinema, onSelectHall }} hallId={String(hall.id)}
      halls={halls.map((item) => item.id === hall.id ? hall : item)} />
    <div className="grid items-start gap-4 2xl:grid-cols-[minmax(13rem,.9fr)_minmax(0,2.6fr)_minmax(13rem,1fr)]">
      <AdminEditPanel title="Hall Details" icon={Building2}>
        <form onSubmit={saveDetails} className="space-y-3">
          <fieldset disabled={Boolean(saving)}><HallFields form={form} cinemas={cinemas} savedFormats={hall.supportedFormats}
            update={(changes) => setForm({ ...form, ...changes })} /></fieldset>
          {detailsError && <AdminNotice error>{detailsError}</AdminNotice>}
          <div className="flex flex-wrap gap-2">
            <AdminButton type="submit" variant="primary" icon={Pencil} disabled={!hallDirty || Boolean(saving)}>Save Hall Details</AdminButton>
            <AdminButton icon={Trash2} disabled={hallDirty || layoutDirty || Boolean(saving)} className="admin-action-danger"
              aria-label="Deactivate or delete hall" onClick={() => { setRemoveError(''); setRemoving(true); }} />
          </div>
        </form>
      </AdminEditPanel>
      <AdminEditPanel title="Seat Layout Editor" icon={Armchair}>
        <fieldset disabled={Boolean(saving)} className="space-y-3">
          <div role="group" aria-label="Seat tools" className="flex flex-wrap gap-1.5">
            <AdminButton icon={MousePointer2} className="admin-action admin-seat-select-mode" aria-pressed={selecting}
              onClick={() => setPaint('select')}>Select</AdminButton>
            {layout.categories.map(({ id, name, colorHex }) => <button key={id} type="button" disabled={structural}
              aria-pressed={!selected.size && paint === id} title={selected.size ? `Assign ${name} to selected seats` : undefined}
              onClick={() => chooseTool(id)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs aria-pressed:border-red-400 aria-pressed:bg-red-950">
              <span className="size-2 rounded-sm" style={{ background: colorHex }} />{name}</button>)}
            {[
              ['aisle', 'Toggle Aisle', makeAisles ? 'Make the selection aisles' : 'Restore selected aisles as active seats'],
              ['inactive', 'Disable / Enable Seat', disableSeats ? 'Disable selected non-aisle seats' : 'Enable selected non-aisle seats'],
            ].map(([value, label, hint]) => <button key={value} type="button" disabled={structural}
              aria-pressed={!selected.size && paint === value} title={selected.size ? hint : undefined}
              onClick={() => chooseTool(value)} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs aria-pressed:border-red-400 aria-pressed:bg-red-950">{label}</button>)}
            <AdminButton icon={RotateCcw} className="admin-action" disabled={!layoutDirty} onClick={() => reset()}>Reset Layout</AdminButton>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Seat selection">
            <AdminButton className="admin-action" disabled={structural} onClick={() => setSelected(new Set(seats.map(({ id }) => id)))}>Select All</AdminButton>
            <AdminButton className="admin-action" disabled={structural || !selected.size} onClick={() => setSelected(new Set())}>Clear Selection</AdminButton>
            <span className="admin-seat-selection-count" aria-live="polite">{structural ? 0 : selected.size} selected</span>
          </div>
          <HallSeatGrid seats={seats} columns={gridColumns} selected={selected} setSelected={setSelected}
            selectMode={selecting} onPaint={paintSeat} disabled={structural || Boolean(saving)} />
          <p className="text-xs text-zinc-300">Drag across seats or click a row or column label to select a group. Ctrl or ⌘ + click toggles a seat. Toolbar edits apply to the selection. To edit one seat directly, clear the selection and choose a tool.</p>
          <p className="text-xs text-zinc-400">Dotted spaces are aisles. Crossed-out seats are unavailable.</p>
          {structural && <p className="text-xs text-amber-200">{validGrid ? 'Preview of the new grid. Save before editing seats.' : 'Check the layout dimensions and aisle columns.'}</p>}
        </fieldset>
      </AdminEditPanel>
      <div className="space-y-4">
        <AdminEditPanel title="Layout Controls" icon={Grid3X3}>
          <fieldset disabled={layout.hasProtectedSeats || Boolean(saving) || seatChanges.length > 0} className="grid gap-2">
            <AdminField label="Rows"><input className={control} type="number" min="2" max="26" aria-label="Layout rows" value={grid.rows}
              onChange={(event) => setGrid({ ...grid, rows: event.target.value })} /></AdminField>
            <AdminField label="Seats per row"><input className={control} type="number" min="4" max="30" aria-label="Seats per row" value={grid.cols}
              onChange={(event) => setGrid({ ...grid, cols: event.target.value })} /></AdminField>
            <AdminField label="Aisle columns"><input className={control} value={shownAisles}
              onChange={(event) => setGrid({ ...grid, aisles: event.target.value })} /></AdminField>
          </fieldset>
          {layout.hasProtectedSeats && <p className="mt-2 text-xs text-amber-200">Booking history or active holds protect this grid.</p>}
        </AdminEditPanel>
        <AdminEditPanel title="Capacity & Pricing" icon={BarChart3}>
          <p className="mb-2 font-semibold" aria-live="polite">{capacity.length} active seats</p>
          {prices.map((price) => <div key={price.categoryId} className="flex items-center justify-between gap-1 border-t border-white/10 py-2 text-xs">
            <span>{price.name} · {capacity.filter((seat) => seat.categoryId === price.categoryId).length}</span>
            <span className="whitespace-nowrap text-zinc-200">{formatPkr(price.price)}</span>
          </div>)}
          <details className="mt-2 border-t border-white/10 pt-2">
            <summary className="cursor-pointer text-xs text-zinc-300">Hall pricing settings</summary>
            <p className="my-2 text-xs text-zinc-400">Changes apply to new screenings. Existing ticket prices stay as booked.</p>
            <fieldset disabled={Boolean(saving)} className="space-y-2">
              {prices.map((price) => <AdminField label={price.name + ' price'} key={price.categoryId}>
                <input type="number" min="0.01" max="99999999.99" step="0.01" className={control} value={price.price}
                  onChange={(event) => setPrices(prices.map((item) => item.categoryId === price.categoryId ? { ...item, price: event.target.value } : item))} />
              </AdminField>)}
            </fieldset>
          </details>
        </AdminEditPanel>
      </div>
    </div>
    <div className="admin-edit-footer">{layoutError && <AdminNotice error>{layoutError}</AdminNotice>}
      <AdminFormActions busy={Boolean(saving)} label="Save Changes" onCancel={() => reset()} onConfirm={saveLayout} />
    </div>
    {removing && <AdminConfirm title="Deactivate or delete hall?" busy={saving === 'remove'} error={removeError}
      onCancel={() => setRemoving(false)} onConfirm={remove}>The server checks reservations and booking history before changing this hall.</AdminConfirm>}
    {guard.dialog}
  </div>;
}

function HallSelector({ cinemas, halls, cinemaId, hallId, onSelectCinema, onSelectHall }) {
  return <div className="admin-dashboard-panel flex flex-wrap items-end gap-3">
    <div className="min-w-44 flex-1"><AdminSelect label="Cinema" value={cinemaId} onChange={onSelectCinema}
      options={ [['', 'Select a cinema'], ...cinemas.map(({ id, name }) => [id, name])] } /></div>
    <div className="min-w-44 flex-1"><AdminSelect label="Hall" value={hallId} onChange={onSelectHall}
      options={ [['', 'Select a hall'], ...halls.map(({ id, name, isActive }) => [id, name + (isActive ? '' : ' (Inactive)')])] } /></div>
    <AdminButton variant="primary" icon={Plus} to={root + '/new' + (cinemaId ? '?cinema=' + cinemaId : '')}>Add Hall</AdminButton>
  </div>;
}

export default function AdminHallsPage({ creating = false }) {
  const [params, setParams] = useSearchParams();
  const venues = useAdminQuery(loadVenues);
  const { cinemas = [], halls = [] } = venues.data ?? {};
  const requestedCinema = params.get('cinema');
  const cinemaId = requestedCinema !== null ? requestedCinema : String(cinemas[0]?.id ?? '');
  const filteredHalls = halls.filter((hall) => String(hall.cinemaId) === cinemaId);
  const hallId = params.get('hall') ?? String(filteredHalls[0]?.id ?? '');
  const currentHall = filteredHalls.find((item) => String(item.id) === hallId);
  const loadLayout = useCallback(() => fetchHallLayout(hallId), [hallId]);
  const layout = useAdminQuery(!creating && currentHall ? loadLayout : null);
  const onSelectCinema = (cinema) => setParams({ cinema });
  const onSelectHall = (hall) => setParams({ cinema: cinemaId, hall });

  return <AdminEditor title={creating ? 'Add Hall' : 'Halls & Seat Management'} icon={Armchair}
    description={creating ? 'Create a hall and its opening seat layout.' : 'Configure cinema halls, seat layouts and categories.'}
    parent={creating ? { to: root, label: 'Halls & Seats' } : parent}>
    <AdminQueryState query={venues} label="Loading cinemas and halls…" />
    {venues.data && !venues.loading && (creating
      ? <CreateHall cinemas={cinemas} preferredCinema={requestedCinema} />
      : <>
        {(!currentHall || layout.loading || layout.error) && <HallSelector cinemas={cinemas} halls={filteredHalls} {...{ cinemaId, hallId, onSelectCinema, onSelectHall }} />}
        {!currentHall && <div className="mt-3"><AdminEmpty>No hall is selected. Choose a cinema and hall, or add a hall.</AdminEmpty></div>}
        <AdminQueryState query={layout} label="Loading seating layout…" />
        {currentHall && layout.data && !layout.loading && <HallWorkspace key={hallId} initial={layout.data} currentHall={currentHall}
          cinemas={cinemas} halls={filteredHalls} reloadVenues={venues.retry} {...{ cinemaId, onSelectCinema, onSelectHall }} />}
      </>)}
  </AdminEditor>;
}
