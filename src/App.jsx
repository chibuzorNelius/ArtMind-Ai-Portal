import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { TopBar } from './components/TopBar.jsx';
import { Footer } from './components/Footer.jsx';
import { GalleryView } from './components/GalleryView.jsx';
import { ArtworkDetailModal } from './components/ArtworkDetailModal.jsx';
import { AiRecognitionView } from './components/AiRecognitionView.jsx';
import { ArtAssistantView } from './components/ArtAssistantView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { AnalyticsView } from './components/AnalyticsView.jsx';
import { FloatingAiAssistant } from './components/FloatingAiAssistant.jsx';
import { SignInView } from './components/SignInView.jsx';
import { useAssistantChat } from './hooks/useAssistantChat.js';
import { safeFetchJson, setAuthTokenProvider } from './services/apiClient.js';
import { extractFacets, filterAndSortArtworks, parseNaturalQuery } from './utils/catalogueEngine.js';
import {
  addUserFavorite,
  createUserCollection,
  deleteUserCollection,
  ensureUserProfile,
  fetchUserAnalyses,
  fetchUserCollections,
  fetchUserFavorites,
  fetchUserHistory,
  getAuthToken,
  recordUserHistory,
  removeUserFavorite,
  saveUserAnalysis,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  testFirestoreConnection,
  updateUserCollectionArtworks,
} from './services/firebase.js';

setAuthTokenProvider(getAuthToken);

const PUBLIC_VIEWS = new Set(['gallery', 'signin']);
const PROTECTED_VIEWS = new Set(['recognition', 'assistant', 'dashboard', 'analytics']);
const ALL_VIEWS = new Set([...PUBLIC_VIEWS, ...PROTECTED_VIEWS]);

const VIEW_LABELS = {
  recognition: 'AI Painting Recognition Studio',
  assistant: 'AI Art Assistant',
  dashboard: 'Personal Study & Collector Dashboard',
  analytics: 'Collection Analytics',
};

const VIEW_TO_PATH = {
  gallery: '/',
  recognition: '/recognition',
  assistant: '/assistant',
  dashboard: '/dashboard',
  analytics: '/analytics',
  signin: '/signin',
};

function getViewFromLocation() {
  if (typeof window === 'undefined') return 'gallery';
  try {
    const params = new URLSearchParams(window.location.search);
    const paramView = params.get('view');
    if (paramView && ALL_VIEWS.has(paramView)) {
      return paramView;
    }
    const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!cleanPath || cleanPath === 'gallery') return 'gallery';
    if (ALL_VIEWS.has(cleanPath)) return cleanPath;
  } catch {
    // ignore URL access errors in restricted environments
  }
  return 'gallery';
}

