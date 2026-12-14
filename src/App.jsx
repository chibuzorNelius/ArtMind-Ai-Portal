import { useCallback, useEffect, useMemo, useState } from 'react';
import { TopBar } from './components/TopBar.jsx';
import { Footer } from './components/Footer.jsx';
import { GalleryView } from './components/GalleryView.jsx';
import { ArtworkDetailModal } from './components/ArtworkDetailModal.jsx';
import { AiRecognitionView } from './components/AiRecognitionView.jsx';
import { ArtAssistantView } from './components/ArtAssistantView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { AnalyticsView } from './components/AnalyticsView.jsx';
import { extractFacets, filterAndSortArtworks } from './utils/catalogueEngine.js';
import {
  addUserFavorite,
  createUserCollection,
  deleteUserCollection,
  ensureUserProfile,
  fetchUserAnalyses,
  fetchUserCollections,
  fetchUserFavorites,
  fetchUserHistory,
  recordUserHistory,
  removeUserFavorite,
  saveUserAnalysis,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  testFirestoreConnection,
  updateUserCollectionArtworks,
} from './services/firebase.js';

const STORAGE_KEYS = {
  favorites: 'artmind_guest_favorites_v1',
  history: 'artmind_guest_history_v1',
  collections: 'artmind_guest_collections_v1',
  analyses: 'artmind_guest_analyses_v1',
  searches: 'artmind_guest_searches_v1',
};

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_FILTERS = {
  query: '',
  category: 'All',
  style: 'All',
  artist: 'All',
  medium: 'All',
  colorFamily: 'All',
  sortBy: 'relevance',
};

