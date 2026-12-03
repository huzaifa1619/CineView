import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Film,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Image,
  CheckCircle2,
  CircleDashed,
  Star,
  Loader2,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminFilterToolbar from '../../components/admin/AdminFilterToolbar';
import { AdminSelect, useAdminFilters } from '../../components/admin/AdminWorkspace';
import AdminBackdropPreview from '../../components/admin/AdminBackdropPreview';
import { parseYouTubeTrailer } from '../../../../shared/youtubeTrailer.mjs';
import { AdminConfirm, AdminDialog, AdminImageField, AdminKpiCard, AdminLoading, AdminNotice, AdminPagination, formatDatePkt } from '../../components/admin/AdminUi';
import {
  createAdminMovie,
  deleteAdminMovie,
  fetchAdminGenres,
  fetchAdminMovies,
  updateAdminMovie,
} from '../../services/adminService';

const INITIAL_FILTERS = { page: 1, status: 'all', genre: 'all', sort: 'newest' };

const EMPTY_FORM = {
  title: '',
  description: '',
  durationMinutes: 120,
  releaseDate: '',
  ageRating: 'PG-13',
  director: '',
  cast: '',
  language: 'English',
  trailerUrl: '',
  status: 'now_showing',
  isFeatured: false,
  featuredOrder: '',
  genreIds: [],
  posterPath: '',
  backdropPath: '',
  backdropPositionX: 50,
  backdropPositionY: 50,
};

