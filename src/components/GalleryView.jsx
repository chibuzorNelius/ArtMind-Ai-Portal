import { useMemo, useState } from 'react';
import { Heart, Search, SlidersHorizontal, Sparkles, X, ArrowRight, RotateCcw } from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { CORE_CATEGORIES } from '../utils/catalogueEngine.js';

const EXAMPLE_QUERIES = [
  'Paintings with blue and gold',
  'Peaceful mountain landscapes',
  'Abstract art with energetic brushstrokes',
  'Renaissance religious paintings',
  'Portraits with warm colors',
];

export function GalleryView({
  artworks,
  filteredArtworks,
  facets,
  filters,
  onFilterChange,
  onResetFilters,
  onSearchSubmit,
  searchMeta,
  searchLoading,
  favoriteIds,
  onToggleFavorite,
  onOpenArtwork,
  onNavigate,
  loading,
  error,
}) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  const heroWorks = useMemo(() => {
    const picks = ['art-001', 'art-027', 'art-049', 'art-068', 'art-091']
      .map((id) => artworks.find((a) => a.id === id))
      .filter(Boolean);
    return picks.length ? picks : artworks.slice(0, 4);
  }, [artworks]);

  const activeHero = heroWorks[heroIndex % Math.max(1, heroWorks.length)];

  const hasActiveFilters = Boolean(
    filters.query ||
      filters.category !== 'All' ||
      filters.style !== 'All' ||
      filters.artist !== 'All' ||
      filters.medium !== 'All' ||
      filters.colorFamily !== 'All',
  );

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    onSearchSubmit(filters.query);
  };

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-8 pt-8 pb-16">
      {/* Exhibition Marquee Hero */}
      {activeHero && (
        <section
          aria-label="Featured Exhibition"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch border-b border-[#E5DFD3] pb-12 mb-10"
        >
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-4">
                Exhibition Catalogue · {artworks.length} Verified Public-Domain Works
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-medium leading-[1.05] text-[#1C1917] text-balance mb-5">
                Curatorial discovery across six centuries of painting
              </h1>
              <p className="text-[15px] sm:text-base text-[#57534E] leading-relaxed max-w-xl mb-8">
                Explore verified museum masterworks spanning Abstraction, Landscape, Floral Studies,
                Still Life, Portraiture, and Sacred Art—paired with multimodal recognition and
                grounded art-historical analysis.
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenArtwork(activeHero)}
                  className="px-6 py-3 text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Inspect Featured Work</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('recognition')}
                  className="px-5 py-3 text-sm font-medium border border-[#D6CEBE] text-[#1C1917] hover:bg-[#F3EFE7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Upload Painting for AI Analysis
                </button>
              </div>

              {heroWorks.length > 1 && (
                <div className="pt-4 border-t border-[#E5DFD3] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[#78716C] truncate">
                      Spotlight · {activeHero.accessionNumber}
                    </p>
                    <p className="font-display text-lg font-medium text-[#1C1917] truncate">
                      {activeHero.title} — {activeHero.artist}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {heroWorks.map((hw, idx) => (
                      <button
                        key={hw.id}
                        type="button"
                        onClick={() => setHeroIndex(idx)}
                        aria-label={`Show spotlight artwork ${idx + 1}: ${hw.title}`}
                        className={`w-7 h-7 font-mono-tabular text-xs border transition-colors cursor-pointer ${
                          idx === heroIndex % heroWorks.length
                            ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917]'
                            : 'bg-transparent text-[#57534E] border-[#D6CEBE] hover:border-[#1C1917]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={() => onOpenArtwork(activeHero)}
              aria-label={`Open details for ${activeHero.title} by ${activeHero.artist}`}
              className="group flex flex-col justify-between w-full h-full min-h-[320px] lg:min-h-[430px] bg-[#141210] p-5 sm:p-6 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
            >
              <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                <img
                  src={activeHero.imagePath}
                  alt={`${activeHero.title} by ${activeHero.artist}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[350px] w-auto object-contain transition-transform duration-500 ease-gallery group-hover:scale-[1.02]"
                />
              </div>
              <div className="pt-4 flex items-center justify-between text-xs text-[#D6CEBE] gap-4 shrink-0">
                <span className="truncate">
                  Fig. {(heroIndex % heroWorks.length) + 1} — {activeHero.title} ({activeHero.date})
                </span>
                <span className="font-mono-tabular shrink-0 text-[#A8A29E]">
                  {activeHero.sourceName}
                </span>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* Search & Natural-Language Discovery */}
      <section aria-label="Search and Filters" className="mb-10 space-y-5">
        <form onSubmit={handleSearchFormSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="gallery-search-input" className="sr-only">
              Search paintings by title, artist, color, mood, or style
            </label>
            <Search
              className="w-4 h-4 text-[#78716C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="gallery-search-input"
              type="search"
              value={filters.query}
              onChange={(e) => onFilterChange('query', e.target.value)}
              placeholder='Search by artist, medium, or expression (e.g. "Paintings with blue and gold")'
              className="w-full pl-11 pr-10 py-3 bg-[#F3EFE7] border border-[#D6CEBE] text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A] focus:bg-[#FBF9F5] transition-colors"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onFilterChange('query', '')}
                aria-label="Clear search text"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={searchLoading}
            className="px-5 py-3 text-sm font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{searchLoading ? 'Interpreting...' : 'Smart Search'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((p) => !p)}
            aria-expanded={showAdvancedFilters}
            className="px-4 py-3 text-sm font-medium border border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F3EFE7] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Refine Filters</span>
          </button>
        </form>

        {/* Natural-language prompt suggestions */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#57534E]">
          <span className="text-[#78716C]">Try asking:</span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                onFilterChange('query', example);
                onSearchSubmit(example);
              }}
              className="underline decoration-[#D6CEBE] underline-offset-4 hover:text-[#1E3A8A] hover:decoration-[#1E3A8A] transition-colors cursor-pointer"
            >
              {example}
            </button>
          ))}
        </div>

        {/* Transparent search interpretation note */}
        {searchMeta && filters.query && (
          <div className="border border-[#E5DFD3] bg-[#F3EFE7] px-4 py-3 text-xs text-[#44403C] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-medium text-[#1C1917]">{searchMeta.method}: </span>
              <span>{searchMeta.intent?.explanation}</span>
            </div>
            {searchMeta.aiWarning && (
              <span className="text-[#9A3412]">{searchMeta.aiWarning}</span>
            )}
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5DFD3]" role="tablist" aria-label="Artwork Categories">
          <button
            type="button"
            role="tab"
            aria-selected={filters.category === 'All'}
            onClick={() => onFilterChange('category', 'All')}
            className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filters.category === 'All'
                ? 'bg-[#1C1917] text-[#FBF9F5]'
                : 'bg-[#F3EFE7] text-[#57534E] hover:text-[#1C1917] hover:bg-[#EBE6DF]'
            }`}
          >
            All ({artworks.length})
          </button>
          {CORE_CATEGORIES.map((cat) => {
            const count = facets.categories.find((c) => c.name === cat)?.count ?? 0;
            const active = filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange('category', cat)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1C1917] text-[#FBF9F5]'
                    : 'bg-[#F3EFE7] text-[#57534E] hover:text-[#1C1917] hover:bg-[#EBE6DF]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Multi-facet Filter Controls */}
        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 p-5 bg-[#F3EFE7] border border-[#E5DFD3]">
            <div>
              <label htmlFor="filter-style" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Art Movement / Style
              </label>
              <select
                id="filter-style"
                value={filters.style}
                onChange={(e) => onFilterChange('style', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="All">All movements</option>
                {facets.styles.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-artist" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Artist
              </label>
              <select
                id="filter-artist"
                value={filters.artist}
                onChange={(e) => onFilterChange('artist', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="All">All artists</option>
                {facets.artists.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name} ({a.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-medium" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Medium / Support
              </label>
              <select
                id="filter-medium"
                value={filters.medium}
                onChange={(e) => onFilterChange('medium', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="All">All supports</option>
                {facets.supports.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name} ({m.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-color" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Dominant Pigment
              </label>
              <select
                id="filter-color"
                value={filters.colorFamily}
                onChange={(e) => onFilterChange('colorFamily', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="All">All color families</option>
                {facets.colorFamilies.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-sort" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Sort Collection
              </label>
              <select
                id="filter-sort"
                value={filters.sortBy}
                onChange={(e) => onFilterChange('sortBy', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917]"
              >
                <option value="relevance">Curated / Relevance</option>
                <option value="title">Title (A–Z)</option>
                <option value="artist">Artist (A–Z)</option>
                <option value="date-asc">Chronological (Oldest first)</option>
                <option value="date-desc">Chronological (Newest first)</option>
                <option value="popularity">Most Viewed</option>
              </select>
            </div>
          </div>
        )}

        {/* Result Count & Quick Sort / Reset Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-[#57534E]">
          <p className="font-mono-tabular text-xs" data-testid="gallery-result-count">
            Showing <span className="font-semibold text-[#1C1917]">{filteredArtworks.length}</span> of{' '}
            <span>{artworks.length}</span> curated paintings
          </p>

          <div className="flex items-center gap-4">
            {!showAdvancedFilters && (
              <div className="flex items-center gap-2">
                <label htmlFor="inline-sort" className="text-xs text-[#78716C]">
                  Sort:
                </label>
                <select
                  id="inline-sort"
                  value={filters.sortBy}
                  onChange={(e) => onFilterChange('sortBy', e.target.value)}
                  className="text-xs bg-transparent border-b border-[#D6CEBE] py-1 text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="relevance">Curated / Relevance</option>
                  <option value="title">Title (A–Z)</option>
                  <option value="artist">Artist (A–Z)</option>
                  <option value="date-asc">Earliest Date</option>
                  <option value="date-desc">Latest Date</option>
                  <option value="popularity">Most Viewed</option>
                </select>
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-medium text-[#9A3412] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Loading / Error / Empty / Masonry Collection Grid */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7" aria-busy="true">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-3 animate-pulse">
              <div className="bg-[#EBE6DF] h-72 w-full" />
              <div className="h-4 bg-[#EBE6DF] w-3/4" />
              <div className="h-3 bg-[#EBE6DF] w-1/2" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="border border-[#9A3412]/30 bg-[#F3EFE7] p-8 text-center">
          <p className="font-display text-2xl text-[#1C1917] mb-2">Unable to load collection</p>
          <p className="text-sm text-[#57534E] mb-4">{error}</p>
        </div>
      )}

      {!loading && !error && filteredArtworks.length === 0 && (
        <div className="border border-[#E5DFD3] bg-[#F3EFE7]/60 p-12 text-center">
          <p className="font-display text-3xl text-[#1C1917] mb-2">No paintings match those criteria</p>
          <p className="text-sm text-[#57534E] max-w-md mx-auto mb-6">
            Try broadening your pigment filter, switching movements, or resetting to browse all{' '}
            {artworks.length} public-domain works.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-5 py-2.5 text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      )}

      {!loading && !error && filteredArtworks.length > 0 && (
        <section
          aria-label="Painting Catalogue"
          data-testid="gallery-grid"
          className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-7 space-y-7"
        >
          {filteredArtworks.map((artwork) => {
            const isFav = favoriteIds.has(artwork.id);
            const ratio =
              artwork.imageWidth && artwork.imageHeight
                ? `${artwork.imageWidth} / ${artwork.imageHeight}`
                : '4 / 3';

            return (
              <article
                key={artwork.id}
                className="break-inside-avoid group relative border-b border-[#E5DFD3] pb-5"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onOpenArtwork(artwork)}
                    aria-label={`Inspect ${artwork.title} by ${artwork.artist}`}
                    className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
                  >
                    <ArtworkImage
                      src={artwork.imagePath}
                      alt={`${artwork.title} by ${artwork.artist}`}
                      title={artwork.title}
                      artist={artwork.artist}
                      aspectRatio={ratio}
                      imgClassName="group-hover:scale-[1.03]"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(artwork)}
                    aria-label={isFav ? `Remove ${artwork.title} from favorites` : `Save ${artwork.title} to favorites`}
                    aria-pressed={isFav}
                    className={`absolute top-3 right-3 w-9 h-9 flex items-center justify-center border transition-all duration-150 cursor-pointer ${
                      isFav
                        ? 'bg-[#9A3412] text-[#FBF9F5] border-[#9A3412]'
                        : 'bg-[#FBF9F5]/90 text-[#1C1917] border-[#D6CEBE] opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#1C1917] hover:text-[#FBF9F5]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                </div>

                <div className="pt-3.5 space-y-1">
                  <button
                    type="button"
                    onClick={() => onOpenArtwork(artwork)}
                    className="text-left block w-full cursor-pointer"
                  >
                    <h2 className="font-display text-xl font-medium text-[#1C1917] leading-snug group-hover:text-[#1E3A8A] transition-colors">
                      {artwork.title}
                    </h2>
                  </button>

                  <p className="text-sm text-[#44403C]">{artwork.artist}</p>

                  <p className="text-xs text-[#78716C] flex flex-wrap items-center gap-x-1.5">
                    <span>{artwork.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{artwork.style}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{artwork.date}</span>
                  </p>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
