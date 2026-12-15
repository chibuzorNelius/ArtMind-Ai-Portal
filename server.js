import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORE_CATEGORIES,
  cosineSimilarity,
  extractFacets,
  filterAndSortArtworks,
  parseNaturalQuery,
  rankSimilarByMetadataAndPalette,
} from './src/utils/catalogueEngine.js';
import {
  analyzeArtworkImage,
  createCatalogueEmbeddings,
  createTextEmbedding,
  formatAiError,
  generateAiRecommendations,
  generateArtworkInsight,
  generateAssistantReply,
  getAiClient,
  getAiConfig,
  interpretSearchQuery,
  streamAssistantReply,
} from './server/aiProvider.js';
import {
  applySecurityHeaders,
  computeCatalogueHash,
  createRateLimiter,
  validateImagePayload,
} from './server/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ARTWORKS_PATH = path.join(__dirname, 'src', 'data', 'artworks.json');

function resolveWritableDataDir() {
  const preferred = path.join(__dirname, 'data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'artmind-data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const ANALYTICS_PATH = path.join(DATA_DIR, 'analytics.json');
const INSIGHTS_CACHE_PATH = path.join(DATA_DIR, 'insights-cache.json');
const EMBEDDINGS_CACHE_PATH = path.join(DATA_DIR, 'catalogue-embeddings.json');

const artworks = JSON.parse(fs.readFileSync(ARTWORKS_PATH, 'utf8'));
const artworksById = new Map(artworks.map((a) => [a.id, a]));
const facets = extractFacets(artworks);
const catalogueHash = computeCatalogueHash(artworks);

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, filePath);
    return true;
  } catch (err) {
    console.warn(`Unable to persist ${path.basename(filePath)}: ${err.message}`);
    return false;
  }
}

function getInitialAnalytics() {
  const now = new Date().toISOString();
  return {
    source: 'ArtMind Express Interaction Store (real recorded events only)',
    startedAt: now,
    lastUpdatedAt: now,
    totals: {
      views: 0,
      favorites: 0,
      unfavorites: 0,
      searches: 0,
      analyses: 0,
      assistantMessages: 0,
      exports: 0,
    },
    viewsByArtwork: {},
    favoritesByArtwork: {},
    viewsByCategory: {},
    viewsByStyle: {},
    recentSearches: [],
    recentEvents: [],
  };
}

let analyticsState = readJsonSafe(ANALYTICS_PATH, null) || getInitialAnalytics();
if (!fs.existsSync(ANALYTICS_PATH)) {
  writeJsonSafe(ANALYTICS_PATH, analyticsState);
}

// Load caches and automatically invalidate incompatible non-Gemini entries
const rawInsightsCache = readJsonSafe(INSIGHTS_CACHE_PATH, {});
const insightsCache = {};
for (const [id, entry] of Object.entries(rawInsightsCache || {})) {
  if (entry && entry.provider === 'gemini') {
    insightsCache[id] = entry;
  }
}
if (Object.keys(rawInsightsCache || {}).length !== Object.keys(insightsCache).length) {
  writeJsonSafe(INSIGHTS_CACHE_PATH, insightsCache);
}

function isCompatibleEmbeddingsCache(cache) {
  const { models } = getAiConfig();
  return Boolean(
    cache &&
      cache.provider === 'gemini' &&
      cache.model === models.embeddings &&
      cache.catalogueHash === catalogueHash &&
      Array.isArray(cache.vectors) &&
      cache.vectors.length === artworks.length,
  );
}

let embeddingsCache = readJsonSafe(EMBEDDINGS_CACHE_PATH, null);
if (embeddingsCache && !isCompatibleEmbeddingsCache(embeddingsCache)) {
  embeddingsCache = null;
  try {
    fs.unlinkSync(EMBEDDINGS_CACHE_PATH);
  } catch {
    // ignore cleanup errors
  }
}

// Short-lived LRU cache (max 80 entries, 15 min TTL) for AI recommendations to avoid redundant Gemini calls
const recommendationsCache = new Map();
const REC_CACHE_TTL_MS = 15 * 60 * 1000;
const recInFlight = new Map();

// Short-lived LRU cache (max 150 entries, 30 min TTL) for natural-language search interpretation
const searchInterpretCache = new Map();
const SEARCH_CACHE_TTL_MS = 30 * 60 * 1000;
const searchInFlight = new Map();

