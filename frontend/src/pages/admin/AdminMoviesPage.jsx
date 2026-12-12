import { useCallback, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Clapperboard, Eye, Film, Pencil, Play, Plus, RotateCcw, Star, Trash2 } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { AdminButton, AdminConfirm, AdminDialog, AdminKpiCard, formatDatePkt } from '../../components/admin/AdminUi';
import { useToasts } from '../../components/Toasts';
import { isRequestUnavailable } from '../../services/api';
import { AdminPosterThumbnail, AdminQueryState, AdminSearch, AdminSelect, AdminStatus, AdminTable, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import MovieImage from '../../components/MovieImage';
import { deleteAdminMovie, fetchAdminGenres, fetchAdminMovies } from '../../services/adminService';
import { formatDuration } from '../../utils/formatters';

const defaults = { page: 1, limit: 7, status: 'all', genre: 'all', featured: 'all', sort: 'newest' };
const statuses = [['all', 'All statuses'], ['now_showing', 'Now Showing'], ['coming_soon', 'Coming Soon'], ['inactive', 'Archived']];
const sorting = [['newest', 'Newest first'], ['featured', 'Featured rank'], ['title', 'Title (A–Z)'], ['release', 'Release date']];

function MoviePreview({ movie, close }) {
  return <AdminDialog title="Movie details" onClose={close}>
    <MovieImage src={movie.backdropPath} alt="" className="mb-3 max-h-52 w-full rounded-xl object-cover" />
    <h3 className="text-xl font-bold">{movie.title}</h3>
    <p className="my-2 text-sm text-zinc-300">{movie.description}</p>
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {[['Director', movie.director], ['Cast', movie.cast], ['Language', movie.language], ['Age Rating', movie.ageRating],
        ['Release Date', formatDatePkt(movie.releaseDate)], ['Showtimes', movie.showtimeCount],
        ['Artwork', [movie.posterPath && 'Poster', movie.backdropPath && 'Backdrop', movie.titleLogoPath && 'Title logo'].filter(Boolean).join(', ')]]
        .map(([label, value]) => <div key={label}><dt className="text-zinc-400">{label}</dt><dd>{value || value === 0 ? value : '—'}</dd></div>)}
    </dl>
  </AdminDialog>;
}

export default function AdminMoviesPage() {
  const [params] = useSearchParams();
  const { notify } = useToasts();
  const { filters, search, setSearch, change, reset } = useAdminFilters(defaults);
  const load = useCallback(() => fetchAdminMovies(filters), [filters]);
  const query = useAdminQuery(load);
  const genreQuery = useAdminQuery(fetchAdminGenres);
  const [preview, setPreview] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const { movies = [], total = 0, stats } = query.data ?? {};

  async function remove() {
    setRemoving(true);
    setRemoveError('');
    try {
      const result = await deleteAdminMovie(removal.id);
      setRemoval(null);
      notify(result.message, { tone: result.archived ? 'warning' : 'success' });
      if (movies.length === 1 && filters.page > 1) change({ page: filters.page - 1 });
      else query.retry();
    } catch (error) {
      if (isRequestUnavailable(error)) notify('Movie removal could not be confirmed. Please try again.', { tone: 'error' });
      else setRemoveError(error.message);
    }
    finally { setRemoving(false); }
  }

  if (params.get('create') === '1') return <Navigate to="/admin/movies/new" replace />;
  if (params.has('edit')) return <Navigate to={'/admin/movies/' + encodeURIComponent(params.get('edit')) + '/edit'} replace />;

  const rows = movies.map((movie, index) => ({ ...movie, number: (filters.page - 1) * filters.limit + index + 1 }));
  const columns = [
    ['#', (row) => row.number, '2.25rem'],
    ['Movie', (row) => <div className="flex min-w-0 items-center gap-2">
      <AdminPosterThumbnail poster={row.posterPath} />
      <div className="min-w-0"><p className="admin-table-title font-semibold text-white" title={row.title}>{row.title}</p>
        <p className="admin-table-description text-xs text-zinc-400" title={row.description}>{row.description}</p></div>
    </div>],
    ['Genre', (row) => <div className="flex flex-wrap gap-1">
      {row.genres.map(({ id, name }) => <span key={id} className="rounded-full bg-white/8 px-2 py-0.5 text-xs">{name}</span>)}
    </div>, '9rem'],
    ['Duration', (row) => formatDuration(row.durationMinutes), '4.5rem'],
    ['Release Date', (row) => formatDatePkt(row.releaseDate), '6.5rem'],
    ['Status', (row) => <AdminStatus status={row.status} label={statuses.find(([status]) => status === row.status)?.[1]} />, '7rem'],
    ['Featured', (row) => row.isFeatured ? <AdminStatus status="featured" label="Featured" /> : '—', '5.75rem'],
    ['Actions', (row) => <div className="admin-table-actions">
      <AdminButton icon={Eye} className="admin-action" title="Preview details" aria-label={'View ' + row.title} onClick={() => setPreview(row)} />
      <AdminButton icon={Pencil} className="admin-action" title="Edit movie" aria-label={'Edit ' + row.title} to={'/admin/movies/' + row.id + '/edit'} />
      <AdminButton icon={Trash2} className="admin-action admin-action-danger" title="Archive / Delete movie"
        aria-label={'Archive or delete ' + row.title} onClick={() => { setRemoveError(''); setRemoval(row); }} />
    </div>, '7.125rem'],
  ];

  return <AdminLayout pageTitle="Movies" heading={<AdminOperationHeading title="Movies" description="Manage your movie catalogue, artwork and release status." />}>
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        ['Total Movies', stats?.total_movies, Film, stats ? stats.inactive_count + ' archived' : ''],
        ['Now Showing', stats?.now_showing, Play], ['Coming Soon', stats?.coming_soon, CalendarDays],
        ['Featured Movies', stats?.featured_count, Star],
      ].map(([label, value, icon, subtext]) => <AdminKpiCard key={label} variant="operations" label={label} value={value ?? '—'} icon={icon} subtext={subtext} />)}
    </div>
    <AdminQueryState query={genreQuery} label="Loading genres…" />
    <div className="admin-operations-filters mb-4">
      <AdminSearch value={search} onChange={setSearch} label="Search movies" placeholder="Title or director" />
      <AdminSelect label="Movie status" value={filters.status} onChange={(status) => change({ status })} options={statuses} />
      <AdminSelect label="Movie genre" value={filters.genre} onChange={(genre) => change({ genre })}
        options={ [['all', 'All genres'], ...(genreQuery.data?.genres ?? []).map(({ slug, name }) => [slug, name])] } />
      <AdminSelect label="Featured status" value={filters.featured} onChange={(featured) => change({ featured })}
        options={[['all', 'All movies'], ['true', 'Featured only'], ['false', 'Not featured']]} />
      <AdminSelect label="Sort movies" value={filters.sort} onChange={(sort) => change({ sort })} options={sorting} />
      <AdminButton icon={RotateCcw} onClick={() => reset()}>Reset</AdminButton>
      <AdminButton variant="primary" icon={Plus} to="/admin/movies/new">Add Movie</AdminButton>
    </div>
    <AdminQueryState query={query} label="Loading movies…" />
    {!query.loading && query.data && <AdminTable rows={rows} columns={columns} empty="No movies match your filters."
      minWidth="51rem" pagination={{ page: filters.page, limit: filters.limit, total, onPageChange: (page) => change({ page }),
        pageSizes: [7, 10, 20], onPageSizeChange: (limit) => change({ limit }) }} />}
    {preview && <MoviePreview movie={preview} close={() => setPreview(null)} />}
    {removal && <AdminConfirm title="Archive or delete movie?" onCancel={() => setRemoval(null)} onConfirm={remove}
      busy={removing} error={removeError}>“{removal.title}” will be archived if it has linked screenings. The server verifies whether it can be removed.</AdminConfirm>}
  </AdminLayout>;
}
