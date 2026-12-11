import { useCallback, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Clapperboard, Image, Info, Star } from 'lucide-react';
import { AdminEditPanel, AdminEditor, useAdminLeaveGuard } from '../../components/admin/AdminEditor';
import { AdminFormActions, AdminImageField, AdminNotice } from '../../components/admin/AdminUi';
import { useAdminToasts } from '../../components/admin/AdminToasts';
import { AdminField, AdminQueryState, AdminSelect, control, useAdminQuery } from '../../components/admin/AdminWorkspace';
import AdminBackdropPreview from '../../components/admin/AdminBackdropPreview';
import { createAdminMovie, fetchAdminGenres, fetchAdminMovie, updateAdminMovie } from '../../services/adminService';
import { parseYouTubeTrailer } from '../../../../shared/youtubeTrailer.mjs';
import { titleLogoDefaults } from '../../../../shared/titleLogoSettings.mjs';

const parent = { to: '/admin/movies', label: 'Movies' };
const statusOptions = [['now_showing', 'Now Showing'], ['coming_soon', 'Coming Soon'], ['inactive', 'Archived (Inactive)']];
const textFields = [
  ['releaseDate', 'Release Date', { id: 'movie-release', type: 'date', required: true }],
  ['language', 'Language', { id: 'movie-language', required: true, maxLength: 60 }],
  ['director', 'Director', { id: 'movie-director', maxLength: 200 }],
  ['cast', 'Cast', { id: 'movie-cast' }],
];
const artwork = [
  ['poster', 'Poster', 'posterPath', false, true],
  ['backdrop', 'Backdrop', 'backdropPath', true, true],
  ['titleLogo', 'Title Logo', 'titleLogoPath', true, false],
];

function movieForm(movie) {
  return {
    title: movie?.title ?? '', description: movie?.description ?? '', durationMinutes: movie?.durationMinutes ?? 120,
    releaseDate: movie?.releaseDate?.slice(0, 10) ?? '', ageRating: movie?.ageRating ?? 'PG-13',
    director: movie?.director ?? '', cast: movie?.cast ?? '', language: movie?.language ?? 'English', trailerUrl: movie?.trailerUrl ?? '',
    status: movie?.status ?? 'now_showing', isFeatured: movie?.isFeatured ?? false, featuredOrder: movie?.featuredOrder ?? '',
    genreIds: movie?.genres?.map(({ id }) => id) ?? [], posterPath: movie?.posterPath ?? '', backdropPath: movie?.backdropPath ?? '',
    titleLogoPath: movie?.titleLogoPath ?? '', backdropPositionX: movie?.backdropPositionX ?? 50, backdropPositionY: movie?.backdropPositionY ?? 50,
    titleLogoScale: movie?.titleLogoScale ?? titleLogoDefaults.titleLogoScale,
    titleLogoPositionX: movie?.titleLogoPositionX ?? titleLogoDefaults.titleLogoPositionX,
    titleLogoPositionY: movie?.titleLogoPositionY ?? titleLogoDefaults.titleLogoPositionY,
  };
}