// In-flight deduplication for artwork insights
const insightInFlight = new Map();

function getCachedSearchIntent(key) {
  const hit = searchInterpretCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.createdAt > SEARCH_CACHE_TTL_MS) {
    searchInterpretCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCachedSearchIntent(key, value) {
  if (searchInterpretCache.size >= 150) {
    const oldestKey = searchInterpretCache.keys().next().value;
    if (oldestKey !== undefined) searchInterpretCache.delete(oldestKey);
  }
  searchInterpretCache.set(key, { createdAt: Date.now(), value });
}

function getCachedRecommendation(key) {
  const hit = recommendationsCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.createdAt > REC_CACHE_TTL_MS) {
    recommendationsCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCachedRecommendation(key, value) {
  if (recommendationsCache.size >= 80) {
    const oldestKey = recommendationsCache.keys().next().value;
    if (oldestKey !== undefined) recommendationsCache.delete(oldestKey);
  }
  recommendationsCache.set(key, { createdAt: Date.now(), value });
}

function getPopularityMap() {
  const pop = {};
  for (const [id, count] of Object.entries(analyticsState.viewsByArtwork || {})) {
    pop[id] = (pop[id] || 0) + count;
  }
  for (const [id, count] of Object.entries(analyticsState.favoritesByArtwork || {})) {
    pop[id] = (pop[id] || 0) + count * 3;
  }
  return pop;
}

function recordAnalyticsEvent(event) {
  const { type, artworkId, query, detail } = event || {};
  const allowed = new Set(['view', 'favorite', 'unfavorite', 'search', 'analyze', 'assistant', 'export']);
  if (!allowed.has(type)) return false;

  if (artworkId && !artworksById.has(String(artworkId))) {
    return false;
  }

  const now = new Date().toISOString();
  analyticsState.lastUpdatedAt = now;

  const art = artworkId ? artworksById.get(String(artworkId)) : null;

  if (type === 'view') {
    analyticsState.totals.views += 1;
    if (art) {
      analyticsState.viewsByArtwork[art.id] = (analyticsState.viewsByArtwork[art.id] || 0) + 1;
      analyticsState.viewsByCategory[art.category] = (analyticsState.viewsByCategory[art.category] || 0) + 1;
      analyticsState.viewsByStyle[art.style] = (analyticsState.viewsByStyle[art.style] || 0) + 1;
    }
  } else if (type === 'favorite') {
    analyticsState.totals.favorites += 1;
    if (art) {
      analyticsState.favoritesByArtwork[art.id] = (analyticsState.favoritesByArtwork[art.id] || 0) + 1;
    }
  } else if (type === 'unfavorite') {
    analyticsState.totals.unfavorites += 1;
    if (art && analyticsState.favoritesByArtwork[art.id]) {
      analyticsState.favoritesByArtwork[art.id] = Math.max(0, analyticsState.favoritesByArtwork[art.id] - 1);
    }
  } else if (type === 'search') {
    analyticsState.totals.searches += 1;
    const cleanQ = (typeof query === 'string' ? query : '').trim().slice(0, 120);
    if (cleanQ) {
      analyticsState.recentSearches = [
        { query: cleanQ, timestamp: now },
        ...analyticsState.recentSearches.filter((s) => s.query !== cleanQ),
      ].slice(0, 20);
    }
  } else if (type === 'analyze') {
    analyticsState.totals.analyses += 1;
  } else if (type === 'assistant') {
    analyticsState.totals.assistantMessages += 1;
  } else if (type === 'export') {
    analyticsState.totals.exports += 1;
  }

  analyticsState.recentEvents = [
    {
      type,
      artworkId: art ? art.id : null,
      artworkTitle: art ? art.title : null,
      detail: typeof detail === 'string' && detail.trim() ? detail.trim().slice(0, 140) : null,
      timestamp: now,
    },
    ...analyticsState.recentEvents,
  ].slice(0, 40);

  writeJsonSafe(ANALYTICS_PATH, analyticsState);
  return true;
}

let embeddingsWarmingPromise = null;

async function ensureCatalogueEmbeddings() {
  if (isCompatibleEmbeddingsCache(embeddingsCache)) {
    return embeddingsCache;
  }
  if (!getAiClient()) return null;
  if (embeddingsWarmingPromise) return embeddingsWarmingPromise;

  embeddingsWarmingPromise = (async () => {
    try {
      const nextCache = await createCatalogueEmbeddings(artworks, catalogueHash);
      if (nextCache && isCompatibleEmbeddingsCache(nextCache)) {
        embeddingsCache = nextCache;
        writeJsonSafe(EMBEDDINGS_CACHE_PATH, embeddingsCache);
        return embeddingsCache;
      }
      return null;
    } catch (err) {
      console.warn('Unable to warm Gemini catalogue embeddings:', err?.message || 'unknown error');
      return null;
    } finally {
      embeddingsWarmingPromise = null;
    }
  })();

  return embeddingsWarmingPromise;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(applySecurityHeaders);
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: IS_PROD ? '7d' : 0 }));

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Rate limiters protecting AI billing and analytics storage
const aiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, name: 'ai' });
const searchLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, name: 'search' });
const analyticsLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 90, name: 'analytics' });

