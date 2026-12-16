import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  ImagePlus,
  Lock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { CORE_CATEGORIES } from '../utils/catalogueEngine.js';

const EXAMPLE_QUERIES = [
  'Paintings with blue and gold',
  'Peaceful mountain landscapes',
  'Abstract art with energetic brushstrokes',
  'Renaissance religious paintings',
  'Portraits with warm colors',
];

const PAGE_BATCH_SIZE = 24;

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
  user,
  loading,
  error,
}) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH_SIZE);
  const [poppedFavId, setPoppedFavId] = useState('');
  const popTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
    };
  }, []);

  const heroWorks = useMemo(() => {
    const picks = ['art-001', 'art-027', 'art-049', 'art-068', 'art-091']
      .map((id) => artworks.find((a) => a.id === id))
      .filter(Boolean);
    return picks.length ? picks : artworks.slice(0, 4);
  }, [artworks]);

  const activeHero = heroWorks[heroIndex % Math.max(1, heroWorks.length)];

  // Reset pagination batch whenever filter criteria change
  useEffect(() => {
    setVisibleLimit(PAGE_BATCH_SIZE);
  }, [
    filters.query,
    filters.category,
    filters.style,
    filters.artist,
    filters.medium,
    filters.colorFamily,
    filters.sortBy,
  ]);

  const visibleArtworks = useMemo(
    () => filteredArtworks.slice(0, visibleLimit),
    [filteredArtworks, visibleLimit],
  );

  const hasMore = visibleArtworks.length < filteredArtworks.length;
  const remainingCount = Math.max(0, filteredArtworks.length - visibleArtworks.length);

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

  const handleFavoriteClick = (artwork) => {
    setPoppedFavId(artwork.id);
    onToggleFavorite(artwork);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => {
      setPoppedFavId((cur) => (cur === artwork.id ? '' : cur));
    }, 320);
  };

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-20">
      {/* Exhibition Marquee Hero */}
      {activeHero && (
        <section
          aria-label="Featured Exhibition"
          className="rounded-3xl bg-gradient-to-br from-[#F6F1E7] via-[#FBF9F5] to-[#EFE6D5] border border-[#E5DFD3] p-4 sm:p-8 lg:p-10 mb-8 sm:mb-10 shadow-[0_14px_40px_-24px_rgba(28,25,23,0.18)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 min-w-0 flex flex-col justify-between py-1">
              <div>
                <p className="font-mono-tabular text-[11px] sm:text-xs uppercase tracking-[0.18em] sm:tracking-[0.2em] text-[#9A3412] mb-2.5 sm:mb-3 break-words">
                  Exhibition Catalogue · {artworks.length} Public-Domain Masterworks
                </p>
                <h1 className="font-display text-[30px] sm:text-5xl lg:text-[54px] font-medium leading-[1.08] text-[#1C1917] text-balance mb-3.5 sm:mb-4 break-words">
                  Curatorial discovery across six centuries of painting
                </h1>
                <p className="text-[15px] sm:text-base text-[#44403C] leading-relaxed max-w-xl mb-7">
                  Explore verified museum collections spanning Abstraction, Landscape, Floral
                  Studies, Still Life, Portraiture, and Sacred Art—paired with visual recognition
                  and grounded art-historical inquiry.
                </p>
              </div>

              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenArtwork(activeHero)}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                  >
                    <span>Inspect Featured Work</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('recognition')}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl text-sm font-medium border border-[#D6CEBE] bg-white/80 text-[#1C1917] hover:bg-white hover:border-[#1E3A8A] transition-colors inline-flex items-center justify-center gap-2 sm:whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                    <span>Upload Painting for AI Analysis</span>
                    {!user && <Lock className="w-3.5 h-3.5 text-[#78716C] shrink-0" aria-hidden="true" />}
                  </button>
                </div>

                {heroWorks.length > 1 && (
                  <div className="pt-4 border-t border-[#DED5C5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-[#78716C] truncate">
                        Spotlight · {activeHero.accessionNumber}
                      </p>
                      <p className="font-display text-lg font-semibold text-[#1C1917] truncate">
                        {activeHero.title} — {activeHero.artist}
                      </p>
                      {activeHero.palette?.length > 0 && (
                        <div className="flex items-center gap-1 pt-0.5" aria-label="Spotlight palette">
                          {activeHero.palette.slice(0, 5).map((hex) => (
                            <span
                              key={hex}
                              className="w-4 h-2 rounded-xs border border-black/10"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {heroWorks.map((hw, idx) => {
                        const active = idx === heroIndex % heroWorks.length;
                        return (
                          <button
                            key={hw.id}
                            type="button"
                            onClick={() => setHeroIndex(idx)}
                            aria-label={`Show spotlight artwork ${idx + 1}: ${hw.title}`}
                            aria-pressed={active}
                            className={`w-9 h-9 rounded-lg font-mono-tabular text-xs border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] shadow-xs'
                                : 'bg-white/75 text-[#57534E] border-[#D6CEBE] hover:border-[#1C1917] hover:text-[#1C1917]'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 min-w-0">
              <button
                type="button"
                key={activeHero.id}
                onClick={() => onOpenArtwork(activeHero)}
                aria-label={`Open details for ${activeHero.title} by ${activeHero.artist}`}
                className="group flex flex-col justify-between w-full h-full min-h-[220px] sm:min-h-[300px] lg:min-h-[420px] rounded-2xl bg-gradient-to-br from-[#1C1917] via-[#24201C] to-[#141210] p-4 sm:p-7 text-left cursor-pointer shadow-[0_22px_48px_-18px_rgba(28,25,23,0.45)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] animate-fade-up"
              >
                <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden rounded-xl bg-black/25 p-2.5 sm:p-3">
                  <img
                    src={activeHero.imagePath}
                    alt={`${activeHero.title} by ${activeHero.artist}`}
                    referrerPolicy="no-referrer"
                    className="max-h-[210px] sm:max-h-[310px] lg:max-h-[340px] w-auto object-contain transition-transform duration-500 ease-gallery group-hover:scale-[1.03]"
                  />
                </div>
                <div className="pt-3.5 sm:pt-4 flex items-center justify-between text-xs text-[#E7E5E4] gap-3 shrink-0 min-w-0">
                  <span className="truncate min-w-0">
                    Fig. {(heroIndex % heroWorks.length) + 1} — {activeHero.title} ({activeHero.date})
                  </span>
                  <span className="font-mono-tabular shrink-0 text-[#A8A29E] max-w-[42%] truncate">
                    {activeHero.sourceName}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Search & Natural-Language Discovery */}
      <section aria-label="Search and Filters" className="mb-10 space-y-5">
        <form
          onSubmit={handleSearchFormSubmit}
          className="flex flex-col sm:flex-row gap-2.5 p-2 rounded-2xl bg-white border border-[#D6CEBE] shadow-[0_8px_24px_-16px_rgba(28,25,23,0.16)]"
        >
          <div className="relative flex-1 min-w-0">
            <label htmlFor="gallery-search-input" className="sr-only">
              Search paintings by title, artist, color, mood, or style
            </label>
            <Search
              className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="gallery-search-input"
              type="search"
              value={filters.query}
              onChange={(e) => onFilterChange('query', e.target.value)}
              placeholder='Search by artist, color, or mood…'
              className="w-full min-w-0 pl-10 pr-10 py-2.5 rounded-xl bg-transparent text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onFilterChange('query', '')}
                aria-label="Clear search text"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#78716C] hover:text-[#1C1917] hover:bg-[#F3EFE7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <button
              type="submit"
              disabled={searchLoading}
              className="flex-1 sm:flex-none px-4 sm:px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-[#1E3A8A] to-[#2648A6] text-[#FBF9F5] hover:from-[#172554] hover:to-[#1E3A8A] disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{searchLoading ? 'Interpreting…' : 'Smart Search'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((p) => !p)}
              aria-expanded={showAdvancedFilters}
              className={`flex-1 sm:flex-none px-3.5 sm:px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                showAdvancedFilters
                  ? 'border-[#1C1917] bg-[#1C1917] text-[#FBF9F5]'
                  : 'border-[#D6CEBE] bg-[#F3EFE7]/75 text-[#1C1917] hover:bg-[#EBE6DF]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Refine Filters</span>
            </button>
          </div>
        </form>

        {/* Natural-language prompt suggestions */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#57534E] px-1">
          <span className="text-[#78716C] font-medium">Try asking:</span>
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
          <div className="rounded-xl border border-[#D6CEBE] bg-[#F3EFE7] px-4 py-3 text-xs text-[#44403C] flex flex-wrap items-center justify-between gap-2 animate-fade-up">
            <div>
              <span className="font-semibold text-[#1E3A8A]">{searchMeta.method}: </span>
              <span>{searchMeta.intent?.explanation}</span>
            </div>
            <div className="flex items-center gap-3">
              {searchMeta.aiWarning && (
                <span className="text-[#9A3412] font-medium">{searchMeta.aiWarning}</span>
              )}
              {searchMeta.needsAuthForAi && !user && (
                <button
                  type="button"
                  onClick={() => onNavigate('signin')}
                  className="font-medium text-[#1E3A8A] hover:underline cursor-pointer shrink-0"
                >
                  Sign in for AI Smart Search
                </button>
              )}
            </div>
          </div>
        )}

        {/* Category Filter Tabs */}
        <div
          className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5DFD3]"
          role="tablist"
          aria-label="Artwork Categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filters.category === 'All'}
            onClick={() => onFilterChange('category', 'All')}
            className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-medium transition-all max-w-full whitespace-nowrap shrink-0 cursor-pointer ${
              filters.category === 'All'
                ? 'bg-[#1C1917] text-[#FBF9F5] shadow-xs'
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
                className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-medium transition-all max-w-full whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1E3A8A] text-[#FBF9F5] shadow-xs'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 p-5 rounded-2xl bg-[#F3EFE7]/90 border border-[#E5DFD3] animate-fade-up">
            <div>
              <label htmlFor="filter-style" className="block text-xs font-medium text-[#57534E] mb-1.5">
                Art Movement / Style
              </label>
              <select
                id="filter-style"
                value={filters.style}
                onChange={(e) => onFilterChange('style', e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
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
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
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
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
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
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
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
                className="w-full px-3 py-2 rounded-xl text-sm bg-white border border-[#D6CEBE] text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="relevance">Curated / Relevance</option>
                <option value="title">Title (A–Z)</option>
                <option value="artist">Artist (A–Z)</option>
                <option value="date-asc">Chronological (Oldest first)</option>
                <option value="date-desc">Chronological (Newest first)</option>
                {user && <option value="popularity">Most Viewed</option>}
              </select>
            </div>
          </div>
        )}

        {/* Result Count & Quick Sort / Reset Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-[#57534E] px-1">
          <p className="font-mono-tabular text-xs" data-testid="gallery-result-count">
            Showing <span className="font-semibold text-[#1C1917]">{visibleArtworks.length}</span> of{' '}
            <span className="font-semibold text-[#1C1917]">{filteredArtworks.length}</span> matching
            paintings{filteredArtworks.length !== artworks.length ? ` (${artworks.length} total)` : ''}
          </p>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {!showAdvancedFilters && (
              <div className="flex items-center gap-2 min-w-0">
                <label htmlFor="inline-sort" className="text-xs text-[#78716C] shrink-0">
                  Sort:
                </label>
                <select
                  id="inline-sort"
                  value={filters.sortBy}
                  onChange={(e) => onFilterChange('sortBy', e.target.value)}
                  className="text-xs bg-white border border-[#D6CEBE] rounded-lg px-2.5 py-1.5 text-[#1C1917] focus:outline-none focus:border-[#1E3A8A] max-w-full"
                >
                  <option value="relevance">Curated / Relevance</option>
                  <option value="title">Title (A–Z)</option>
                  <option value="artist">Artist (A–Z)</option>
                  <option value="date-asc">Earliest Date</option>
                  <option value="date-desc">Latest Date</option>
                  {user && <option value="popularity">Most Viewed</option>}
                </select>
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-medium text-[#9A3412] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" aria-busy="true">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl border border-[#E5DFD3] bg-white p-3.5 space-y-3 animate-pulse">
              <div className="rounded-xl bg-[#EBE6DF] h-64 w-full" />
              <div className="h-4 rounded bg-[#EBE6DF] w-3/4" />
              <div className="h-3 rounded bg-[#EBE6DF] w-1/2" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="rounded-2xl border border-[#9A3412]/30 bg-[#FEF2F2] p-8 text-center space-y-3">
          <p className="font-display text-2xl text-[#1C1917]">Unable to load collection</p>
          <p className="text-sm text-[#9A3412] max-w-md mx-auto">{error}</p>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredArtworks.length === 0 && (
        <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/75 p-12 text-center space-y-3">
          <p className="font-display text-3xl text-[#1C1917]">No paintings match those criteria</p>
          <p className="text-sm text-[#57534E] max-w-md mx-auto pb-2">
            Try broadening your pigment filter, switching movements, or resetting to browse all{' '}
            {artworks.length} public-domain works.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      )}

      {/* Masonry Gallery Cards */}
      {!loading && !error && visibleArtworks.length > 0 && (
        <>
          <section
            aria-label="Painting Catalogue"
            data-testid="gallery-grid"
            className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6"
          >
            {visibleArtworks.map((artwork, idx) => {
              const isFav = favoriteIds.has(artwork.id);
              const ratio =
                artwork.imageWidth && artwork.imageHeight
                  ? `${artwork.imageWidth} / ${artwork.imageHeight}`
                  : '4 / 3';
              const paletteColors = (artwork.palette || []).slice(0, 5);

              return (
                <article
                  key={artwork.id}
                  style={idx < 12 ? { animationDelay: `${Math.min(idx, 10) * 28}ms` } : undefined}
                  className={`inline-block w-full mb-6 break-inside-avoid group relative rounded-2xl bg-white border border-[#E5DFD3] p-3.5 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_36px_-14px_rgba(28,25,23,0.18)] hover:border-[#C7BFA9] art-card-defer ${
                    idx < 12 ? 'animate-fade-up' : ''
                  }`}
                >
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenArtwork(artwork)}
                      aria-label={`Inspect ${artwork.title} by ${artwork.artist}`}
                      className="block w-full text-left cursor-pointer rounded-xl overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                    >
                      <ArtworkImage
                        src={artwork.imagePath}
                        alt={`${artwork.title} by ${artwork.artist}`}
                        title={artwork.title}
                        artist={artwork.artist}
                        aspectRatio={ratio}
                        eager={idx < 6}
                        className="rounded-xl"
                        imgClassName="group-hover:scale-[1.035]"
                      />

                      {/* Real Extracted Pigment Strip */}
                      {paletteColors.length > 0 && (
                        <div
                          className="flex h-1.5 w-full overflow-hidden rounded-b-lg opacity-85 group-hover:opacity-100 transition-opacity"
                          aria-hidden="true"
                        >
                          {paletteColors.map((hex) => (
                            <span
                              key={hex}
                              className="flex-1 h-full"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFavoriteClick(artwork)}
                      title={
                        !user
                          ? 'Sign in with Google to save favorites'
                          : isFav
                            ? 'Remove from favorites'
                            : 'Save to favorites'
                      }
                      aria-label={
                        !user
                          ? `Sign in to save ${artwork.title} to favorites`
                          : isFav
                            ? `Remove ${artwork.title} from favorites`
                            : `Save ${artwork.title} to favorites`
                      }
                      aria-pressed={user ? isFav : false}
                      className={`absolute top-2.5 right-2.5 w-10 h-10 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center border transition-all duration-150 cursor-pointer shadow-xs ${
                        poppedFavId === artwork.id ? 'animate-heart-pop' : ''
                      } ${
                        user && isFav
                          ? 'bg-[#9A3412] text-[#FBF9F5] border-[#9A3412]'
                          : 'bg-white/92 text-[#1C1917] border-[#D6CEBE] opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#1C1917] hover:text-[#FBF9F5]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${user && isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="pt-3.5 px-0.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => onOpenArtwork(artwork)}
                      className="text-left block w-full cursor-pointer"
                    >
                      <h2 className="font-display text-xl font-semibold text-[#1C1917] leading-snug group-hover:text-[#1E3A8A] transition-colors break-words">
                        {artwork.title}
                      </h2>
                    </button>

                    <p className="text-sm font-medium text-[#44403C] break-words">{artwork.artist}</p>

                    <p className="text-xs text-[#78716C] flex flex-wrap items-center gap-x-1.5 pt-0.5">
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

          {/* Progressive Batch Controls */}
          {hasMore && (
            <div className="mt-12 pt-8 border-t border-[#E5DFD3] flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + PAGE_BATCH_SIZE)}
                className="px-6 py-3 rounded-xl text-sm font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Load {Math.min(PAGE_BATCH_SIZE, remainingCount)} More Paintings</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setVisibleLimit(filteredArtworks.length)}
                className="px-5 py-3 rounded-xl text-sm font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
              >
                Show All {filteredArtworks.length}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