function MovieForm({ movie, genres }) {
  const [form, setForm] = useState(() => movieForm(movie));
  const [files, setFiles] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const trailer = useRef(null);
  const navigate = useNavigate();
  const { notify, clear } = useAdminToasts();
  const errorKey = `movie-save-${movie?.id ?? 'new'}`;
  const guard = useAdminLeaveGuard(dirty, saving);
  const invalidTrailer = Boolean(form.trailerUrl.trim() && !parseYouTubeTrailer(form.trailerUrl));
  const update = (values) => { setDirty(true); setForm((current) => ({ ...current, ...values })); };
  const input = (name, label, props = {}) => <AdminField key={name} label={label}>
    <input {...props} className={control} value={form[name]} onChange={(event) => update({ [name]: event.target.value })} />
  </AdminField>;

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    if (invalidTrailer) { trailer.current.focus(); return; }
    if ((!form.posterPath && !files.poster) || (!form.backdropPath && !files.backdrop)) {
      setError('A poster and backdrop are required.'); return;
    }
    setSaving(true);
    setError('');
    clear(errorKey);
    try {
      const payload = new FormData();
      for (const key of ['title', 'description', 'durationMinutes', 'releaseDate', 'ageRating', 'director', 'cast',
        'language', 'trailerUrl', 'status', 'isFeatured', 'featuredOrder']) payload.append(key, String(form[key]));
      payload.append('genreIds', JSON.stringify(form.genreIds));
      if (movie?.titleLogoPath && !form.titleLogoPath) payload.append('clearTitleLogo', 'true');
      for (const [key, file] of Object.entries(files)) if (file) payload.append(key, file);
      for (const axis of ['backdropPositionX', 'backdropPositionY']) {
        if (!movie || form[axis] !== (movie[axis] ?? 50)) payload.append(axis, String(form[axis]));
      }
      for (const [key, defaultValue] of Object.entries(titleLogoDefaults)) {
        if (!movie || form[key] !== (movie[key] ?? defaultValue)) payload.append(key, String(form[key]));
      }
      if (movie) await updateAdminMovie(movie.id, payload);
      else await createAdminMovie(payload);
      guard.finish(parent.to, movie ? 'Movie updated.' : 'Movie added.');
    } catch (failure) {
      const message = failure.message || 'Could not save this movie.';
      if (failure.status === 400) setError(message);
      else notify(message, { tone: 'error', key: errorKey });
    }
    finally { setSaving(false); }
  }

  return <>
    <form onSubmit={save} className="space-y-4 text-sm">
      <fieldset disabled={saving} className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(17rem,1fr)_minmax(0,2.1fr)]">
        <AdminEditPanel title="Movie Artwork" icon={Image}>
          <div className="space-y-3">
            {artwork.map(([key, label, path, wide, required]) => {
              const field = <AdminImageField key={key === 'titleLogo' ? form[path] || key : key} name={'movie-' + key} label={label}
                file={files[key]} current={form[path]} wide={wide} required={required} titleLogo={key === 'titleLogo'}
                onChange={(file) => { setDirty(true); setFiles((current) => ({ ...current, [key]: file })); }} />;
              return key === 'titleLogo' ? <details key={key} className="space-y-2">
                <summary className="cursor-pointer text-sm text-zinc-300">Title logo (optional)</summary>{field}
                {form.titleLogoPath && <button className="admin-button admin-button--secondary" type="button"
                  onClick={() => { setFiles((current) => ({ ...current, titleLogo: null })); update({ titleLogoPath: '' }); }}>Remove saved title logo</button>}
              </details> : field;
            })}
          </div>
        </AdminEditPanel>
        <div className="space-y-4">
          <AdminEditPanel title="Movie Details" icon={Info}>
            <div className="space-y-4">
              {input('title', 'Title *', { id: 'movie-title', required: true, minLength: 2, maxLength: 200 })}
              <AdminField label="Synopsis / Description *">
                <textarea id="movie-description" rows={3} className={control} required minLength={10} value={form.description}
                  onChange={(event) => update({ description: event.target.value })} />
              </AdminField>
              <fieldset className="min-w-0"><legend className="mb-1.5 text-xs text-zinc-300">Genres</legend>
                <div className="flex flex-wrap gap-2">{genres.map(({ id, name }) =>
                  <button key={id} type="button" aria-pressed={form.genreIds.includes(id)}
                    className="rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-xs aria-pressed:border-red-400 aria-pressed:bg-red-950"
                    onClick={() => update({ genreIds: form.genreIds.includes(id) ? form.genreIds.filter((value) => value !== id) : [...form.genreIds, id] })}>
                    {name}
                  </button>)}</div>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                {input('durationMinutes', 'Duration (min) *', { id: 'movie-duration', type: 'number', min: 30, max: 400, required: true })}
                <AdminSelect id="movie-age-rating" label="Age Rating" value={form.ageRating}
                  onChange={(ageRating) => update({ ageRating })} options={['G', 'PG', 'PG-13', 'R', '16+', '18+'].map((value) => [value, value])} />
                {textFields.map(([name, label, props]) => input(name, label, props))}
              </div>
              <AdminField label="Trailer URL">
                <input id="movie-trailer" ref={trailer} className={control} value={form.trailerUrl} maxLength={500}
                  inputMode="url" aria-invalid={invalidTrailer || undefined} aria-describedby="movie-trailer-help"
                  onChange={(event) => update({ trailerUrl: event.target.value })} />
              </AdminField>
              <p id="movie-trailer-help" className={invalidTrailer ? 'text-xs text-red-300' : 'text-xs text-zinc-400'}>
                {invalidTrailer ? 'Enter a valid YouTube watch, share, or embed URL.' : 'Optional YouTube watch, share or embed URL.'}
              </p>
            </div>
          </AdminEditPanel>
          <AdminEditPanel title="Release & Visibility" icon={Star}>
            <div className="grid items-end gap-3 sm:grid-cols-3">
              <AdminSelect id="movie-status" label="Release Status" value={form.status} onChange={(status) => update({ status })} options={statusOptions} />
              <label className="flex min-h-11 items-center gap-2"><input id="movie-featured-cb" type="checkbox" className="accent-red-600"
                checked={form.isFeatured} onChange={(event) => update({ isFeatured: event.target.checked })} /> Featured Movie</label>
              {input('featuredOrder', 'Featured Order', { id: 'movie-featured-order', type: 'number', min: 1 })}
            </div>
          </AdminEditPanel>
          <AdminBackdropPreview movie={{ ...form, title: form.title || 'Movie title', genres: genres.filter(({ id }) => form.genreIds.includes(id)) }}
            file={files.backdrop} titleLogoFile={files.titleLogo} disabled={saving} onLogoChange={update}
            onChange={(backdropPositionX, backdropPositionY) => update({ backdropPositionX, backdropPositionY })} />
        </div>
      </fieldset>
      <div className="admin-edit-footer">
        {error && <AdminNotice error>{error}</AdminNotice>}
        <AdminFormActions busy={saving} label={movie ? 'Save Changes' : 'Save Movie'} onCancel={() => navigate(parent.to)} />
      </div>
    </form>
    {guard.dialog}
  </>;
}

export default function AdminMovieEditorPage() {
  const { id } = useParams();
  const load = useCallback(async () => {
    const [{ genres }, detail] = await Promise.all([fetchAdminGenres(), id ? fetchAdminMovie(id) : null]);
    return { genres, movie: detail?.movie };
  }, [id]);
  const query = useAdminQuery(load);
  return <AdminEditor title={id ? 'Edit Movie' : 'Add Movie'} description={id ? 'Update catalogue details and artwork.' : 'Add a movie to the CineView catalogue.'}
    icon={Clapperboard} parent={parent}>
    <AdminQueryState query={query} label="Loading movie editor…" />
    {!query.loading && query.data && <MovieForm key={id ?? 'new'} {...query.data} />}
  </AdminEditor>;
}