app.get('/api/health', (_req, res) => {
  const aiConfig = getAiConfig();
  res.json({
    ok: true,
    artworkCount: artworks.length,
    provider: aiConfig.provider,
    aiConfigured: aiConfig.configured,
    embeddingsReady: isCompatibleEmbeddingsCache(embeddingsCache),
    models: aiConfig.models,
  });
});

app.get('/api/artworks', (_req, res) => {
  res.json({
    artworks,
    facets,
    popularity: getPopularityMap(),
    total: artworks.length,
    aiConfigured: getAiConfig().configured,
  });
});

app.get('/api/artworks/:id', (req, res) => {
  const art = artworksById.get(req.params.id);
  if (!art) {
    return res.status(404).json({ error: 'Artwork not found in catalogue.' });
  }
  const related = (art.relatedIds || [])
    .map((id) => artworksById.get(id))
    .filter(Boolean);
  return res.json({
    artwork: art,
    related,
    cachedInsight: insightsCache[art.id] || null,
  });
});

app.post('/api/search/interpret', searchLimiter, async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'Query cannot be empty.' });
  }
  if (query.length > 240) {
    return res.status(400).json({ error: 'Query exceeds 240 characters.' });
  }

  const deterministic = parseNaturalQuery(query);
  if (!getAiClient()) {
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap());
    return res.json({
      aiInterpreted: false,
      provider: 'deterministic',
      method: 'Deterministic lexical and structured synonym parser',
      intent: {
        categories: deterministic.inferredCategories,
        styles: deterministic.inferredStyles,
        colors: deterministic.inferredColors,
        keywords: deterministic.keywords,
        explanation:
          'Gemini is not configured; matched locally against titles, artists, styles, mediums, descriptions, and color families.',
      },
      results: matches,
    });
  }

  const cacheKey = query.toLowerCase();
  const cached = getCachedSearchIntent(cacheKey);
  if (cached) {
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap(), cached.intent);
    return res.json({
      aiInterpreted: true,
      provider: 'gemini',
      model: cached.model,
      cached: true,
      method: `Gemini (${cached.model}) natural-language query interpretation + structured museum ranking`,
      intent: cached.intent,
      results: matches,
    });
  }

  try {
    let pending = searchInFlight.get(cacheKey);
    if (!pending) {
      pending = interpretSearchQuery(query).finally(() => searchInFlight.delete(cacheKey));
      searchInFlight.set(cacheKey, pending);
    }
    const { intent, model } = await pending;
    setCachedSearchIntent(cacheKey, { intent, model });
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap(), intent);
    return res.json({
      aiInterpreted: true,
      provider: 'gemini',
      model,
      cached: false,
      method: `Gemini (${model}) natural-language query interpretation + structured museum ranking`,
      intent,
      results: matches,
    });
  } catch (err) {
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap());
    const formatted = formatAiError(err);
    return res.json({
      aiInterpreted: false,
      provider: 'deterministic',
      aiWarning: formatted.message,
      method: 'Fallback lexical and structured synonym parser',
      intent: {
        categories: deterministic.inferredCategories,
        styles: deterministic.inferredStyles,
        colors: deterministic.inferredColors,
        keywords: deterministic.keywords,
        explanation: 'Gemini query interpreter temporarily unavailable; used deterministic catalogue matching.',
      },
      results: matches,
    });
  }
});

