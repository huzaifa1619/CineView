import { formatOccupancy } from '../../utils/formatters';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Armchair,
  Grid3X3,
  Plus,
  Search,
  Edit3,
  Trash2,
  MapPin,
  Loader2,
  ShieldAlert,
  Save,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminConfirm, AdminDialog, AdminImageField, AdminKpiCard, AdminLoading, AdminNotice, AdminPagination } from '../../components/admin/AdminUi';
import { CinemaFacilityFields, CinemaLocationFields, coordinateError } from '../../components/admin/CinemaLocationFields';
import {
  createAdminCinema,
  createAdminHall,
  deleteAdminCinema,
  deleteAdminHall,
  fetchAdminCinemas,
  fetchAdminHalls,
  fetchHallLayout,
  updateAdminCinema,
  updateAdminHall,
  updateHallLayout,
} from '../../services/adminService';

const ALL_FORMATS = ['2D', '3D', 'IMAX', 'Dolby Atmos', 'VIP'];

const LOCATION_PAGE_SIZE = 4;

function cinemaFormValues(cinema) {
  return {
    name: cinema?.name ?? '', city: cinema?.city ?? '', address: cinema?.address ?? '',
    isActive: cinema?.isActive ?? true, phoneNumber: cinema?.phoneNumber ?? '',
    latitude: String(cinema?.latitude ?? ''), longitude: String(cinema?.longitude ?? ''),
    facilities: cinema?.facilities ?? [],
  };
}

function storedGrid(layout) {
  const { totalRows, totalCols } = layout.hall;
  const fullAisles = Array.from({ length: totalCols }, (_, index) => index)
    .filter((index) => layout.seats.filter((seat) => seat.isAisle && seat.seatNumber === index + 1).length === totalRows);
  return { rows: String(totalRows), cols: String(totalCols), aisles: fullAisles.map((index) => index + 1).join(', ') };
}

function CinemaImage({ src, name }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid aspect-video w-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#241a23] text-red-300 sm:w-40 2xl:w-52">
      {src && !failed ? <img src={src} alt={name + ' cinema'} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <Building2 size={30} aria-hidden="true" />}
    </div>
  );
}