function syncUrlForView(view, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    url.pathname = VIEW_TO_PATH[view] || '/';
    if (replace) {
      window.history.replaceState({}, '', url);
    } else {
      window.history.pushState({}, '', url);
    }
  } catch {
    // ignore History API restrictions in sandboxed frames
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
  const [activeView, setActiveView] = useState(() => getViewFromLocation());
  const [artworks, setArtworks] = useState([]);
  const [popularityMap, setPopularityMap] = useState({});
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');
  const [aiConfigured, setAiConfigured] = useState(false);

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchMeta, setSearchMeta] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchReqIdRef = useRef(0);

  const [selectedArtwork, setSelectedArtwork] = useState(null);
  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);
  const assistantPageInputRef = useRef(null);

  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

  const intendedDestRef = useRef(null);
  const pendingActionRef = useRef(null);
  const [intendedFeatureLabel, setIntendedFeatureLabel] = useState('');

  const [favorites, setFavorites] = useState([]);
  const [history, setHistory] = useState([]);
  const [collections, setCollections] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);

  const assistantChat = useAssistantChat({
    artworks,
    favorites,
    history,
    activeArtwork: selectedArtwork,
  });

  const refreshCatalogue = useCallback(async (signal) => {
    const data = await safeFetchJson('/api/artworks', { signal, timeoutMs: 15000 });
    const list = data.artworks || [];
    setArtworks(list);
    setPopularityMap(data.popularity || {});
    setAiConfigured(Boolean(data.aiConfigured));
    setCatalogueError('');
    return list;
  }, []);

  // Load curated museum catalogue from Express API
  useEffect(() => {
    const controller = new AbortController();
    setLoadingCatalogue(true);
    refreshCatalogue(controller.signal)
      .then((list) => {
        const params = new URLSearchParams(window.location.search);
        const targetId = params.get('artwork');
        if (targetId) {
          const found = list.find((a) => a.id === targetId);
          if (found) setSelectedArtwork(found);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setCatalogueError(err.message || 'Unable to load museum catalogue.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingCatalogue(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [refreshCatalogue]);

  // Sync browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const nextView = getViewFromLocation();
      if (PROTECTED_VIEWS.has(nextView) && authReady && !user) {
        intendedDestRef.current = {
          view: nextView,
          label: VIEW_LABELS[nextView] || '',
          action: null,
        };
        setIntendedFeatureLabel(VIEW_LABELS[nextView] || '');
        setActiveView('signin');
        syncUrlForView('signin', { replace: true });
      } else {
        setActiveView(nextView);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authReady, user]);

  // Initialize Firebase connection check & auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeAuth(async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser?.uid) {
        setAuthError('');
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
          setStatusBanner('Cloud sync encountered a permissions error. Verify your Google account email.');
        }

        // Hydrate authenticated catalogue metadata (popularity counts)
        refreshCatalogue().catch(() => {});
      } else {
        setFavorites([]);
        setHistory([]);
        setCollections([]);
        setAnalyses([]);
        setRecentSearches([]);
        setPopularityMap({});
        setAssistantDrawerOpen(false);
        setFilters((prev) => (prev.sortBy === 'popularity' ? { ...prev, sortBy: 'relevance' } : prev));
      }
    });
    return () => unsub();
  }, [refreshCatalogue]);

  // Enforce route guard once Firebase Auth initialization completes
  useEffect(() => {
    if (!authReady) return;
    if (!user && PROTECTED_VIEWS.has(activeView)) {
      const label = VIEW_LABELS[activeView] || '';
      if (!intendedDestRef.current) {
        intendedDestRef.current = { view: activeView, label, action: null };
      }
      setIntendedFeatureLabel(intendedDestRef.current.label || label);
      setActiveView('signin');
      syncUrlForView('signin', { replace: true });
    }
  }, [authReady, user, activeView]);

  const navigateToView = useCallback(
    (targetView) => {
      if (!ALL_VIEWS.has(targetView)) return;

      if (PROTECTED_VIEWS.has(targetView) && authReady && !user) {
        const label = VIEW_LABELS[targetView] || '';
        intendedDestRef.current = { view: targetView, label, action: null };
        setIntendedFeatureLabel(label);
        setAuthError('');
        setActiveView('signin');
        syncUrlForView('signin');
        return;
      }

      if (targetView !== 'signin') {
        intendedDestRef.current = null;
        setIntendedFeatureLabel('');
      }
      setAuthError('');
      setActiveView(targetView);
      syncUrlForView(targetView);
    },
    [authReady, user],
  );

  const requestAuthForFeature = useCallback(
    ({ view = 'gallery', label = '', action = null } = {}) => {
      intendedDestRef.current = { view, label, action };
      setIntendedFeatureLabel(label);
      setAuthError('');
      setSelectedArtwork(null);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('artwork');
        window.history.replaceState({}, '', url);
      } catch {
        // ignore URL errors
      }
      setActiveView('signin');
      syncUrlForView('signin');
    },
    [],
  );

  const recordServerEvent = useCallback(
    (payload) => {
      if (!user?.uid) return;
      safeFetchJson('/api/analytics/event', {
        method: 'POST',
        body: payload,
        timeoutMs: 10000,
      }).catch(() => {});
    },
    [user?.uid],
  );

  // Resume intended destination right after sign-in completes
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const pending = intendedDestRef.current;

    if (pending) {
      intendedDestRef.current = null;
      setIntendedFeatureLabel('');
      if (pending.action) {
        pendingActionRef.current = pending.action;
      }

      const targetView = ALL_VIEWS.has(pending.view) ? pending.view : 'gallery';
      setActiveView(targetView);
      syncUrlForView(targetView, { replace: true });
    } else if (activeView === 'signin') {
      setActiveView('gallery');
      syncUrlForView('gallery', { replace: true });
    }
  }, [authReady, user?.uid, activeView]);

  // Execute any pending artwork action once catalogue & session are ready
  const { pinPrimaryArtwork, resetChat } = assistantChat;
  useEffect(() => {
    if (!authReady || !user?.uid || !artworks.length || !pendingActionRef.current) return;
    const act = pendingActionRef.current;
    pendingActionRef.current = null;

    if (!act?.artworkId) return;
    const art = artworks.find((a) => a.id === act.artworkId);
    if (!art) return;

    if (act.type === 'ask-assistant') {
      pinPrimaryArtwork(art.id);
      if (activeView !== 'assistant') {
        setAssistantDrawerOpen(true);
      }
    } else if (act.type === 'inspect-artwork' || act.type === 'favorite') {
      setSelectedArtwork(art);
    }
  }, [authReady, user?.uid, artworks, activeView, pinPrimaryArtwork]);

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
      searchReqIdRef.current += 1;
      setSearchMeta(null);
      setSearchLoading(false);
    }
  }, []);

  const handleResetFilters = useCallback(() => {
    searchReqIdRef.current += 1;
    setFilters(DEFAULT_FILTERS);
    setSearchMeta(null);
    setSearchLoading(false);
  }, []);

  const handleSearchSubmit = useCallback(
    async (queryText) => {
      const clean = String(queryText || '').trim();
      const reqId = ++searchReqIdRef.current;
      if (!clean) {
        setSearchMeta(null);
        setSearchLoading(false);
        return;
      }

      if (!user?.uid) {
        const deterministic = parseNaturalQuery(clean);
        setSearchMeta({
          aiInterpreted: false,
          method: 'Local catalogue matching',
          needsAuthForAi: true,
          intent: {
            categories: deterministic.inferredCategories,
            styles: deterministic.inferredStyles,
            colors: deterministic.inferredColors,
            keywords: deterministic.keywords,
            explanation:
              'Matched locally against museum titles, artists, movements, and pigment families.',
          },
        });
        return;
      }

      setSearchLoading(true);
      recordServerEvent({ type: 'search', query: clean, detail: clean });
      setRecentSearches((prev) => [clean, ...prev.filter((q) => q !== clean)].slice(0, 12));

      try {
        const data = await safeFetchJson('/api/search/interpret', {
          method: 'POST',
          body: { query: clean },
          timeoutMs: 65000,
        });
        if (reqId === searchReqIdRef.current) {
          setSearchMeta({
            aiInterpreted: data.aiInterpreted,
            method: data.method,
            intent: data.intent,
            aiWarning: data.aiWarning,
          });
        }
      } catch (err) {
        if (reqId === searchReqIdRef.current) {
          setSearchMeta({
            aiInterpreted: false,
            method: 'Local catalogue matching',
            intent: null,
            aiWarning: err?.message || 'AI search interpreter unreachable; matched locally.',
          });
        }
      } finally {
        if (reqId === searchReqIdRef.current) {
          setSearchLoading(false);
        }
      }
    },
    [user?.uid, recordServerEvent],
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

      if (user?.uid) {
        recordServerEvent({ type: 'view', artworkId: artwork.id });
        setPopularityMap((prev) => ({ ...prev, [artwork.id]: (prev[artwork.id] || 0) + 1 }));
        try {
          await recordUserHistory(user.uid, artwork);
          const updated = await fetchUserHistory(user.uid);
          setHistory(updated);
        } catch (err) {
          console.error('History update error:', err);
        }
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
      if (!user?.uid) {
        requestAuthForFeature({
          view: 'gallery',
          label: `Saving "${artwork.title}" to Favorites`,
          action: { type: 'favorite', artworkId: artwork.id },
        });
        return;
      }

      const alreadyFav = favoriteIds.has(artwork.id);

      if (alreadyFav) {
        recordServerEvent({ type: 'unfavorite', artworkId: artwork.id });
        setFavorites((prev) => prev.filter((f) => (f.artworkId || f.id) !== artwork.id));
        try {
          await removeUserFavorite(user.uid, artwork.id);
        } catch {
          const fresh = await fetchUserFavorites(user.uid);
          setFavorites(fresh);
          setStatusBanner('Could not remove favorite from cloud storage.');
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
        setFavorites((prev) => [entry, ...prev.filter((f) => (f.artworkId || f.id) !== artwork.id)]);
        try {
          await addUserFavorite(user.uid, artwork);
        } catch {
          const fresh = await fetchUserFavorites(user.uid);
          setFavorites(fresh);
          setStatusBanner('Could not save favorite to cloud storage.');
        }
      }
    },
    [favoriteIds, user?.uid, recordServerEvent, requestAuthForFeature],
  );

  const handleCreateCollection = useCallback(
    async ({ name, notes }) => {
      if (!user?.uid) {
        requestAuthForFeature({ view: 'dashboard', label: 'Curated Collections' });
        return null;
      }
      try {
        const id = await createUserCollection(user.uid, { name, notes, artworkIds: [] });
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
        return id;
      } catch (err) {
        setStatusBanner('Could not create collection in cloud storage.');
        throw err;
      }
    },
    [user?.uid, requestAuthForFeature],
  );

  const handleAddToCollection = useCallback(
    async (collectionId, artworkId) => {
      if (!user?.uid) {
        requestAuthForFeature({ view: 'dashboard', label: 'Curated Collections' });
        return;
      }
      const target = collections.find((c) => c.id === collectionId);
      if (!target) return;
      const nextIds = Array.from(new Set([...(target.artworkIds || []), artworkId])).slice(0, 50);

      try {
        await updateUserCollectionArtworks(user.uid, collectionId, nextIds);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } catch (err) {
        setStatusBanner('Could not update collection in cloud storage.');
        throw err;
      }
    },
    [collections, user?.uid, requestAuthForFeature],
  );

  const handleRemoveFromCollection = useCallback(
    async (collectionId, artworkId) => {
      if (!user?.uid) return;
      const target = collections.find((c) => c.id === collectionId);
      if (!target) return;
      const nextIds = (target.artworkIds || []).filter((id) => id !== artworkId);

      try {
        await updateUserCollectionArtworks(user.uid, collectionId, nextIds);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } catch (err) {
        setStatusBanner('Could not remove artwork from collection in cloud storage.');
        throw err;
      }
    },
    [collections, user?.uid],
  );

  const handleDeleteCollection = useCallback(
    async (collectionId) => {
      if (!user?.uid) return;
      try {
        await deleteUserCollection(user.uid, collectionId);
        const cols = await fetchUserCollections(user.uid);
        setCollections(cols);
      } catch (err) {
        setStatusBanner('Could not delete collection from cloud storage.');
        throw err;
      }
    },
    [user?.uid],
  );

  const handleSaveAnalysis = useCallback(
    async (record) => {
      if (!user?.uid) {
        requestAuthForFeature({ view: 'recognition', label: 'AI Painting Recognition Studio' });
        return;
      }
      try {
        await saveUserAnalysis(user.uid, record);
        const fresh = await fetchUserAnalyses(user.uid);
        setAnalyses(fresh);
      } catch (err) {
        setStatusBanner('Could not save analysis record to cloud storage.');
        throw err;
      }
    },
    [user?.uid, requestAuthForFeature],
  );

  const handleGoogleSignIn = async () => {
    setStatusBanner('');
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err?.message || 'Sign-in was cancelled or blocked.';
      setAuthError(msg);
      if (activeView !== 'signin') {
        setStatusBanner(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleTopBarSignIn = () => {
    if (activeView === 'signin') {
      handleGoogleSignIn();
      return;
    }
    navigateToView('signin');
  };

  const handleSignOut = async () => {
    setStatusBanner('');
    setAuthError('');
    intendedDestRef.current = null;
    pendingActionRef.current = null;
    setIntendedFeatureLabel('');
    try {
      await signOutUser();
      resetChat();
      setAssistantDrawerOpen(false);
      if (PROTECTED_VIEWS.has(activeView)) {
        setActiveView('gallery');
        syncUrlForView('gallery', { replace: true });
      }
    } catch (err) {
      setStatusBanner(err?.message || 'Could not sign out.');
    }
  };

  const handleAskAssistantFromDetail = (artwork) => {
    if (!user?.uid) {
      requestAuthForFeature({
        view: 'assistant',
        label: `Asking ArtMind AI about "${artwork.title}"`,
        action: { type: 'ask-assistant', artworkId: artwork.id },
      });
      return;
    }
    assistantChat.pinPrimaryArtwork(artwork.id);
    handleCloseArtwork();
    if (activeView === 'assistant') {
      setTimeout(() => assistantPageInputRef.current?.focus(), 50);
    } else {
      setAssistantDrawerOpen(true);
    }
  };

  const pinnedArtworkForDrawer = useMemo(() => {
    const targetId = assistantChat.compareA || selectedArtwork?.id || '';
    return artworks.find((a) => a.id === targetId) || null;
  }, [artworks, assistantChat.compareA, selectedArtwork?.id]);

  const isCheckingProtectedAuth = !authReady && PROTECTED_VIEWS.has(activeView);
  const canRenderProtectedView = authReady && Boolean(user);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      <TopBar
        activeView={activeView}
        onNavigate={navigateToView}
        user={user}
        authReady={authReady}
        onSignIn={handleTopBarSignIn}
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
        {isCheckingProtectedAuth && (
          <main className="max-w-[680px] mx-auto px-4 sm:px-8 py-20 text-center">
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/70 p-8 sm:p-10 space-y-3">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#1E3A8A]" aria-hidden="true" />
              <p className="font-display text-2xl text-[#1C1917]">Verifying session…</p>
              <p className="text-xs text-[#57534E]">
                Checking your Google authentication state before loading protected study tools.
              </p>
            </div>
          </main>
        )}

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
            onNavigate={navigateToView}
            user={user}
            loading={loadingCatalogue}
            error={catalogueError}
          />
        )}

        {activeView === 'signin' && (
          <SignInView
            intendedFeatureLabel={intendedFeatureLabel}
            authError={authError}
            signingIn={signingIn}
            onGoogleSignIn={handleGoogleSignIn}
            onBackToGallery={() => navigateToView('gallery')}
          />
        )}

        {activeView === 'recognition' && canRenderProtectedView && (
          <AiRecognitionView
            artworks={artworks}
            onOpenArtwork={handleOpenArtwork}
            onSaveAnalysis={handleSaveAnalysis}
          />
        )}

        {activeView === 'assistant' && canRenderProtectedView && (
          <ArtAssistantView
            artworks={artworks}
            chatState={assistantChat}
            onOpenArtwork={handleOpenArtwork}
            onNavigate={navigateToView}
            composerInputRef={assistantPageInputRef}
          />
        )}

        {activeView === 'dashboard' && canRenderProtectedView && (
          <DashboardView
            artworks={artworks}
            aiConfigured={aiConfigured}
            user={user}
            onSignIn={handleGoogleSignIn}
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
            onNavigate={navigateToView}
          />
        )}

        {activeView === 'analytics' && canRenderProtectedView && (
          <AnalyticsView onOpenArtwork={handleOpenArtwork} />
        )}
      </div>

      <Footer onNavigate={navigateToView} artworkCount={artworks.length} user={user} />

      {authReady && Boolean(user) && (
        <FloatingAiAssistant
          isOpen={assistantDrawerOpen}
          onToggle={() => setAssistantDrawerOpen((prev) => !prev)}
          onClose={() => setAssistantDrawerOpen(false)}
          activeView={activeView}
          modalOpen={Boolean(selectedArtwork)}
          artworks={artworks}
          pinnedArtwork={pinnedArtworkForDrawer}
          onClearPinnedArtwork={
            assistantChat.compareA ? () => assistantChat.setCompareA('') : undefined
          }
          onPinArtwork={assistantChat.pinPrimaryArtwork}
          chatState={assistantChat}
          onOpenArtwork={handleOpenArtwork}
          onNavigate={navigateToView}
          onFocusPageComposer={() => {
            assistantPageInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            assistantPageInputRef.current?.focus();
          }}
        />
      )}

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
          user={user}
          onRequireAuth={requestAuthForFeature}
          onRecordExport={(id, fmt) => {
            if (user?.uid) {
              recordServerEvent({ type: 'export', artworkId: id, detail: `${fmt} export` });
            }
          }}
        />
      )}
    </div>
  );
}