export default function App() {
  const [activeView, setActiveView] = useState('gallery');
  const [artworks, setArtworks] = useState([]);
  const [popularityMap, setPopularityMap] = useState({});
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchMeta, setSearchMeta] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const [selectedArtwork, setSelectedArtwork] = useState(null);
  const [assistantContextArtwork, setAssistantContextArtwork] = useState(null);

  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');

  const [favorites, setFavorites] = useState(() => readLocal(STORAGE_KEYS.favorites, []));
  const [history, setHistory] = useState(() => readLocal(STORAGE_KEYS.history, []));
  const [collections, setCollections] = useState(() => readLocal(STORAGE_KEYS.collections, []));
  const [analyses, setAnalyses] = useState(() => readLocal(STORAGE_KEYS.analyses, []));
  const [recentSearches, setRecentSearches] = useState(() => readLocal(STORAGE_KEYS.searches, []));

  // Load 100-artwork museum catalogue from Express API
  useEffect(() => {
    let cancelled = false;
    setLoadingCatalogue(true);
    fetch('/api/artworks')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load artworks.');
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        const list = data.artworks || [];
        setArtworks(list);
        setPopularityMap(data.popularity || {});
        setCatalogueError('');

        // Support deep link ?artwork=art-001
        const params = new URLSearchParams(window.location.search);
        const targetId = params.get('artwork');
        if (targetId) {
          const found = list.find((a) => a.id === targetId);
          if (found) setSelectedArtwork(found);
        }
      })
      .catch((err) => {
        if (!cancelled) setCatalogueError(err.message || 'Unable to load museum catalogue.');
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalogue(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize Firebase connection check & auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeAuth(async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser?.uid) {
        try {
          await ensureUserProfile(firebaseUser);
          const [favs, hist, cols, anas] = await Promise.all([
            fetchUserFavorites(firebaseUser.uid),
            fetchUserHistory(firebaseUser.uid),
            fetchUserCollections(firebaseUser.uid),
            fetchUserAnalyses(firebaseUser.uid),
          ]);
          setFavorites(favs);
          setHistory(hist);
          setCollections(cols);
          setAnalyses(anas);
        } catch (err) {
          console.error('Failed to sync cloud profile:', err);
          setStatusBanner('Cloud sync encountered a permissions error; local session remains active.');
        }
      } else {
        setFavorites(readLocal(STORAGE_KEYS.favorites, []));
        setHistory(readLocal(STORAGE_KEYS.history, []));
        setCollections(readLocal(STORAGE_KEYS.collections, []));
        setAnalyses(readLocal(STORAGE_KEYS.analyses, []));
      }
    });
    return () => unsub();
  }, []);

  const recordServerEvent = useCallback((payload) => {
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeView]);

  const facets = useMemo(() => extractFacets(artworks), [artworks]);

  const filteredArtworks = useMemo(
    () => filterAndSortArtworks(artworks, filters, popularityMap, searchMeta?.intent || null),
    [artworks, filters, popularityMap, searchMeta],
  );

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.artworkId || f.id)),
    [favorites],
  );

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    if (key === 'query' && !value) {
      setSearchMeta(null);
    }
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setSearchMeta(null);
  }, []);

  const handleSearchSubmit = useCallback(
    async (queryText) => {
      const clean = String(queryText || '').trim();
      if (!clean) {
        setSearchMeta(null);
        return;
      }

      setSearchLoading(true);
      recordServerEvent({ type: 'search', query: clean, detail: clean });
      setRecentSearches((prev) => {
        const next = [clean, ...prev.filter((q) => q !== clean)].slice(0, 12);
        writeLocal(STORAGE_KEYS.searches, next);
        return next;
      });

      try {
        const res = await fetch('/api/search/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: clean }),
        });
        const data = await res.json();
        if (res.ok) {
          setSearchMeta({
            aiInterpreted: data.aiInterpreted,
            method: data.method,
            intent: data.intent,
            aiWarning: data.aiWarning,
          });
        }
      } catch {
        // Local filter remains active
      } finally {
        setSearchLoading(false);
      }
    },
    [recordServerEvent],
  );

  const handleOpenArtwork = useCallback(
    async (artwork) => {
      if (!artwork) return;
      setSelectedArtwork(artwork);

      try {
        const url = new URL(window.location.href);
        url.searchParams.set('artwork', artwork.id);
        window.history.replaceState({}, '', url);
      } catch {
        // Ignore History API restriction in sandboxed frames
      }

      recordServerEvent({ type: 'view', artworkId: artwork.id });
      setPopularityMap((prev) => ({ ...prev, [artwork.id]: (prev[artwork.id] || 0) + 1 }));

      if (user?.uid) {
        try {
          await recordUserHistory(user.uid, artwork);
          const updated = await fetchUserHistory(user.uid);
          setHistory(updated);
        } catch (err) {
          console.error('History update error:', err);
        }
      } else {
        setHistory((prev) => {
          const existing = prev.find((h) => (h.artworkId || h.id) === artwork.id);
          const next = [
            {
              artworkId: artwork.id,
              title: artwork.title,
              category: artwork.category,
              style: artwork.style,
              viewCount: (existing?.viewCount || 0) + 1,
              viewedAt: new Date().toISOString(),
            },
            ...prev.filter((h) => (h.artworkId || h.id) !== artwork.id),
          ].slice(0, 40);
          writeLocal(STORAGE_KEYS.history, next);
          return next;
        });
      }
    },
    [user?.uid, recordServerEvent],
  );

  const handleCloseArtwork = useCallback(() => {
    setSelectedArtwork(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('artwork');
      window.history.replaceState({}, '', url);
    } catch {
      // Ignore History API restriction in sandboxed frames
    }
  }, []);

  const handleToggleFavorite = useCallback(
    async (artwork) => {
      if (!artwork?.id) return;
      const alreadyFav = favoriteIds.has(artwork.id);

      if (alreadyFav) {
        recordServerEvent({ type: 'unfavorite', artworkId: artwork.id });
        if (user?.uid) {
          setFavorites((prev) => prev.filter((f) => (f.artworkId || f.id) !== artwork.id));
          try {
            await removeUserFavorite(user.uid, artwork.id);
          } catch {
            const fresh = await fetchUserFavorites(user.uid);
            setFavorites(fresh);
            setStatusBanner('Could not remove favorite from cloud storage.');
          }
        } else {
          setFavorites((prev) => {
            const next = prev.filter((f) => (f.artworkId || f.id) !== artwork.id);
            writeLocal(STORAGE_KEYS.favorites, next);
            return next;
          });
        }
      } else {
        recordServerEvent({ type: 'favorite', artworkId: artwork.id });
        const entry = {
          artworkId: artwork.id,
          title: artwork.title,
          artist: artwork.artist,
          category: artwork.category,
          style: artwork.style,
          createdAt: new Date().toISOString(),
        };
        if (user?.uid) {
          setFavorites((prev) => [entry, ...prev.filter((f) => (f.artworkId || f.id) !== artwork.id)]);
          try {
            await addUserFavorite(user.uid, artwork);
          } catch {
            const fresh = await fetchUserFavorites(user.uid);
            setFavorites(fresh);
            setStatusBanner('Could not save favorite to cloud storage.');
          }
        } else {
          setFavorites((prev) => {
            const next = [entry, ...prev.filter((f) => (f.artworkId || f.id) !== artwork.id)];
            writeLocal(STORAGE_KEYS.favorites, next);
            return next;
          });
        }
      }
    },
    [favoriteIds, user?.uid, recordServerEvent],
  );

  const handleCreateCollection = useCallback(
    async ({ name, notes }) => {
      if (user?.uid) {
        const id = await createUserCollection(user.uid, { name, notes, artworkIds: [] });
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
        return id;
      }
      const newCol = {
        id: `col-${Date.now().toString(36)}`,
        name,
        notes,
        artworkIds: [],
        createdAt: new Date().toISOString(),
      };
      setCollections((prev) => {
        const next = [newCol, ...prev];
        writeLocal(STORAGE_KEYS.collections, next);
        return next;
      });
      return newCol.id;
    },
    [user?.uid],
  );

  const handleAddToCollection = useCallback(
    async (collectionId, artworkId) => {
      const target = collections.find((c) => c.id === collectionId);
      if (!target) return;
      const nextIds = Array.from(new Set([...(target.artworkIds || []), artworkId])).slice(0, 50);

      if (user?.uid) {
        await updateUserCollectionArtworks(user.uid, collectionId, nextIds);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } else {
        setCollections((prev) => {
          const next = prev.map((c) => (c.id === collectionId ? { ...c, artworkIds: nextIds } : c));
          writeLocal(STORAGE_KEYS.collections, next);
          return next;
        });
      }
    },
    [collections, user?.uid],
  );

  const handleRemoveFromCollection = useCallback(
    async (collectionId, artworkId) => {
      const target = collections.find((c) => c.id === collectionId);
      if (!target) return;
      const nextIds = (target.artworkIds || []).filter((id) => id !== artworkId);

      if (user?.uid) {
        await updateUserCollectionArtworks(user.uid, collectionId, nextIds);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } else {
        setCollections((prev) => {
          const next = prev.map((c) => (c.id === collectionId ? { ...c, artworkIds: nextIds } : c));
          writeLocal(STORAGE_KEYS.collections, next);
          return next;
        });
      }
    },
    [collections, user?.uid],
  );

  const handleDeleteCollection = useCallback(
    async (collectionId) => {
      if (user?.uid) {
        await deleteUserCollection(user.uid, collectionId);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } else {
        setCollections((prev) => {
          const next = prev.filter((c) => c.id !== collectionId);
          writeLocal(STORAGE_KEYS.collections, next);
          return next;
        });
      }
    },
    [user?.uid],
  );

  const handleSaveAnalysis = useCallback(
    async (record) => {
      if (user?.uid) {
        await saveUserAnalysis(user.uid, record);
        const fresh = await fetchUserAnalyses(user.uid);
        setAnalyses(fresh);
      } else {
        setAnalyses((prev) => {
          const next = [{ ...record, id: `ana-${Date.now().toString(36)}` }, ...prev].slice(0, 20);
          writeLocal(STORAGE_KEYS.analyses, next);
          return next;
        });
      }
    },
    [user?.uid],
  );

  const handleSignIn = async () => {
    setStatusBanner('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setStatusBanner(err?.message || 'Sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    setStatusBanner('');
    try {
      await signOutUser();
    } catch (err) {
      setStatusBanner(err?.message || 'Could not sign out.');
    }
  };

  const handleAskAssistantFromDetail = (artwork) => {
    setAssistantContextArtwork(artwork);
    handleCloseArtwork();
    setActiveView('assistant');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {statusBanner && (
        <div
          role="status"
          className="bg-[#F3EFE7] border-b border-[#D6CEBE] px-4 sm:px-8 py-2.5 text-xs text-[#9A3412] flex items-center justify-between gap-4"
        >
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner('')}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1">
        {activeView === 'gallery' && (
          <GalleryView
            artworks={artworks}
            filteredArtworks={filteredArtworks}
            facets={facets}
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            onSearchSubmit={handleSearchSubmit}
            searchMeta={searchMeta}
            searchLoading={searchLoading}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onOpenArtwork={handleOpenArtwork}
            onNavigate={setActiveView}
            loading={loadingCatalogue}
            error={catalogueError}
          />
        )}

        {activeView === 'recognition' && (
          <AiRecognitionView
            artworks={artworks}
            onOpenArtwork={handleOpenArtwork}
            onSaveAnalysis={handleSaveAnalysis}
          />
        )}

        {activeView === 'assistant' && (
          <ArtAssistantView
            artworks={artworks}
            initialContextArtwork={assistantContextArtwork}
            onOpenArtwork={handleOpenArtwork}
          />
        )}

        {activeView === 'dashboard' && (
          <DashboardView
            artworks={artworks}
            user={user}
            onSignIn={handleSignIn}
            favorites={favorites}
            history={history}
            collections={collections}
            analyses={analyses}
            recentSearches={recentSearches}
            popularityMap={popularityMap}
            onToggleFavorite={handleToggleFavorite}
            onOpenArtwork={handleOpenArtwork}
            onCreateCollection={handleCreateCollection}
            onDeleteCollection={handleDeleteCollection}
            onRemoveFromCollection={handleRemoveFromCollection}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'analytics' && (
          <AnalyticsView onOpenArtwork={handleOpenArtwork} />
        )}
      </div>

      <Footer onNavigate={setActiveView} artworkCount={artworks.length} />

      {selectedArtwork && (
        <ArtworkDetailModal
          artwork={selectedArtwork}
          allArtworks={artworks}
          isFavorite={favoriteIds.has(selectedArtwork.id)}
          onToggleFavorite={handleToggleFavorite}
          onClose={handleCloseArtwork}
          onSelectArtwork={handleOpenArtwork}
          onAskAssistant={handleAskAssistantFromDetail}
          collections={collections}
          onAddToCollection={handleAddToCollection}
          onRecordExport={(id, fmt) =>
            recordServerEvent({ type: 'export', artworkId: id, detail: `${fmt} export` })
          }
        />
      )}
    </div>
  );
}