export default function AdminCinemasPage() {
  const [tab, setTab] = useState('locations');
  const [summary, setSummary] = useState({});
  const [cinemas, setCinemas] = useState([]);
  const [halls, setHalls] = useState([]);
  const [q, setQ] = useState('');
  const [locationPage, setLocationPage] = useState(1);
  const [hallCinemaFilter, setHallCinemaFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [formDirty, setFormDirty] = useState(false);
  const [discardAction, setDiscardAction] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [cinemaImage, setCinemaImage] = useState(null);

  // Cinema Modal
  const [cinemaModal, setCinemaModal] = useState(false);
  const [editingCinema, setEditingCinema] = useState(null);
  const [cinemaForm, setCinemaForm] = useState(() => cinemaFormValues());

  // Hall Modal
  const [hallModal, setHallModal] = useState(false);
  const [editingHall, setEditingHall] = useState(null);
  const [hallForm, setHallForm] = useState({
    cinemaId: '',
    name: '',
    totalRows: 8,
    totalCols: 12,
    hallType: 'Standard',
    supportedFormats: ['2D', '3D'],
    isActive: true,
  });

  // Seating Layout Tab State
  const [selectedHallId, setSelectedHallId] = useState('');
  const [layout, setLayout] = useState(null);
  const [layoutLoading, setLayoutLoading] = useState(false);
  const [paintMode, setPaintMode] = useState('category'); // category | aisle | inactive
  const [paintCategoryId, setPaintCategoryId] = useState(1);
  const [editedSeats, setEditedSeats] = useState({});
  const [editedPrices, setEditedPrices] = useState([]);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutError, setLayoutError] = useState('');
  const [layoutSaveError, setLayoutSaveError] = useState('');
  const [gridDraft, setGridDraft] = useState(null);
  const loadVersion = useRef(0);
  const layoutVersion = useRef(0);

  const loadData = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setError('');
    try {
      const [cRes, hRes] = await Promise.all([fetchAdminCinemas(), fetchAdminHalls()]);
      if (version !== loadVersion.current) return;
      setSummary(cRes.summary || {});
      setCinemas(cRes.cinemas || []);
      setHalls(hRes.halls || []);
      setSelectedHallId((existing) => {
        const available = hRes.halls || [];
        return available.some((hall) => String(hall.id) === existing) ? existing : String(available[0]?.id || '');
      });
    } catch (err) {
      if (version === loadVersion.current) setError(err.message || 'Failed to load cinemas.');
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  function resetLayout(current) {
    setEditedSeats({});
    setEditedPrices(current?.categoryPrices || []);
    setGridDraft(current ? storedGrid(current) : null);
    setLayoutSaveError('');
  }

  const loadLayout = useCallback(async (id) => {
    const version = ++layoutVersion.current;
    setLayoutLoading(true);
    setLayoutError('');
    setLayout(null);
    try {
      const res = await fetchHallLayout(id);
      if (version !== layoutVersion.current) return;
      setLayout(res);
      resetLayout(res);
      if (res.categories?.length) setPaintCategoryId(res.categories[0].id);
    } catch (err) {
      if (version === layoutVersion.current) setLayoutError(err.message || 'Failed to load seating layout.');
    } finally {
      if (version === layoutVersion.current) setLayoutLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'layouts' && selectedHallId) loadLayout(selectedHallId);
  }, [tab, selectedHallId, loadLayout]);

  function openCinema(cinema = null) {
    setEditingCinema(cinema);
    setCinemaForm(cinemaFormValues(cinema));
    setCinemaImage(null);
    setFormError('');
    setFormDirty(false);
    setCinemaModal(true);
  }

  function openHall(hall = null) {
    const activeCinemas = cinemas.filter((cinema) => cinema.isActive);
    const preferredCinema = activeCinemas.find((cinema) => String(cinema.id) === hallCinemaFilter) || activeCinemas[0];
    setEditingHall(hall);
    setHallForm(hall ? {
      cinemaId: hall.cinemaId, name: hall.name, totalRows: hall.totalRows, totalCols: hall.totalCols,
      hallType: hall.hallType, supportedFormats: hall.supportedFormats || ['2D'], isActive: hall.isActive,
    } : {
      cinemaId: preferredCinema?.id || '', name: '', totalRows: 8, totalCols: 12,
      hallType: 'Standard', supportedFormats: ['2D', '3D'], isActive: true,
    });
    setFormError('');
    setFormDirty(false);
    setHallModal(true);
  }

  function discardOrRun(action, dirty) {
    if (dirty) setDiscardAction(() => action);
    else action();
  }

  async function handleSaveCinema(event) {
    event.preventDefault();
    if (savingForm) return;
    const validationMessage = coordinateError(cinemaForm);
    setFormError(validationMessage);
    if (validationMessage) return;
    setSavingForm(true);
    try {
      const data = new FormData();
      const original = cinemaFormValues(editingCinema);
      for (const [key, value] of Object.entries(cinemaForm)) {
        const serialize = (field) => key === 'facilities' ? JSON.stringify(field) : String(field).trim();
        const serialized = serialize(value);
        if (!editingCinema || serialized !== serialize(original[key])) data.append(key, serialized);
      }
      if (cinemaImage) data.append('image', cinemaImage);
      if (editingCinema) await updateAdminCinema(editingCinema.id, data);
      else await createAdminCinema(data);
      setFeedback(editingCinema ? 'Cinema updated.' : 'Cinema added.');
      setCinemaModal(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save cinema.');
    } finally {
      setSavingForm(false);
    }
  }

  function updateCinemaForm(fields) {
    setCinemaForm((current) => ({ ...current, ...fields }));
    setFormDirty(true);
  }

  async function handleSaveHall(event) {
    event.preventDefault();
    if (savingForm) return;
    setFormError('');
    if (!hallForm.cinemaId || !hallForm.supportedFormats.length || !hallForm.name.trim()) {
      setFormError('Choose a cinema and at least one screening format, and enter a hall name.');
      return;
    }
    setSavingForm(true);
    try {
      if (editingHall) await updateAdminHall(editingHall.id, hallForm);
      else await createAdminHall(hallForm);
      setFeedback(editingHall ? 'Hall updated.' : 'Hall added with seating layout.');
      setHallModal(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save hall.');
    } finally {
      setSavingForm(false);
    }
  }

  function requestRemoval(kind, item) {
    setRemoveError('');
    setRemoval({ kind, item });
  }

  async function handleRemoval() {
    if (!removal || removing) return;
    setRemoving(true);
    setRemoveError('');
    try {
      const remove = removal.kind === 'cinema' ? deleteAdminCinema : deleteAdminHall;
      const result = await remove(removal.item.id);
      setFeedback(result.message);
      setRemoval(null);
      await loadData();
    } catch (err) {
      setRemoveError(err.message || 'This item could not be changed.');
    } finally {
      setRemoving(false);
    }
  }

  const filteredCinemas = cinemas.filter((cinema) =>
    [cinema.name, cinema.city, cinema.address].some((value) => value?.toLowerCase().includes(q.trim().toLowerCase()))
  );
  const visibleHalls = halls.filter((hall) => hallCinemaFilter === 'all' || String(hall.cinemaId) === hallCinemaFilter);
  const visiblePage = Math.min(locationPage, Math.max(1, Math.ceil(filteredCinemas.length / LOCATION_PAGE_SIZE)));
  const rows = Number(gridDraft?.rows);
  const cols = Number(gridDraft?.cols);
  const aisleColumns = gridDraft?.aisles.trim() ? gridDraft.aisles.split(',').map((value) => Number(value.trim()) - 1) : [];
  const validGrid = Number.isInteger(rows) && rows >= 2 && rows <= 26 && Number.isInteger(cols) && cols >= 4 && cols <= 30
    && aisleColumns.every((column) => Number.isInteger(column) && column >= 0 && column < cols);
  const structuralChange = Boolean(layout && gridDraft && JSON.stringify(gridDraft) !== JSON.stringify(storedGrid(layout)));
  const seatChanges = Object.values(editedSeats);
  const priceChanges = editedPrices.filter((price) =>
    Number(price.price) !== Number(layout?.categoryPrices.find((current) => current.categoryId === price.categoryId)?.price)
  );
  const layoutDirty = structuralChange || seatChanges.length > 0 || priceChanges.length > 0;

  function chooseTab(next) {
    if (savingLayout || next === tab) return;
    discardOrRun(() => {
      if (tab === 'layouts') resetLayout(layout);
      setTab(next);
    }, tab === 'layouts' && layoutDirty);
  }

  function chooseHall(id) {
    if (id === selectedHallId || savingLayout) return;
    discardOrRun(() => {
      resetLayout(null);
      setSelectedHallId(id);
    }, layoutDirty);
  }

  function handleSeatClick(seat) {
    if (structuralChange || savingLayout) return;
    setLayoutSaveError('');
    const current = { ...seat, ...(editedSeats[seat.id] || {}) };
    if (paintMode === 'aisle') {
      const nextAisle = !current.isAisle;
      setEditedSeats((prev) => ({
        ...prev,
        [seat.id]: { ...current, isAisle: nextAisle, isActive: !nextAisle },
      }));
    } else if (paintMode === 'inactive') {
      setEditedSeats((prev) => ({
        ...prev,
        [seat.id]: { ...current, isActive: !current.isActive, isAisle: false },
      }));
    } else {
      const cat = layout.categories.find((c) => c.id === paintCategoryId);
      setEditedSeats((prev) => ({
        ...prev,
        [seat.id]: {
          ...current,
          categoryId: paintCategoryId,
          categorySlug: cat?.slug,
          categoryName: cat?.name,
          colorHex: cat?.colorHex,
          isAisle: false,
          isActive: true,
        },
      }));
    }
  }

  async function handleSaveLayout() {
    if (savingLayout || !layoutDirty || !layout) return;
    setLayoutSaveError('');
    if (structuralChange && (!validGrid || layout.hasProtectedSeats)) {
      setLayoutSaveError(layout.hasProtectedSeats ? 'Existing reservations or bookings protect the structure of this layout.' : 'Enter 2–26 rows, 4–30 columns, and aisle columns within the grid.');
      return;
    }
    if (editedPrices.some(({ price }) => !Number.isFinite(Number(price)) || Number(price) < 0.01 || Number(price) > 99999999.99)) {
      setLayoutSaveError('Enter a valid positive price for each seat category.');
      return;
    }
    setSavingLayout(true);
    try {
      const changes = structuralChange
        ? { regenerateGrid: true, totalRows: rows, totalCols: cols, aisleCols: [...new Set(aisleColumns)] }
        : { seats: seatChanges.map(({ id, categoryId, isAisle, isActive }) => ({ id, categoryId, isAisle, isActive })) };
      const saved = await updateHallLayout(selectedHallId, {
        ...changes,
        categoryPrices: priceChanges.map(({ categoryId, price }) => ({ categoryId, price: Number(price) })),
      });
      setLayout(saved);
      resetLayout(saved);
      setFeedback('Seating layout and hall pricing saved.');
      await loadData();
    } catch (err) {
      setLayoutSaveError(err.message || 'Failed to update seating layout.');
    } finally {
      setSavingLayout(false);
    }
  }

  let seats = layout?.seats || [];
  if (structuralChange && validGrid) {
    seats = Array.from({ length: rows * cols }, (_, index) => {
      const row = Math.floor(index / cols);
      const column = index % cols;
      const slug = row >= rows - 2 ? 'vip' : row >= Math.floor(rows / 2) ? 'premium' : 'standard';
      const category = layout.categories.find((item) => item.slug === slug);
      const isAisle = aisleColumns.includes(column);
      return {
        id: 'draft-' + index, rowLabel: String.fromCharCode(65 + row), seatNumber: column + 1,
        categoryName: category?.name, colorHex: category?.colorHex, isAisle, isActive: !isAisle,
      };
    });
  }

  return (
    <AdminLayout pageTitle="Cinemas">
      <div className="mb-6 grid gap-5 2xl:grid-cols-[minmax(15rem,1fr)_2fr] 2xl:items-center">
        <div className="admin-page-title">
          <h1 className="font-bold">Cinemas</h1>
          <p className="mt-2 text-sm text-zinc-300">Manage cinema locations, halls and seating layouts.</p>
        </div>
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <AdminKpiCard label="Locations" value={summary.totalLocations ?? 0} icon={Building2} tone="crimson" />
        <AdminKpiCard label="Total Halls" value={summary.totalHalls ?? 0} icon={Armchair} tone="green" />
        <AdminKpiCard label="Physical Seats" value={(summary.totalSeats ?? 0).toLocaleString()} icon={Grid3X3} tone="amber" />
        <AdminKpiCard label="Avg. Occupancy" value={formatOccupancy(summary.avgOccupancy)} icon={MapPin} tone="purple" />
      </div>

      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-5 p-1.5 rounded-2xl admin-surface w-fit">
        {[
          ['locations', 'Cinema Locations', Building2],
          ['halls', 'Halls', Armchair],
          ['layouts', 'Seating Layouts', Grid3X3],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => chooseTab(key)}
            aria-pressed={tab === key}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === key
                ? 'bg-[#E50914]/20 text-white border border-[#E50914]/50 shadow-[0_0_16px_rgba(229,9,20,0.2)]'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {feedback && <AdminNotice>{feedback}</AdminNotice>}
      {error && <AdminNotice error onRetry={loadData}>{error}</AdminNotice>}

      {/* TAB 1: CINEMA LOCATIONS */}
      {tab === 'locations' && (
        <div className="admin-surface space-y-4 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              aria-label="Search cinemas"
              value={q}
              onChange={(e) => { setQ(e.target.value); setLocationPage(1); }}
              placeholder="Search cinemas by name or city..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs bg-[#111115] border border-white/10 text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914]"
            />
          </div>
          <button type="button" onClick={() => openCinema()} className="inline-flex items-center gap-2 rounded-xl bg-[#d90916] px-4 py-2.5 text-sm font-semibold"><Plus size={17} /> Add Cinema</button>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-[#E50914]" /></div>
          ) : (
            <div className="space-y-3">
              {!filteredCinemas.length && !error && <p className="p-7 text-center text-sm text-zinc-400">No cinemas match your search.</p>}
              {filteredCinemas.slice((visiblePage - 1) * LOCATION_PAGE_SIZE, visiblePage * LOCATION_PAGE_SIZE).map((c) => (
                <div
                  key={c.id}
                  className="admin-surface flex flex-col justify-between gap-4 p-3 lg:flex-row lg:items-center"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <CinemaImage key={c.imagePath || c.id} src={c.imagePath} name={c.name} />
                    <div className="min-w-0">
                      <div className="flex flex-col items-start gap-1.5">
                        <h3 className="text-lg xl:text-xl font-bold text-white">{c.name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            c.isActive
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-zinc-500/15 text-zinc-400 border border-zinc-500/30'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-zinc-300">
                        {c.address.toLowerCase().includes(c.city.toLowerCase()) ? c.address : `${c.address} · ${c.city}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 sm:gap-7">
                    <div className="text-center">
                      <p className="text-xl font-bold text-white">{c.hallCount}</p>
                      <p className="text-[11px] text-zinc-500">Halls</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xl font-bold text-white">{c.totalSeats}</p>
                      <p className="text-[11px] text-zinc-500">Physical seats</p>
                    </div>
                    <div className="text-center">
                      <div className="mx-auto grid size-12 place-items-center rounded-full" style={{ background: 'conic-gradient(#eb1825 ' + Math.max(0, Math.min(100, c.occupancyRate)) + '%, #413b41 0)' }}><p className="grid size-[39px] place-items-center rounded-full bg-[#151316] text-xs font-bold">{formatOccupancy(c.occupancyRate, c.screeningSeats)}</p></div>
                      <p className="text-[11px] text-zinc-500">Screening occupancy</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCinema(c)}
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200"
                        title="Edit Cinema"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestRemoval('cinema', c)}
                        className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                        title="Deactivate / Delete Cinema"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {filteredCinemas.length > 0 && <AdminPagination page={visiblePage} limit={LOCATION_PAGE_SIZE} total={filteredCinemas.length} onPageChange={setLocationPage} />}
        </div>
      )}

      {/* TAB 2: HALLS */}
      {tab === 'halls' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select aria-label="Filter halls by cinema"
              value={hallCinemaFilter}
              onChange={(e) => setHallCinemaFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl text-xs bg-[#111115] border border-white/10 text-white"
            >
              <option value="all">All Cinemas</option>
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="button" onClick={() => openHall()} disabled={!cinemas.some((cinema) => cinema.isActive)} className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#d90916] px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><Plus size={17} /> Add Hall</button>
          </div>

          <div className="rounded-2xl p-4 admin-surface overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-zinc-400">
                  <th className="py-3 pr-3 font-medium">Hall</th>
                  <th className="py-3 pr-3 font-medium">Cinema</th>
                  <th className="py-3 pr-3 font-medium">Type</th>
                  <th className="py-3 pr-3 font-medium">Supported Formats</th>
                  <th className="py-3 pr-3 font-medium">Capacity</th>
                  <th className="py-3 pr-3 font-medium">Status</th>
                  <th className="py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {loading && <tr><td colSpan={7}><AdminLoading label="Loading halls…" /></td></tr>}
                {!loading && !visibleHalls.length && <tr><td colSpan={7} className="p-6 text-center text-zinc-400">No halls are available for this cinema.</td></tr>}
                {!loading && visibleHalls.map((h) => (
                  <tr key={h.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-semibold text-white">{h.name}</td>
                    <td className="py-3 pr-3 text-zinc-300">{h.cinemaName}</td>
                    <td className="py-3 pr-3 text-zinc-300">{h.hallType}</td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {(h.supportedFormats || []).map((f) => (
                          <span key={f} className="px-2 py-0.5 rounded bg-white/[0.06] text-zinc-200 text-[10px]">
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-zinc-300">
                      {h.seatCount} seats ({h.totalRows}×{h.totalCols})
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          h.isActive
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-zinc-500/15 text-zinc-400 border border-zinc-500/30'
                        }`}
                      >
                        {h.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedHallId(String(h.id));
                            setTab('layouts');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 text-[11px]"
                        >
                          Layout
                        </button>
                        <button
                          type="button"
                          onClick={() => openHall(h)}
                          aria-label="Edit hall"
                          className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestRemoval('hall', h)}
                          aria-label="Deactivate or delete hall"
                          className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SEATING LAYOUTS */}
      {tab === 'layouts' && (
        <div className="space-y-5">
          <div className="rounded-2xl p-4 admin-surface flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <label htmlFor="layout-hall" className="text-sm text-zinc-300">Select hall</label>
              <select
                id="layout-hall"
                disabled={savingLayout || !halls.length}
                value={selectedHallId}
                onChange={(e) => chooseHall(e.target.value)}
                className="px-3.5 py-2 rounded-xl text-xs bg-black/40 border border-white/10 text-white"
              >
                {halls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.cinemaName} — {h.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!layoutDirty || savingLayout} onClick={() => resetLayout(layout)} className="rounded-xl border border-white/15 px-4 py-2 text-xs disabled:opacity-45">Reset unsaved changes</button>
            <button
              type="button"
              onClick={handleSaveLayout}
              disabled={savingLayout || !layout || !layoutDirty}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#E50914] hover:bg-[#c90812] text-white disabled:opacity-50"
            >
              {savingLayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Layout & Pricing
            </button>
            </div>
          </div>

          {layoutSaveError && <AdminNotice error>{layoutSaveError}</AdminNotice>}
          {layoutError && <AdminNotice error onRetry={() => loadLayout(selectedHallId)}>{layoutError}</AdminNotice>}
          {layoutLoading ? <AdminLoading label="Loading seating layout…" /> : !layout ? (
            !layoutError && <p className="admin-surface p-6 text-sm text-zinc-400">Add a hall to configure its seating layout.</p>
          ) : (
            <div className="grid min-w-0 grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Seat Map Grid */}
              <div className="xl:col-span-8 min-w-0 rounded-2xl p-5 admin-surface">
                {layout.hasProtectedSeats && (
                  <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      Existing reservations or bookings protect this hall’s grid dimensions. The server also protects individual held and upcoming booked seats.
                    </span>
                  </div>
                )}

                <fieldset disabled={layout.hasProtectedSeats || seatChanges.length > 0 || savingLayout} className="mb-5 grid gap-3 sm:grid-cols-3 disabled:opacity-55">
                  <legend className="mb-3 text-sm font-semibold">Layout dimensions</legend>
                  <label className="space-y-1 text-xs text-zinc-300">Rows
                    <input type="number" min="2" max="26" aria-label="Layout rows" value={gridDraft?.rows ?? ''} onChange={(event) => setGridDraft({ ...gridDraft, rows: event.target.value })} className="block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2" />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-300">Seats per row
                    <input type="number" min="4" max="30" aria-label="Seats per row" value={gridDraft?.cols ?? ''} onChange={(event) => setGridDraft({ ...gridDraft, cols: event.target.value })} className="block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2" />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-300">Aisle columns
                    <input value={gridDraft?.aisles ?? ''} aria-label="Aisle columns" placeholder="e.g. 4, 9" onChange={(event) => setGridDraft({ ...gridDraft, aisles: event.target.value })} className="block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2" />
                  </label>
                </fieldset>
                {structuralChange && <p className="mb-3 text-xs text-amber-200">{validGrid ? 'Preview of the new grid. Save before editing individual seats.' : 'Use 2–26 rows, 4–30 seats per row and comma-separated aisle columns within the grid.'}</p>}
                {seatChanges.length > 0 && <p className="mb-3 text-xs text-zinc-400">Save or reset seat edits before changing the grid dimensions.</p>}
                <div className="mb-5 text-center">
                  <div className="mx-auto w-2/3 h-1.5 rounded-full bg-gradient-to-r from-transparent via-[#E50914] to-transparent mb-1" />
                  <span className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">Cinema Screen</span>
                </div>

                <div className="overflow-x-auto pb-2">
                  <div
                    className="mx-auto grid w-max gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${structuralChange && validGrid ? cols : layout.hall.totalCols}, 38px)`,
                    }}
                  >
                    {seats.map((rawSeat) => {
                      const s = { ...rawSeat, ...(editedSeats[rawSeat.id] || {}) };
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSeatClick(rawSeat)}
                          disabled={structuralChange || savingLayout}
                          aria-label={s.rowLabel + s.seatNumber + ', ' + (s.isAisle ? 'Aisle' : s.categoryName + (s.isActive ? ' available' : ' unavailable'))}
                          title={`${s.rowLabel}${s.seatNumber} • ${s.isAisle ? 'Aisle' : s.categoryName}`}
                          className={`h-8 rounded-md text-xs font-semibold border transition-colors ${
                            s.isAisle
                              ? 'border-dashed border-white/10 bg-transparent text-zinc-600'
                              : !s.isActive
                              ? 'border-zinc-700 bg-zinc-900 text-zinc-600 line-through'
                              : 'text-white hover:scale-105'
                          }`}
                          style={
                            !s.isAisle && s.isActive
                              ? {
                                  backgroundColor: `${s.colorHex || '#3B82F6'}26`,
                                  borderColor: s.colorHex || '#3B82F6',
                                }
                              : undefined
                          }
                        >
                          {s.isAisle ? '·' : `${s.rowLabel}${s.seatNumber}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Paint Tools & Category Pricing */}
              <div className="xl:col-span-4 space-y-5">
                <div className="rounded-2xl p-5 admin-surface space-y-3">
                  <h3 className="text-sm font-bold text-white">Seat Paint Tool</h3>
                  <p className="text-xs text-zinc-400">Click any seat in the grid to assign:</p>
                  <div className="space-y-2">
                    {layout.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={paintMode === 'category' && paintCategoryId === cat.id}
                        onClick={() => {
                          setPaintMode('category');
                          setPaintCategoryId(cat.id);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs border ${
                          paintMode === 'category' && paintCategoryId === cat.id
                            ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                            : 'border-white/10 bg-black/30 text-zinc-300'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-sm" style={{ background: cat.colorHex }} />
                          {cat.name}
                        </span>
                        <span className="text-[10px] text-zinc-400">Category</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-pressed={paintMode === 'aisle'}
                      onClick={() => setPaintMode('aisle')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs border ${
                        paintMode === 'aisle'
                          ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                          : 'border-white/10 bg-black/30 text-zinc-300'
                      }`}
                    >
                      <span>Toggle Central / Walk Aisle</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={paintMode === 'inactive'}
                      onClick={() => setPaintMode('inactive')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs border ${
                        paintMode === 'inactive'
                          ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                          : 'border-white/10 bg-black/30 text-zinc-300'
                      }`}
                    >
                      <span>Disable / Enable Seat</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl p-5 admin-surface space-y-3">
                  <h3 className="text-sm font-bold text-white">Default Category Pricing (PKR)</h3>
                  <p className="text-[11px] text-zinc-400">
                    Applies to newly scheduled showtimes. Historical bookings remain unchanged.
                  </p>
                  <div className="space-y-2.5">
                    {editedPrices.map((cp) => (
                      <div key={cp.categoryId} className="flex items-center justify-between gap-3">
                        <span className="text-xs text-zinc-300">{cp.name}</span>
                        <input
                          type="number"
                          min={0.01}
                          max={99999999.99}
                          step={0.01}
                          aria-label={cp.name + ' price'}
                          disabled={savingLayout}
                          value={cp.price}
                          onChange={(e) =>
                            setEditedPrices((prev) =>
                              prev.map((item) =>
                                item.categoryId === cp.categoryId
                                  ? { ...item, price: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="w-28 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white text-right"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cinema Modal */}
      {cinemaModal && (
        <AdminDialog title={editingCinema ? 'Edit Cinema' : 'Add Cinema'} onClose={() => discardOrRun(() => setCinemaModal(false), formDirty)} busy={savingForm}>
            <form onSubmit={handleSaveCinema} onChange={() => setFormDirty(true)} className="admin-cinema-form space-y-3 text-sm">
              <fieldset disabled={savingForm} className="space-y-3">
              <div className="grid gap-4 md:grid-cols-2">
              <section aria-labelledby="cinema-details-heading" className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-black/15 p-4">
              <h3 id="cinema-details-heading" className="font-semibold text-white">Cinema Details</h3>
              <div>
                <label htmlFor="cinema-name" className="block text-zinc-400 mb-1">Cinema Name *</label>
                  <input id="cinema-name" maxLength={150}
                  required
                  value={cinemaForm.name}
                  onChange={(e) => setCinemaForm({ ...cinemaForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>
              <div>
                <label htmlFor="cinema-city" className="block text-zinc-400 mb-1">City *</label>
                  <input id="cinema-city" maxLength={80}
                  required
                  value={cinemaForm.city}
                  onChange={(e) => setCinemaForm({ ...cinemaForm, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>
              <div>
                <label htmlFor="cinema-address" className="block text-zinc-400 mb-1">Address *</label>
                  <input id="cinema-address" maxLength={255}
                  required
                  value={cinemaForm.address}
                  onChange={(e) => setCinemaForm({ ...cinemaForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>
              <div>
                <label htmlFor="cinema-phone" className="mb-1 block text-zinc-400">Public contact number</label>
                <input id="cinema-phone" type="tel" autoComplete="off" maxLength={32}
                  value={cinemaForm.phoneNumber} onChange={(event) => updateCinemaForm({ phoneNumber: event.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-white" />
              </div>
              <label className="flex items-center gap-2 text-zinc-300 pt-1">
                <input
                  type="checkbox"
                  checked={cinemaForm.isActive}
                  onChange={(e) => setCinemaForm({ ...cinemaForm, isActive: e.target.checked })}
                  className="accent-[#E50914]"
                />
                Cinema is Active
              </label>
              <CinemaFacilityFields values={cinemaForm.facilities} existing={editingCinema?.facilities ?? []}
                onChange={(facilities) => updateCinemaForm({ facilities })} />
              </section>
              <div className="min-w-0 space-y-3">
                <CinemaLocationFields form={cinemaForm} update={updateCinemaForm} busy={savingForm} />
                <AdminImageField name="cinema-image" label="Cinema image (optional)" wide file={cinemaImage}
                  current={editingCinema?.imagePath} onChange={(file) => { setCinemaImage(file); setFormDirty(true); }} />
              </div>
              </div>
              <div className="sticky bottom-0 z-10 border-t border-white/10 bg-[#151316] py-2">
                {formError && <p role="alert" className="mb-2 rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{formError}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => discardOrRun(() => setCinemaModal(false), formDirty)} className="px-4 py-2 rounded-xl border border-white/10 text-zinc-300">Cancel</button>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#E50914] text-white font-semibold">{savingForm ? 'Saving…' : 'Save'}</button>
                </div>
              </div>
              </fieldset>
            </form>
        </AdminDialog>
      )}

      {/* Hall Modal */}
      {hallModal && (
        <AdminDialog title={editingHall ? 'Edit Hall' : 'Add Hall'} onClose={() => discardOrRun(() => setHallModal(false), formDirty)} busy={savingForm} compact>
          {formError && <AdminNotice error>{formError}</AdminNotice>}
            <form onSubmit={handleSaveHall} onChange={() => setFormDirty(true)} className="space-y-3 text-sm">
              <fieldset disabled={savingForm} className="space-y-3">
              <div>
                <label htmlFor="hall-cinema" className="block text-zinc-400 mb-1">Cinema *</label>
                  <select id="hall-cinema"
                  required
                  value={hallForm.cinemaId}
                  onChange={(e) => setHallForm({ ...hallForm, cinemaId: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                >
                  <option value="" disabled>Select a cinema</option>
                  {cinemas.filter((cinema) => cinema.isActive || cinema.id === editingHall?.cinemaId).map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.city})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="hall-name" className="block text-zinc-400 mb-1">Hall Name *</label>
                  <input id="hall-name" maxLength={100}
                  required
                  value={hallForm.name}
                  onChange={(e) => setHallForm({ ...hallForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="hall-type" className="block text-zinc-400 mb-1">Type</label>
                  <select id="hall-type"
                    value={hallForm.hallType}
                    onChange={(e) => setHallForm({ ...hallForm, hallType: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  >
                    {['Standard', 'IMAX', 'Dolby Atmos', 'VIP'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                {!editingHall && (
                  <>
                    <div>
                      <label htmlFor="hall-rows" className="block text-zinc-400 mb-1">Rows</label>
                  <input id="hall-rows"
                        type="number"
                        min={2}
                        max={26}
                        value={hallForm.totalRows}
                        onChange={(e) => setHallForm({ ...hallForm, totalRows: Number(e.target.value) })}
                        className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="hall-cols" className="block text-zinc-400 mb-1">Cols</label>
                  <input id="hall-cols"
                        type="number"
                        min={4}
                        max={30}
                        value={hallForm.totalCols}
                        onChange={(e) => setHallForm({ ...hallForm, totalCols: Number(e.target.value) })}
                        className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                      />
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-zinc-400 mb-1.5">Supported Screening Formats</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_FORMATS.map((fmt) => {
                    const checked = hallForm.supportedFormats.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => { setFormDirty(true);
                          setHallForm((prev) => ({
                            ...prev,
                            supportedFormats: checked
                              ? prev.supportedFormats.filter((x) => x !== fmt)
                              : [...prev.supportedFormats, fmt],
                          }));
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs ${
                          checked
                            ? 'bg-[#E50914]/20 border-[#E50914] text-white'
                            : 'bg-black/40 border-white/10 text-zinc-400'
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-zinc-300 pt-1">
                <input
                  type="checkbox"
                  checked={hallForm.isActive}
                  onChange={(e) => setHallForm({ ...hallForm, isActive: e.target.checked })}
                  className="accent-[#E50914]"
                />
                Hall is Active
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => discardOrRun(() => setHallModal(false), formDirty)} className="px-4 py-2 rounded-xl border border-white/10 text-zinc-300">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#E50914] text-white font-semibold">{savingForm ? 'Saving…' : 'Save'}</button>
              </div>
              </fieldset>
            </form>
        </AdminDialog>
      )}
      {removal && <AdminConfirm title={'Deactivate or delete ' + removal.kind + '?'} busy={removing} error={removeError} onCancel={() => setRemoval(null)} onConfirm={handleRemoval}>The server checks reservations and booking history before changing “{removal.item.name}”.</AdminConfirm>}
      {discardAction && <AdminConfirm title="Discard unsaved changes?" onCancel={() => setDiscardAction(null)} onConfirm={() => { discardAction(); setDiscardAction(null); }}>The unsaved edits will be lost.</AdminConfirm>}
    </AdminLayout>
  );
}