export default function AdminMoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [movies, setMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [stats, setStats] = useState({});
  const [total, setTotal] = useState(0);
  const { filters, search, setSearch, change, reset } = useAdminFilters(INITIAL_FILTERS);
  const { q, status, genre, sort, page } = filters;
  const [pageSize, setPageSize] = useState(5);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [genreError, setGenreError] = useState('');
  const [removal, setRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const currentRequest = useRef(0);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState(null);
  const [previewMovie, setPreviewMovie] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [files, setFiles] = useState({ poster: null, backdrop: null });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const trailerInput = useRef(null);
  const trailerInvalid = Boolean(form.trailerUrl.trim() && !parseYouTubeTrailer(form.trailerUrl));

  const loadMovies = useCallback(async () => {
    const request = ++currentRequest.current;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminMovies({
        q,
        status,
        genre,
        sort,
        page,
        limit: pageSize,
      });
      if (request !== currentRequest.current) return;
      const lastPage = Math.max(1, Math.ceil((res.total || 0) / pageSize));
      if (page > lastPage) { change({ page: lastPage }); return; }
      setMovies(res.movies || []);
      setTotal(res.total || 0);
      setStats(res.stats || {});
      setError('');
    } catch (err) {
      if (request === currentRequest.current) setError(err.message || 'Failed to load movies.');
    } finally {
      if (request === currentRequest.current) setLoading(false);
    }
  }, [q, status, genre, sort, page, pageSize, change]);

  const loadGenres = useCallback(() => {
    setGenreError('');
    fetchAdminGenres()
      .then((res) => setGenres(res.genres || []))
      .catch((err) => setGenreError(err.message || 'Failed to load genres.'));
  }, []);

  useEffect(() => { loadGenres(); }, [loadGenres]);

  useEffect(() => {
    loadMovies();
  }, [loadMovies]);

  const openCreateModal = useCallback(() => {
    setDirty(false);
    setEditingMovie(null);
    setForm(EMPTY_FORM);
    setFiles({ poster: null, backdrop: null });
    setModalError('');
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    openCreateModal();
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, openCreateModal]);

  function openEditModal(m) {
    setDirty(false);
    setEditingMovie(m);
    setForm({
      title: m.title || '',
      description: m.description || '',
      durationMinutes: m.durationMinutes || 120,
      releaseDate: m.releaseDate ? String(m.releaseDate).slice(0, 10) : '',
      ageRating: m.ageRating || 'PG-13',
      director: m.director || '',
      cast: m.cast || '',
      language: m.language || 'English',
      trailerUrl: m.trailerUrl || '',
      status: m.status || 'now_showing',
      isFeatured: Boolean(m.isFeatured),
      featuredOrder: m.featuredOrder ?? '',
      genreIds: (m.genres || []).map((g) => g.id),
      posterPath: m.posterPath || '',
      backdropPath: m.backdropPath || '',
      backdropPositionX: m.backdropPositionX ?? 50,
      backdropPositionY: m.backdropPositionY ?? 50,
    });
    setFiles({ poster: null, backdrop: null });
    setModalError('');
    setModalOpen(true);
  }

  function toggleGenre(id) {
    setDirty(true);
    setForm((prev) => ({
      ...prev,
      genreIds: prev.genreIds.includes(id)
        ? prev.genreIds.filter((g) => g !== id)
        : [...prev.genreIds, id],
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    if (trailerInvalid) {
      trailerInput.current?.focus();
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      if ((!form.posterPath && !files.poster) || (!form.backdropPath && !files.backdrop)) {
        setModalError('A poster and a backdrop are required.');
        return;
      }
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('durationMinutes', String(form.durationMinutes));
      if (form.releaseDate) fd.append('releaseDate', form.releaseDate);
      fd.append('ageRating', form.ageRating);
      fd.append('director', form.director);
      fd.append('cast', form.cast);
      fd.append('language', form.language);
      fd.append('trailerUrl', form.trailerUrl);
      fd.append('status', form.status);
      fd.append('isFeatured', String(form.isFeatured));
      fd.append('featuredOrder', String(form.featuredOrder));
      fd.append('genreIds', JSON.stringify(form.genreIds));
      if (form.posterPath) fd.append('posterPath', form.posterPath);
      if (form.backdropPath) fd.append('backdropPath', form.backdropPath);
      if (!editingMovie || form.backdropPositionX !== (editingMovie.backdropPositionX ?? 50)) {
        fd.append('backdropPositionX', String(form.backdropPositionX));
      }
      if (!editingMovie || form.backdropPositionY !== (editingMovie.backdropPositionY ?? 50)) {
        fd.append('backdropPositionY', String(form.backdropPositionY));
      }

      if (files.poster) fd.append('poster', files.poster);
      if (files.backdrop) fd.append('backdrop', files.backdrop);

      if (editingMovie) {
        await updateAdminMovie(editingMovie.id, fd);
        setFeedback(`Updated "${form.title}" successfully.`);
      } else {
        await createAdminMovie(fd);
        setFeedback(`Created "${form.title}" successfully.`);
      }
      setModalOpen(false);
      await loadMovies();
    } catch (err) {
      setModalError(err.message || 'Failed to save movie.');
    } finally {
      setSaving(false);
    }
  }

  function closeForm() {
    if (saving) return;
    if (dirty) setDiscardOpen(true);
    else setModalOpen(false);
  }

  async function handleDeleteOrArchive() {
    if (!removal || removing) return;
    setRemoving(true);
    setRemoveError('');
    try {
      const res = await deleteAdminMovie(removal.id);
      setRemoval(null);
      setFeedback(res.message || 'Movie updated.');
      await loadMovies();
    } catch (err) {
      setRemoveError(err.message || 'The movie could not be changed.');
    } finally {
      setRemoving(false);
    }
  }

  return (
    <AdminLayout pageTitle="Movies">
      <div className="mb-6 grid gap-5 2xl:grid-cols-[minmax(15rem,1fr)_2fr] 2xl:items-center">
        <div className="admin-page-title">
          <h1 className="font-bold">Movies</h1>
          <p className="mt-2 text-sm text-zinc-300">Manage your movie catalogue, artwork and featured titles.</p>
        </div>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <AdminKpiCard label="Total Movies" value={stats.total_movies ?? 0} icon={Film} tone="crimson" />
        <AdminKpiCard label="Now Showing" value={stats.now_showing ?? 0} icon={CheckCircle2} tone="green" />
        <AdminKpiCard label="Coming Soon" value={stats.coming_soon ?? 0} icon={Star} tone="amber" />
        <AdminKpiCard label="Archived / Inactive" value={stats.inactive_count ?? 0} icon={CircleDashed} tone="purple" />
      </div>

      </div>

      <div className="mb-4 flex items-center justify-end">
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#E50914] hover:bg-[#c90812] text-white transition-colors shadow-[0_0_20px_rgba(229,9,20,0.3)]"
        >
          <Plus className="w-4 h-4" />
          Add Movie
        </button>

      </div>
      {feedback && <AdminNotice>{feedback}</AdminNotice>}
      {error && <AdminNotice error onRetry={loadMovies}>{error}</AdminNotice>}
      {genreError && <AdminNotice error onRetry={loadGenres}>{genreError}</AdminNotice>}

      <AdminFilterToolbar search={search} setSearch={setSearch} searchLabel="Search movies" placeholder="Search by title or director"
        applied={filters} defaults={{ status: INITIAL_FILTERS.status, genre: INITIAL_FILTERS.genre }}
        sortLabel="Sort movies" sortOptions={[['newest', 'Newest movies'], ['featured', 'Featured'], ['title', 'Title (A?Z)'], ['release', 'Release date']]}
        onSort={(sort) => change({ sort })} onApply={change} onClear={() => reset()}>
        {(draft, edit) => <>
          <AdminSelect label="Movie status" value={draft.status} onChange={(status) => edit({ status })}
            options={[['all', 'All statuses'], ['now_showing', 'Now Showing'], ['coming_soon', 'Coming Soon'], ['inactive', 'Archived (Inactive)']]} />
          <AdminSelect label="Movie genre" value={draft.genre} onChange={(genre) => edit({ genre })}
            options={[['all', 'All genres'], ...genres.map((item) => [item.slug, item.name])]} />
        </>}
      </AdminFilterToolbar>

      {/* Movies Table */}
      <div className="rounded-2xl p-5 admin-surface">
        {loading ? (
          <AdminLoading label="Loading movies…" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[770px] w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400">
                    <th className="py-3 pr-3 font-medium">Movie</th>
                    <th className="py-3 pr-3 font-medium">Genres</th>
                    <th className="py-3 pr-3 font-medium">Duration</th>
                    <th className="py-3 pr-3 font-medium">Release Status</th>
                    <th className="py-3 pr-3 font-medium">Showtimes</th>
                    <th className="py-3 pr-3 font-medium">Artwork Assets</th>
                    <th className="py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {movies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-zinc-500">
                        No movies match your filters.
                      </td>
                    </tr>
                  ) : (
                    movies.map((m) => (
                      <tr key={m.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            {m.posterPath ? (
                              <img
                                src={m.posterPath}
                                alt={m.title}
                                className="w-10 h-14 rounded-lg object-cover border border-white/10 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-14 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
                                <Film className="w-4 h-4 text-zinc-600" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-white text-sm truncate max-w-[200px]">
                                  {m.title}
                                </span>
                                {m.isFeatured && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                                    Featured
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-400">
                                {m.ageRating} • {m.language}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {(m.genres || []).slice(0, 3).map((g) => (
                              <span
                                key={g.id}
                                className="px-2 py-0.5 rounded-md bg-white/[0.05] text-zinc-300 border border-white/[0.06]"
                              >
                                {g.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-zinc-300 whitespace-nowrap">{Math.floor(m.durationMinutes / 60)}h {m.durationMinutes % 60}m</td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-medium ${
                              m.status === 'now_showing'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : m.status === 'coming_soon'
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : 'bg-zinc-500/15 text-zinc-400 border border-zinc-500/30'
                            }`}
                          >
                            {m.status === 'now_showing'
                              ? 'Now Showing'
                              : m.status === 'coming_soon'
                              ? 'Coming Soon'
                              : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-zinc-300 font-medium">{m.showtimeCount}</td>
                        <td className="py-3 pr-3">
                          <div className="flex gap-2">
                            {[['Poster', m.posterPath], ['Backdrop', m.backdropPath]].map(([label, path]) => (
                              <span key={label} className="inline-grid justify-items-center gap-1 text-[10px] text-zinc-300" aria-label={label + (path ? ' available' : ' missing')}>
                                <span className={'rounded-lg border px-2 py-1 ' + (path ? 'border-emerald-500/30 text-emerald-300' : 'border-white/10 text-zinc-500')}><Image size={15} aria-hidden="true" /></span>
                                {label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewMovie(m)}
                              className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300"
                              title="Preview details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200"
                              title="Edit movie"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setRemoveError(''); setRemoval(m); }}
                              className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                              title="Archive / Delete movie"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <AdminPagination page={page} limit={pageSize} total={total} onPageChange={(page) => change({ page })} pageSizes={[5, 10, 20]} onPageSizeChange={(size) => { setPageSize(size); change({ page: 1 }); }} />
          </>
        )}
      </div>

      {/* Preview Modal */}
      {previewMovie && (
        <AdminDialog title="Movie details" onClose={() => setPreviewMovie(null)}>
            <div className="relative h-48 bg-zinc-900">
              {previewMovie.backdropPath && (
                <img
                  src={previewMovie.backdropPath}
                  alt={previewMovie.title}
                  className="w-full h-full object-cover opacity-75"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#121217] via-black/40 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-end gap-4">
                {previewMovie.posterPath && (
                  <img
                    src={previewMovie.posterPath}
                    alt={previewMovie.title}
                    className="w-16 h-24 rounded-lg object-cover border border-white/20 shadow-lg"
                  />
                )}
                <div>
                  <h3 className="text-xl font-bold text-white">{previewMovie.title}</h3>
                  <p className="text-xs text-zinc-300">
                    {previewMovie.ageRating} • {previewMovie.durationMinutes} min •{' '}
                    {formatDatePkt(previewMovie.releaseDate)}
                  </p>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-3 text-xs text-zinc-300">
              <p className="leading-relaxed">{previewMovie.description}</p>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.08]">
                <div>
                  <span className="text-zinc-500">Director:</span>{' '}
                  <span className="text-white">{previewMovie.director || '—'}</span>
                </div>
                <div>
                  <span className="text-zinc-500">Language:</span>{' '}
                  <span className="text-white">{previewMovie.language}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-zinc-500">Cast:</span>{' '}
                  <span className="text-white">{previewMovie.cast || '—'}</span>
                </div>
              </div>
            </div>
        </AdminDialog>
      )}

      {/* Add / Edit Movie Modal */}
      {modalOpen && (
        <AdminDialog title={editingMovie ? 'Edit Movie: ' + editingMovie.title : 'Add New Movie'} onClose={closeForm} busy={saving}>
          {modalError && <AdminNotice error>{modalError}</AdminNotice>}
            <form onSubmit={handleSave} onChange={() => setDirty(true)} className="space-y-4 text-sm">
              <fieldset disabled={saving} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="movie-title" className="block text-zinc-400 mb-1">Title *</label>
                  <input id="movie-title"
                    required
                    minLength={2}
                    maxLength={200}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="movie-duration" className="block text-zinc-400 mb-1">Duration (min) *</label>
                  <input id="movie-duration"
                      type="number"
                      min={30}
                      max={400}
                      required
                      value={form.durationMinutes}
                      onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="movie-age-rating" className="block text-zinc-400 mb-1">Age Rating</label>
                  <select id="movie-age-rating"
                      value={form.ageRating}
                      onChange={(e) => setForm({ ...form, ageRating: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                    >
                      {['G', 'PG', 'PG-13', 'R', '16+', '18+'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="movie-description" className="block text-zinc-400 mb-1">Synopsis / Description *</label>
                  <textarea id="movie-description"
                  rows={3}
                  required
                  minLength={10}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="movie-release" className="block text-zinc-400 mb-1">Release Date *</label>
                  <input id="movie-release"
                    type="date"
                    required
                    value={form.releaseDate}
                    onChange={(e) => setForm({ ...form, releaseDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="movie-language" className="block text-zinc-400 mb-1">Language</label>
                  <input id="movie-language"
                    value={form.language}
                    required
                    maxLength={60}
                    onChange={(e) => setForm({ ...form, language: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="movie-director" className="block text-zinc-400 mb-1">Director</label>
                  <input id="movie-director"
                    value={form.director}
                    maxLength={200}
                    onChange={(e) => setForm({ ...form, director: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="movie-cast" className="block text-zinc-400 mb-1">Cast</label>
                  <input id="movie-cast"
                    value={form.cast}
                    onChange={(e) => setForm({ ...form, cast: e.target.value })}
                    placeholder="Actor 1, Actor 2..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="movie-trailer" className="block text-zinc-400 mb-1">Trailer URL</label>
                  <input id="movie-trailer"
                    ref={trailerInput}
                    value={form.trailerUrl}
                    maxLength={500}
                    inputMode="url"
                    aria-invalid={trailerInvalid || undefined}
                    aria-describedby="movie-trailer-help"
                    onChange={(e) => setForm({ ...form, trailerUrl: e.target.value })}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white aria-invalid:border-red-500"
                  />
                  <p id="movie-trailer-help" className={`mt-1 text-xs ${trailerInvalid ? 'text-red-300' : 'text-zinc-400'}`}>
                    {trailerInvalid ? 'Enter a valid YouTube watch, share, or embed URL.' : 'Optional. YouTube watch, share, and embed links are accepted.'}
                  </p>
                </div>
              </div>

              {/* Status & Homepage Featured */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div>
                  <label htmlFor="movie-status" className="block text-zinc-400 mb-1">Release Status</label>
                  <select id="movie-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  >
                    <option value="now_showing">Now Showing</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="inactive">Archived (Inactive)</option>
                  </select>
                </div>
                <div className="flex items-center gap-2.5 pt-5">
                  <input
                    id="movie-featured-cb"
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="w-4 h-4 accent-[#E50914]"
                  />
                  <label htmlFor="movie-featured-cb" className="text-zinc-200 font-medium">
                    Feature on Homepage Hero
                  </label>
                </div>
                <div>
                  <label htmlFor="movie-featured-order" className="block text-zinc-400 mb-1">Featured Order</label>
                  <input id="movie-featured-order"
                    type="number"
                    min={1}
                    value={form.featuredOrder}
                    onChange={(e) => setForm({ ...form, featuredOrder: e.target.value })}
                    placeholder="Optional (1, 2...)"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                  />
                </div>
              </div>

              {/* Genres */}
              <div>
                <label className="block text-zinc-400 mb-1.5">Genres</label>
                <div className="flex flex-wrap gap-2">
                  {genres.map((g) => {
                    const selected = form.genreIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGenre(g.id)}
                        aria-pressed={selected}
                        className={`px-3 py-1 rounded-lg border text-xs transition-colors ${
                          selected
                            ? 'bg-[#E50914]/20 border-[#E50914] text-white'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_1.45fr]">
                <AdminImageField name="movie-poster" label="Poster" file={files.poster} current={form.posterPath} required onChange={(poster) => { setFiles((previous) => ({ ...previous, poster })); setDirty(true); }} />
                <AdminImageField name="movie-backdrop" label="Backdrop" file={files.backdrop} current={form.backdropPath} wide required onChange={(backdrop) => { setFiles((previous) => ({ ...previous, backdrop })); setDirty(true); }} />
              </div>
              <AdminBackdropPreview
                movie={{ ...form, title: form.title || 'Movie title', genres: genres.filter((genre) => form.genreIds.includes(genre.id)) }}
                file={files.backdrop}
                disabled={saving}
                onChange={(backdropPositionX, backdropPositionY) => {
                  if (backdropPositionX === form.backdropPositionX && backdropPositionY === form.backdropPositionY) return;
                  setForm((previous) => ({ ...previous, backdropPositionX, backdropPositionY }));
                  setDirty(true);
                }}
              />
              </fieldset>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl border border-white/10 text-zinc-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#c90812] text-white font-semibold disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingMovie ? 'Save Changes' : 'Create Movie'}
                </button>
              </div>
            </form>
        </AdminDialog>
      )}
      {removal && <AdminConfirm title="Archive or delete movie?" busy={removing} error={removeError} onCancel={() => setRemoval(null)} onConfirm={handleDeleteOrArchive}>“{removal.title}” will be archived if it has linked screenings. The server verifies whether it can be removed.</AdminConfirm>}
      {discardOpen && <AdminConfirm title="Discard movie changes?" onCancel={() => setDiscardOpen(false)} onConfirm={() => { setDiscardOpen(false); setModalOpen(false); }}>Your unsaved movie changes will be lost.</AdminConfirm>}
    </AdminLayout>
  );
}