app.post('/api/ai/analyze-image', aiLimiter, async (req, res) => {
  const { imageBase64, mimeType, fileName } = req.body || {};

  const validation = validateImagePayload({ imageBase64, mimeType });
  if (!validation.ok) {
    return res.status(validation.status).json({ error: validation.error });
  }

  if (!getAiClient()) {
    return res.status(503).json({
      code: 'GEMINI_KEY_ERROR',
      error:
        'Gemini vision service is not configured on this server. Set the GEMINI_API_KEY environment variable to run image recognition.',
    });
  }

  try {
    const { model, analysis } = await analyzeArtworkImage({
      imageBase64: validation.cleanBase64,
      mimeType,
    });

    // Similarity retrieval: combine Gemini text embeddings (from visual analysis) + RGB palette & metadata similarity
    let similarResults = [];
    let retrievalMethod = 'Catalogue metadata & RGB palette similarity';

    try {
      const catEmb = isCompatibleEmbeddingsCache(embeddingsCache)
        ? embeddingsCache
        : await ensureCatalogueEmbeddings();

      if (catEmb) {
        const embeddingText = `${analysis.likelyStyle}. ${analysis.likelyCategory}. ${analysis.subjectMatter}. ${(analysis.visualCharacteristics || []).join(' ')} ${(analysis.searchKeywords || []).join(', ')}`;
        const queryVec = await createTextEmbedding(embeddingText);

        if (queryVec) {
          const dominantHexes = (analysis.dominantColors || []).map((c) => c.hex);
          const metaRanked = new Map(
            rankSimilarByMetadataAndPalette(
              {
                likelyCategory: analysis.likelyCategory,
                likelyStyle: analysis.likelyStyle,
                dominantHexes,
                keywords: analysis.searchKeywords || [],
              },
              artworks,
              artworks.length,
            ).map((r) => [r.artwork.id, r.score]),
          );

          similarResults = artworks
            .map((art, idx) => {
              const vec = catEmb.vectors[idx];
              const embSim = Math.max(0, cosineSimilarity(queryVec, vec));
              const metaScore = metaRanked.get(art.id) || 0;
              const combined = embSim * 0.65 + metaScore * 0.35;
              return {
                artwork: art,
                similarityScore: Number(Math.max(0, Math.min(1, combined)).toFixed(3)),
                matchBasis: `${art.category} · ${art.style}`,
              };
            })
            .sort((a, b) => b.similarityScore - a.similarityScore)
            .slice(0, 6);

          retrievalMethod = `Gemini semantic embeddings (${catEmb.model}) + RGB palette & metadata ranking`;
        }
      }
    } catch {
      // Fall back to deterministic metadata + RGB palette similarity
    }

    if (!similarResults.length) {
      const dominantHexes = (analysis.dominantColors || []).map((c) => c.hex);
      similarResults = rankSimilarByMetadataAndPalette(
        {
          likelyCategory: analysis.likelyCategory,
          likelyStyle: analysis.likelyStyle,
          dominantHexes,
          keywords: analysis.searchKeywords || [],
        },
        artworks,
        6,
      ).map((r) => ({
        artwork: r.artwork,
        similarityScore: r.score,
        matchBasis: `${r.artwork.category} · ${r.artwork.style}`,
      }));
    }

    const safeFileName = String(fileName || 'uploaded-image')
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 80);

    recordAnalyticsEvent({
      type: 'analyze',
      detail: `${safeFileName} (${analysis.likelyStyle})`,
    });

    return res.json({
      provider: 'gemini',
      model,
      retrievalMethod,
      analysis,
      similarArtworks: similarResults,
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.post('/api/ai/artwork-insight', aiLimiter, async (req, res) => {
  const artworkId = String(req.body?.artworkId || '').trim();
  const art = artworksById.get(artworkId);
  if (!art) {
    return res.status(404).json({ error: 'Artwork not found.' });
  }

  if (insightsCache[art.id]) {
    return res.json({ cached: true, insight: insightsCache[art.id] });
  }

  if (!getAiClient()) {
    return res.status(503).json({
      code: 'GEMINI_KEY_ERROR',
      error: 'Gemini service is not configured on this server. Set the GEMINI_API_KEY environment variable.',
    });
  }

  try {
    let pending = insightInFlight.get(art.id);
    if (!pending) {
      pending = generateArtworkInsight(art).finally(() => insightInFlight.delete(art.id));
      insightInFlight.set(art.id, pending);
    }
    const insight = await pending;
    insightsCache[art.id] = insight;
    writeJsonSafe(INSIGHTS_CACHE_PATH, insightsCache);
    return res.json({ cached: false, insight });
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

function buildAssistantContext(cleanMsg, contextArtworkIds = []) {
  const explicitWorks = (Array.isArray(contextArtworkIds) ? contextArtworkIds : [])
    .slice(0, 3)
    .map((id) => artworksById.get(id))
    .filter(Boolean);

  const retrievedWorks = filterAndSortArtworks(artworks, { query: cleanMsg }, getPopularityMap()).slice(0, 5);

  const contextMap = new Map();
  for (const w of [...explicitWorks, ...retrievedWorks]) {
    contextMap.set(w.id, w);
  }
  const groundedWorks = Array.from(contextMap.values()).slice(0, 6);
  return { explicitWorks, groundedWorks };
}

app.post('/api/ai/assistant/stream', aiLimiter, async (req, res) => {
  const { message, history = [], contextArtworkIds = [] } = req.body || {};
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }
  if (cleanMsg.length > 1500) {
    return res.status(400).json({ error: 'Message is too long (max 1500 characters).' });
  }

  if (!getAiClient()) {
    return res.status(503).json({
      code: 'GEMINI_KEY_ERROR',
      error: 'Gemini assistant is not configured on this server. Set the GEMINI_API_KEY environment variable to enable chat.',
    });
  }

  const { explicitWorks, groundedWorks } = buildAssistantContext(cleanMsg, contextArtworkIds);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  const sendEvent = (payload) => {
    if (res.writableEnded || abortController.signal.aborted) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const { model, referencedArtworkIds } = await streamAssistantReply({
      message: cleanMsg,
      history,
      groundedWorks,
      totalArtworks: artworks.length,
      signal: abortController.signal,
      onDelta: (text) => sendEvent({ type: 'delta', text }),
    });

    if (abortController.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }

    const validIds = referencedArtworkIds.filter((id) => artworksById.has(id)).slice(0, 4);
    recordAnalyticsEvent({
      type: 'assistant',
      artworkId: explicitWorks[0]?.id || null,
      detail: cleanMsg.slice(0, 80),
    });

    sendEvent({
      type: 'done',
      provider: 'gemini',
      model,
      referencedArtworks: validIds.map((id) => artworksById.get(id)),
      groundedCount: groundedWorks.length,
    });
  } catch (err) {
    const formatted = formatAiError(err);
    sendEvent({ type: 'error', error: formatted.message, code: formatted.code });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/ai/assistant', aiLimiter, async (req, res) => {
  const { message, history = [], contextArtworkIds = [] } = req.body || {};
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }
  if (cleanMsg.length > 1500) {
    return res.status(400).json({ error: 'Message is too long (max 1500 characters).' });
  }

  if (!getAiClient()) {
    return res.status(503).json({
      code: 'GEMINI_KEY_ERROR',
      error: 'Gemini assistant is not configured on this server. Set the GEMINI_API_KEY environment variable to enable chat.',
    });
  }

  // Retrieve relevant artworks from the catalogue for grounded RAG
  const { explicitWorks, groundedWorks } = buildAssistantContext(cleanMsg, contextArtworkIds);

  try {
    const { model, reply, referencedArtworkIds } = await generateAssistantReply({
      message: cleanMsg,
      history,
      groundedWorks,
      totalArtworks: artworks.length,
    });

    const validIds = referencedArtworkIds.filter((id) => artworksById.has(id)).slice(0, 4);

    recordAnalyticsEvent({
      type: 'assistant',
      artworkId: explicitWorks[0]?.id || null,
      detail: cleanMsg.slice(0, 80),
    });

    return res.json({
      provider: 'gemini',
      model,
      reply,
      referencedArtworks: validIds.map((id) => artworksById.get(id)),
      groundedCount: groundedWorks.length,
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.post('/api/ai/recommendations', aiLimiter, async (req, res) => {
  const favoriteIds = (Array.isArray(req.body?.favoriteIds) ? req.body.favoriteIds : [])
    .filter((id) => typeof id === 'string')
    .map((id) => id.trim())
    .filter((id) => artworksById.has(id))
    .slice(0, 20);
  const viewedIds = (Array.isArray(req.body?.viewedIds) ? req.body.viewedIds : [])
    .filter((id) => typeof id === 'string')
    .map((id) => id.trim())
    .filter((id) => artworksById.has(id))
    .slice(0, 20);
  const searchQueries = (Array.isArray(req.body?.searchQueries) ? req.body.searchQueries : [])
    .filter((q) => typeof q === 'string')
    .map((q) => q.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 10);
  const limit = Math.max(1, Math.min(8, Number(req.body?.limit) || 6));

  if (!favoriteIds.length && !viewedIds.length && !searchQueries.length) {
    return res.status(400).json({ error: 'At least one user preference signal is required.' });
  }

  if (!getAiClient()) {
    return res.status(503).json({
      code: 'GEMINI_KEY_ERROR',
      error: 'Gemini recommendations are unavailable without GEMINI_API_KEY.',
    });
  }

  const cacheKey = JSON.stringify({ favoriteIds, viewedIds, searchQueries, limit });
  const cached = getCachedRecommendation(cacheKey);
  if (cached) {
    return res.json({ ...cached, cached: true });
  }

  try {
    let pending = recInFlight.get(cacheKey);
    if (!pending) {
      pending = generateAiRecommendations({
        artworks,
        artworksById,
        favoriteIds,
        viewedIds,
        searchQueries,
        limit,
      }).finally(() => recInFlight.delete(cacheKey));
      recInFlight.set(cacheKey, pending);
    }
    const result = await pending;
    const payload = {
      provider: 'gemini',
      model: result.model,
      recommendations: result.recommendations,
      cached: false,
    };
    if (result.recommendations.length) {
      setCachedRecommendation(cacheKey, payload);
    }
    return res.json(payload);
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.get('/api/analytics', (_req, res) => {
  const topViewed = Object.entries(analyticsState.viewsByArtwork || {})
    .map(([id, count]) => ({ artwork: artworksById.get(id), count }))
    .filter((x) => x.artwork)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topFavorited = Object.entries(analyticsState.favoritesByArtwork || {})
    .map(([id, count]) => ({ artwork: artworksById.get(id), count }))
    .filter((x) => x.artwork && x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const categoryBreakdown = CORE_CATEGORIES.map((cat) => ({
    category: cat,
    catalogCount: artworks.filter((a) => a.category === cat).length,
    views: analyticsState.viewsByCategory[cat] || 0,
  }));

  res.json({
    ...analyticsState,
    topViewed,
    topFavorited,
    categoryBreakdown,
  });
});

app.post('/api/analytics/event', analyticsLimiter, (req, res) => {
  const ok = recordAnalyticsEvent(req.body);
  if (!ok) {
    return res.status(400).json({ error: 'Invalid analytics event payload.' });
  }
  return res.json({ ok: true, totals: analyticsState.totals });
});

// Handle malformed JSON or oversized upload payloads cleanly
app.use((err, _req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload exceeds the maximum allowed size.' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  return next(err);
});

async function startServer() {
  const aiConfig = getAiConfig();
  if (!aiConfig.configured) {
    console.warn(
      '[ArtMind] GEMINI_API_KEY is not configured or still set to placeholder. AI endpoints will return 503 and search will use local matching until GEMINI_API_KEY is set.',
    );
  }

  // Ensure unmatched /api/* routes return JSON 404 rather than SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!IS_PROD) {
    app.use('/artworks', (_req, res) => {
      res.status(404).end();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    const indexFile = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexFile)) {
      throw new Error('Production build missing (dist/index.html). Run "npm run build" before starting in production.');
    }
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.use('/artworks', (_req, res) => {
      res.status(404).end();
    });
    app.get('*', (_req, res) => {
      res.sendFile(indexFile);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `ArtMind AI Portal server listening on http://localhost:${PORT} (${IS_PROD ? 'production' : 'development'} | Gemini configured: ${aiConfig.configured} | dataDir: ${DATA_DIR})`,
    );
    if (aiConfig.configured && !isCompatibleEmbeddingsCache(embeddingsCache)) {
      ensureCatalogueEmbeddings().catch(() => {});
    }
  });

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}, shutting down ArtMind server cleanly...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err?.message || err);
  process.exit(1);
});
