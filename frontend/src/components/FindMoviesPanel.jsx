import { Search, RotateCcw } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'now_showing', label: 'Now Showing' },
  { value: 'coming_soon', label: 'Coming Soon' },
];

export default function FindMoviesPanel({
  query,
  onQueryChange,
  genres = [],
  selectedGenre,
  onGenreChange,
  selectedStatus,
  onStatusChange,
  onClear,
  hasActiveFilters,
}) {
  return (
    <aside
      className="cv-glass-card rounded-2xl p-5 flex flex-col gap-4"
      aria-label="Find Movies"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">Find Movies</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#FF2632] hover:underline"
          >
            <RotateCcw size={12} /> Clear filters
          </button>
        )}
      </div>

      {/* Search by title */}
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search movies..."
          aria-label="Search movies by title"
          className="cv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm"
        />
      </div>

      {/* Genres */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
          Genres
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onGenreChange('all')}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              selectedGenre === 'all'
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-white/5 border-white/15 text-neutral-300 hover:text-white'
            }`}
          >
            All
          </button>
          {genres.map((g) => {
            const active = selectedGenre === g.slug;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onGenreChange(g.slug)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-[#E50914] border-[#E50914] text-white'
                    : 'bg-white/5 border-white/15 text-neutral-300 hover:text-white'
                }`}
              >
                {g.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Status Filter */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
          Availability
        </p>
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((opt) => {
            const active = selectedStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStatusChange(opt.value)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-white/5 border-white/15 text-neutral-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
