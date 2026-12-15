import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, FolderPlus, Heart, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ArtworkImage } from './ArtworkImage.jsx';
import { buildPersonalizedRecommendations } from '../utils/recommendations.js';
import { safeFetchJson } from '../services/apiClient.js';

export function DashboardView({
  artworks,
  aiConfigured = false,
  user,
  onSignIn,
  favorites,
  history,
  collections,
  analyses,
  recentSearches,
  popularityMap,
  onToggleFavorite,
  onOpenArtwork,
  onCreateCollection,
  onDeleteCollection,
  onRemoveFromCollection,
  onNavigate,
}) {
  const [newColName, setNewColName] = useState('');
  const [newColNotes, setNewColNotes] = useState('');

  const artById = useMemo(() => new Map(artworks.map((a) => [a.id, a])), [artworks]);

  const favoriteArtworks = useMemo(
    () => favorites.map((f) => artById.get(f.artworkId || f.id)).filter(Boolean),
    [favorites, artById],
  );

  const historyArtworks = useMemo(
    () =>
      history
        .map((h) => ({ ...h, artwork: artById.get(h.artworkId || h.id) }))
        .filter((h) => h.artwork),
    [history, artById],
  );

  const [aiRecs, setAiRecs] = useState(null);
  const [aiRecsModel, setAiRecsModel] = useState('');
  const [aiRecsLoading, setAiRecsLoading] = useState(false);
  const [aiRecsError, setAiRecsError] = useState('');
  const [recRetryNonce, setRecRetryNonce] = useState(0);
  const [colError, setColError] = useState('');
  const lastRecSigRef = useRef('');

  const favoriteIdList = useMemo(
    () => favorites.map((f) => f.artworkId || f.id).filter(Boolean),
    [favorites],
  );
  const viewedIdList = useMemo(
    () => history.slice(0, 10).map((h) => h.artworkId || h.id).filter(Boolean),
    [history],
  );

  const baselineRecommendations = useMemo(
    () =>
      buildPersonalizedRecommendations({
        artworks,
        favorites,
        history,
        searchQueries: recentSearches,
        popularityMap,
        limit: 6,
      }),
    [artworks, favorites, history, recentSearches, popularityMap],
  );

  useEffect(() => {
    const hasSignals = favoriteIdList.length > 0 || viewedIdList.length > 0 || recentSearches.length > 0;
    if (!aiConfigured || !hasSignals || !artworks.length) {
      setAiRecs(null);
      setAiRecsModel('');
      setAiRecsLoading(false);
      setAiRecsError('');
      lastRecSigRef.current = '';
      return;
    }

    const sig = JSON.stringify({
      f: favoriteIdList.slice(0, 12),
      v: viewedIdList.slice(0, 12),
      s: recentSearches.slice(0, 6),
      r: recRetryNonce,
    });
    if (sig === lastRecSigRef.current) return;

    const controller = new AbortController();
    setAiRecsLoading(true);
    setAiRecsError('');

    safeFetchJson('/api/ai/recommendations', {
      method: 'POST',
      signal: controller.signal,
      timeoutMs: 65000,
      body: {
        favoriteIds: favoriteIdList,
        viewedIds: viewedIdList,
        searchQueries: recentSearches,
        limit: 6,
      },
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        lastRecSigRef.current = sig;
        if (data?.recommendations?.length) {
          setAiRecs(data.recommendations);
          setAiRecsModel(data.model || 'Gemini');
        } else {
          setAiRecs(null);
          setAiRecsModel('');
          setAiRecsError('AI ranking returned no matches. Showing signal-based matches instead.');
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setAiRecs(null);
        setAiRecsModel('');
        setAiRecsError(
          err?.message
            ? `${err.message} Showing signal-based matches instead.`
            : 'AI recommendations could not be refreshed. Showing signal-based matches instead.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAiRecsLoading(false);
        }
      });

    return () => controller.abort();
  }, [aiConfigured, artworks.length, favoriteIdList, viewedIdList, recentSearches, recRetryNonce]);

  const recommendations = aiRecs?.length ? aiRecs : baselineRecommendations;

  const affinityBreakdown = useMemo(() => {
    const catCounts = new Map();
    const styleCounts = new Map();
    for (const art of [...favoriteArtworks, ...historyArtworks.map((h) => h.artwork)]) {
      catCounts.set(art.category, (catCounts.get(art.category) || 0) + 1);
      if (art.style) styleCounts.set(art.style, (styleCounts.get(art.style) || 0) + 1);
    }
    return {
      categories: Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
      styles: Array.from(styleCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [favoriteArtworks, historyArtworks]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    setColError('');
    try {
      await onCreateCollection({ name: newColName.trim(), notes: newColNotes.trim() });
      setNewColName('');
      setNewColNotes('');
    } catch (err) {
      setColError(err?.message || 'Unable to create collection right now.');
    }
  };

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-16 space-y-12">
      {/* Header */}
      <header className="border-b border-[#E5DFD3] pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#78716C] mb-2 break-all">
            {user ? `Signed In · ${user.email}` : 'Guest Session · Browser Storage'}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-medium text-[#1C1917] break-words">
            {user ? `${user.displayName?.split(' ')[0] || 'Collector'}’s Study` : 'Personal Study & Recommendations'}
          </h1>
          <p className="text-sm text-[#57534E] mt-2 max-w-2xl">
            {user
              ? 'Your favorites, viewing history, curated collections, and AI recognition records are synced across sessions in Firebase Firestore.'
              : 'Your activity is saved in this browser. Sign in with Google to synchronize your favorites, viewing history, and collections across devices.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-xl text-xs font-medium bg-[#1E3A8A] text-[#FBF9F5] hover:bg-[#172554] transition-colors cursor-pointer"
            >
              Sign In to Sync Cloud Study
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="px-4 py-2.5 rounded-xl text-xs font-medium border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F3EFE7] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Return to Gallery</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Summary KPI Strip */}
      <section aria-label="Collector Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-[#E5DFD3] bg-[#E5DFD3]">
        <div className="p-4 sm:p-6 bg-[#F3EFE7]/90 min-w-0">
          <p className="text-xs uppercase tracking-wider text-[#78716C]">Saved Favorites</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
            {favoriteArtworks.length}
          </p>
        </div>
        <div className="p-4 sm:p-6 bg-[#F3EFE7]/90 min-w-0">
          <p className="text-xs uppercase tracking-wider text-[#78716C]">Recently Viewed</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
            {historyArtworks.length}
          </p>
        </div>
        <div className="p-4 sm:p-6 bg-[#F3EFE7]/90 min-w-0">
          <p className="text-xs uppercase tracking-wider text-[#78716C]">Curated Collections</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
            {collections.length}
          </p>
        </div>
        <div className="p-4 sm:p-6 bg-[#F3EFE7]/90 min-w-0">
          <p className="text-xs uppercase tracking-wider text-[#78716C]">AI Analyses Logged</p>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-medium text-[#1C1917] mt-1">
            {analyses.length}
          </p>
        </div>
      </section>

      {/* Personalized Recommendations */}
      <section aria-label="Personalized Recommendations" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-3xl font-medium text-[#1C1917]">
              Recommended for Your Eye
            </h2>
            <p className="text-xs text-[#78716C] mt-1">
              {aiRecsModel
                ? `Curated via Gemini (${aiRecsModel}) from your favorites, viewing history, and search interests.`
                : aiRecsLoading
                  ? 'Refreshing personalized Gemini recommendations…'
                  : 'Derived transparently from your favorited works, viewing history, pigment affinities, and search interests.'}
            </p>
          </div>
          {aiRecsLoading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#1E3A8A] font-medium shrink-0">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Ranking with AI…</span>
            </span>
          )}
        </div>

        {aiRecsError && (
          <div
            role="status"
            className="rounded-xl border border-[#D6CEBE] bg-[#F3EFE7] px-4 py-3 text-xs text-[#7C2D12] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9A3412]" aria-hidden="true" />
              <span className="break-words">{aiRecsError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRecRetryNonce((n) => n + 1)}
              disabled={aiRecsLoading}
              className="px-3 py-1.5 rounded-lg border border-[#9A3412] text-[#9A3412] hover:bg-[#9A3412] hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry AI</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recommendations.map(({ artwork, reason }) => (
            <article key={artwork.id} className="group rounded-2xl bg-white border border-[#E5DFD3] p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md">
              <button
                type="button"
                onClick={() => onOpenArtwork(artwork)}
                className="block w-full text-left cursor-pointer"
              >
                <ArtworkImage
                  src={artwork.imagePath}
                  alt={`${artwork.title} by ${artwork.artist}`}
                  title={artwork.title}
                  artist={artwork.artist}
                  aspectRatio="4 / 3"
                  className="rounded-xl"
                  imgClassName="group-hover:scale-[1.03]"
                />
                <h3 className="font-display text-xl font-medium text-[#1C1917] mt-3 group-hover:text-[#1E3A8A]">
                  {artwork.title}
                </h3>
                <p className="text-xs text-[#44403C] mt-0.5">
                  {artwork.artist} · {artwork.date}
                </p>
                <p className="text-xs text-[#1E3A8A] mt-2">{reason}</p>
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Favorites & Recently Viewed Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 border-t border-[#E5DFD3] pt-10">
        <section className="lg:col-span-7 min-w-0 space-y-5" aria-label="Favorite Artworks">
          <h2 className="font-display text-3xl font-medium text-[#1C1917]">
            Saved Favorites ({favoriteArtworks.length})
          </h2>

          {favoriteArtworks.length === 0 ? (
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/50 p-6 sm:p-8 text-sm text-[#57534E]">
              You have not saved any paintings yet. Click the heart icon on any work in the Gallery
              to build your personal collection.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {favoriteArtworks.map((art) => (
                <article key={art.id} className="rounded-2xl border border-[#E5DFD3] bg-white p-3.5 group min-w-0">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenArtwork(art)}
                      className="block w-full text-left cursor-pointer"
                    >
                      <ArtworkImage
                        src={art.imagePath}
                        alt={art.title}
                        title={art.title}
                        aspectRatio="4 / 3"
                        className="rounded-xl"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(art)}
                      aria-label={`Remove ${art.title} from favorites`}
                      className="absolute top-2.5 right-2.5 w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center bg-[#9A3412] text-[#FBF9F5] cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArtwork(art)}
                    className="text-left mt-2.5 block w-full min-w-0 cursor-pointer"
                  >
                    <h3 className="font-display text-lg font-medium text-[#1C1917] group-hover:text-[#1E3A8A] break-words">
                      {art.title}
                    </h3>
                    <p className="text-xs text-[#57534E] break-words">
                      {art.artist} · {art.category}
                    </p>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="lg:col-span-5 min-w-0 space-y-8" aria-label="History and Affinities">
          {/* Recently Viewed */}
          <div className="space-y-4">
            <h2 className="font-display text-3xl font-medium text-[#1C1917]">
              Recently Viewed
            </h2>
            {historyArtworks.length === 0 ? (
              <p className="rounded-2xl text-sm text-[#78716C] border border-[#E5DFD3] p-5 bg-[#F3EFE7]/40">
                Open any painting in the gallery to record your viewing trail.
              </p>
            ) : (
              <div className="divide-y divide-[#E5DFD3] border-y border-[#E5DFD3]">
                {historyArtworks.slice(0, 8).map((item) => (
                  <button
                    key={item.artwork.id}
                    type="button"
                    onClick={() => onOpenArtwork(item.artwork)}
                    className="w-full py-3 flex items-center gap-3 text-left hover:bg-[#F3EFE7]/70 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <img
                      src={item.artwork.imagePath}
                      alt={item.artwork.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover bg-[#EBE6DF] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-base font-medium text-[#1C1917] truncate">
                        {item.artwork.title}
                      </p>
                      <p className="text-xs text-[#78716C] truncate">
                        {item.artwork.artist} · {item.artwork.category}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#78716C] shrink-0">
                      {item.viewCount || 1}x
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Favorite Categories & Styles */}
          {(affinityBreakdown.categories.length > 0 || affinityBreakdown.styles.length > 0) && (
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/60 p-5 space-y-4">
              <h3 className="font-display text-2xl font-medium text-[#1C1917]">
                Your Discovery Affinities
              </h3>
              {affinityBreakdown.categories.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs uppercase tracking-wider text-[#78716C]">Categories</p>
                  {affinityBreakdown.categories.map(([cat, count]) => (
                    <div key={cat} className="flex justify-between text-xs text-[#1C1917]">
                      <span>{cat}</span>
                      <span className="font-mono-tabular text-[#57534E]">{count} interactions</span>
                    </div>
                  ))}
                </div>
              )}
              {affinityBreakdown.styles.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[#D6CEBE]">
                  <p className="text-xs uppercase tracking-wider text-[#78716C]">Movements</p>
                  {affinityBreakdown.styles.map(([st, count]) => (
                    <div key={st} className="flex justify-between text-xs text-[#1C1917]">
                      <span>{st}</span>
                      <span className="font-mono-tabular text-[#57534E]">{count} interactions</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Custom Curated Collections */}
      <section className="border-t border-[#E5DFD3] pt-10 space-y-6" aria-label="Curated Collections">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-medium text-[#1C1917]">
              Curated Collections
            </h2>
            <p className="text-xs text-[#78716C] mt-1">
              Group paintings into personal thematic folders, then add works from any artwork detail view.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-2xl bg-[#F3EFE7] border border-[#E5DFD3] p-4">
          <div className="sm:col-span-4 min-w-0">
            <label htmlFor="new-col-name" className="sr-only">Collection Name</label>
            <input
              id="new-col-name"
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="New collection title (e.g. Ultramarine Studies)"
              className="w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#D6CEBE] text-[#1C1917]"
            />
          </div>
          <div className="sm:col-span-5 min-w-0">
            <label htmlFor="new-col-notes" className="sr-only">Collection Notes</label>
            <input
              id="new-col-notes"
              type="text"
              value={newColNotes}
              onChange={(e) => setNewColNotes(e.target.value)}
              placeholder="Optional curatorial note..."
              className="w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#D6CEBE] text-[#1C1917]"
            />
          </div>
          <div className="sm:col-span-3 min-w-0">
            <button
              type="submit"
              className="w-full px-4 py-2.5 rounded-xl text-xs font-medium bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1E3A8A] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Create</span>
            </button>
          </div>
        </form>
        {colError && <p className="text-xs text-[#9A3412]" role="alert">{colError}</p>}

        {collections.length === 0 ? (
          <p className="text-sm text-[#78716C]">No custom collections yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {collections.map((col) => {
              const items = (col.artworkIds || []).map((id) => artById.get(id)).filter(Boolean);
              return (
                <div key={col.id} className="rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-5 space-y-4 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-2xl font-medium text-[#1C1917] flex items-center gap-2 min-w-0">
                        <FolderPlus className="w-4 h-4 text-[#78716C] shrink-0" aria-hidden="true" />
                        <span className="break-words">{col.name}</span>
                      </h3>
                      {col.notes && <p className="text-xs text-[#57534E] mt-1 break-words">{col.notes}</p>}
                      <p className="font-mono-tabular text-[11px] text-[#78716C] mt-1">
                        {items.length} artworks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCollection(col.id)}
                      aria-label={`Delete collection ${col.name}`}
                      className="p-2.5 text-[#78716C] hover:text-[#9A3412] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {items.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {items.map((art) => (
                        <div key={art.id} className="relative group min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenArtwork(art)}
                            className="block w-full text-left cursor-pointer"
                          >
                            <ArtworkImage
                              src={art.imagePath}
                              alt={art.title}
                              title={art.title}
                              aspectRatio="4 / 3"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFromCollection(col.id, art.id)}
                            aria-label={`Remove ${art.title} from ${col.name}`}
                            className="mt-1 py-1 px-0.5 text-[11px] text-[#78716C] hover:text-[#9A3412] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved AI Recognition Records */}
      {analyses.length > 0 && (
        <section className="border-t border-[#E5DFD3] pt-10 space-y-5" aria-label="Saved AI Analyses">
          <h2 className="font-display text-3xl font-medium text-[#1C1917]">
            Saved AI Image Recognition Analyses
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {analyses.map((rec, idx) => (
              <div key={rec.id || idx} className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/60 p-4 sm:p-5 space-y-2 min-w-0">
                <p className="font-mono-tabular text-[11px] text-[#78716C] break-all">{rec.fileName}</p>
                <h3 className="font-display text-xl font-medium text-[#1C1917] break-words">
                  {rec.likelyStyle} · {rec.likelyCategory}
                </h3>
                <p className="text-xs text-[#44403C] leading-relaxed break-words">{rec.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
