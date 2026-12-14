import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CORE_CATEGORIES,
  COLOR_FAMILIES,
  cosineSimilarity,
  extractFacets,
  filterAndSortArtworks,
  parseNaturalQuery,
  rankSimilarByMetadataAndPalette,
} from './src/utils/catalogueEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ARTWORKS_PATH = path.join(__dirname, 'src', 'data', 'artworks.json');
const DATA_DIR = path.join(__dirname, 'data');
const ANALYTICS_PATH = path.join(DATA_DIR, 'analytics.json');
const INSIGHTS_CACHE_PATH = path.join(DATA_DIR, 'insights-cache.json');
const EMBEDDINGS_CACHE_PATH = path.join(DATA_DIR, 'catalogue-embeddings.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const artworks = JSON.parse(fs.readFileSync(ARTWORKS_PATH, 'utf8'));
const artworksById = new Map(artworks.map((a) => [a.id, a]));
const facets = extractFacets(artworks);

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath);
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

let insightsCache = readJsonSafe(INSIGHTS_CACHE_PATH, {});
let embeddingsCache = readJsonSafe(EMBEDDINGS_CACHE_PATH, null);

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatAiError(err) {
  const msg = err?.message || String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
    return {
      status: 503,
      code: 'GEMINI_KEY_ERROR',
      message: 'Gemini API key is missing or invalid. Please check Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message: 'Gemini API quota or rate limit exceeded. Please try again shortly.',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: 'Unable to complete Gemini AI request right now. Please retry.',
  };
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

  const now = new Date().toISOString();
  analyticsState.lastUpdatedAt = now;

  const art = artworkId ? artworksById.get(artworkId) : null;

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
    const cleanQ = String(query || '').trim().slice(0, 120);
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
      detail: detail ? String(detail).slice(0, 140) : null,
      timestamp: now,
    },
    ...analyticsState.recentEvents,
  ].slice(0, 40);

  writeJsonSafe(ANALYTICS_PATH, analyticsState);
  return true;
}

let embeddingsWarmingPromise = null;

async function ensureCatalogueEmbeddings(ai) {
  if (embeddingsCache && Array.isArray(embeddingsCache.vectors) && embeddingsCache.vectors.length === artworks.length) {
    return embeddingsCache;
  }
  if (embeddingsWarmingPromise) return embeddingsWarmingPromise;

  embeddingsWarmingPromise = (async () => {
    try {
      const vectors = new Array(artworks.length);
      const batchSize = 10;
      for (let i = 0; i < artworks.length; i += batchSize) {
        const batch = artworks.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map((a) =>
            ai.models.embedContent({
              model: 'gemini-embedding-2',
              contents: `${a.title} by ${a.artist} (${a.date}). Category: ${a.category}. Style: ${a.style}. Medium: ${a.medium}. Colors: ${(a.colorFamilies || []).join(', ')}. ${a.description}`,
            }),
          ),
        );
        results.forEach((res, offset) => {
          vectors[i + offset] = res.embeddings?.[0]?.values || null;
        });
      }

      if (vectors.every((v) => Array.isArray(v) && v.length > 0)) {
        embeddingsCache = {
          model: 'gemini-embedding-2',
          createdAt: new Date().toISOString(),
          vectors,
        };
        writeJsonSafe(EMBEDDINGS_CACHE_PATH, embeddingsCache);
        return embeddingsCache;
      }
      return null;
    } finally {
      embeddingsWarmingPromise = null;
    }
  })();

  return embeddingsWarmingPromise;
}

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  const aiConfigured = Boolean(getAiClient());
  res.json({
    ok: true,
    artworkCount: artworks.length,
    aiConfigured,
    models: {
      visionAndChat: 'gemini-4-hydrogen',
      embeddings: 'gemini-embedding-2',
    },
  });
});

app.get('/api/artworks', (_req, res) => {
  res.json({
    artworks,
    facets,
    popularity: getPopularityMap(),
    total: artworks.length,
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
  res.json({
    artwork: art,
    related,
    cachedInsight: insightsCache[art.id] || null,
  });
});

app.post('/api/search/interpret', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'Query cannot be empty.' });
  }
  if (query.length > 240) {
    return res.status(400).json({ error: 'Query exceeds 240 characters.' });
  }

  const deterministic = parseNaturalQuery(query);
  const ai = getAiClient();

  if (!ai) {
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap());
    return res.json({
      aiInterpreted: false,
      method: 'Deterministic lexical and structured synonym parser',
      intent: {
        categories: deterministic.inferredCategories,
        styles: deterministic.inferredStyles,
        colors: deterministic.inferredColors,
        keywords: deterministic.keywords,
        explanation: 'Matched against artwork titles, artists, styles, mediums, descriptions, and extracted color families.',
      },
      results: matches,
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Interpret this art museum search query into structured filter signals.\nQuery: "${query}"\nAllowed categories: ${CORE_CATEGORIES.join(', ')}.\nAllowed color families: ${COLOR_FAMILIES.join(', ')}.\nReturn only relevant matches and concise descriptive keywords.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: 'You parse art discovery queries into structured museum filter intents. Never invent filters unrelated to the query.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            categories: { type: Type.ARRAY, items: { type: Type.STRING } },
            styles: { type: Type.ARRAY, items: { type: Type.STRING } },
            colors: { type: Type.ARRAY, items: { type: Type.STRING } },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            minYear: { type: Type.INTEGER },
            maxYear: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['categories', 'styles', 'colors', 'keywords', 'explanation'],
        },
      },
    });

    const parsedIntent = JSON.parse((response.text || '{}').trim());
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap(), parsedIntent);
    return res.json({
      aiInterpreted: true,
      method: 'Gemini natural-language query interpretation + structured museum ranking',
      intent: parsedIntent,
      results: matches,
    });
  } catch (err) {
    const matches = filterAndSortArtworks(artworks, { query }, getPopularityMap());
    const formatted = formatAiError(err);
    return res.json({
      aiInterpreted: false,
      aiWarning: formatted.message,
      method: 'Fallback lexical and structured synonym parser',
      intent: {
        categories: deterministic.inferredCategories,
        styles: deterministic.inferredStyles,
        colors: deterministic.inferredColors,
        keywords: deterministic.keywords,
        explanation: 'AI query interpreter unavailable; used deterministic catalogue matching.',
      },
      results: matches,
    });
  }
});

app.post('/api/ai/analyze-image', async (req, res) => {
  const { imageBase64, mimeType, fileName } = req.body || {};

  const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!mimeType || !allowedMimes.has(mimeType)) {
    return res.status(400).json({ error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP painting image.' });
  }
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ error: 'Missing image data.' });
  }

  const approxBytes = Math.ceil((imageBase64.length * 3) / 4);
  if (approxBytes > 6 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image exceeds the 6 MB upload limit.' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI vision service is not configured on this server. Set GEMINI_API_KEY in Secrets to run image recognition.',
    });
  }

  try {
    const prompt = `Analyze this uploaded artwork image honestly as an art-historical visual classifier.
Identify:
1. likelyStyle: the closest art movement or stylistic tradition (with an honest caveat if uncertain).
2. styleConfidence: an approximate model-estimated likelihood label and score between 0 and 1 (never claim 100% certainty; note that this is an AI visual estimate, not provenance verification).
3. likelyCategory: choose the closest match among (${CORE_CATEGORIES.join(', ')}).
4. subjectMatter: concise description of depicted subject or abstract composition.
5. dominantColors: 4 to 5 hex colors and descriptive pigment names visible in the work.
6. visualCharacteristics: 3 to 5 concise observations on brushwork, lighting, composition, and surface feel.
7. conciseExplanation: 2-3 clear sentences explaining why the visual evidence suggests this style and category.
8. searchKeywords: 5 to 8 keywords for matching similar catalogue paintings.`;

    const visionResponse = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            likelyStyle: { type: Type.STRING },
            styleConfidence: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.NUMBER },
                label: { type: Type.STRING },
                caveat: { type: Type.STRING },
              },
              required: ['score', 'label', 'caveat'],
            },
            likelyCategory: { type: Type.STRING },
            subjectMatter: { type: Type.STRING },
            dominantColors: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  hex: { type: Type.STRING },
                  name: { type: Type.STRING },
                },
                required: ['hex', 'name'],
              },
            },
            visualCharacteristics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            conciseExplanation: { type: Type.STRING },
            searchKeywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'likelyStyle',
            'styleConfidence',
            'likelyCategory',
            'subjectMatter',
            'dominantColors',
            'visualCharacteristics',
            'conciseExplanation',
            'searchKeywords',
          ],
        },
      },
    });

    const analysis = JSON.parse((visionResponse.text || '{}').trim());
    if (Array.isArray(analysis.dominantColors)) {
      analysis.dominantColors = analysis.dominantColors.map((c) => ({
        ...c,
        hex: String(c.hex || '#78716C').startsWith('#') ? String(c.hex).toUpperCase() : `#${String(c.hex).toUpperCase()}`,
      }));
    }

    // Similarity retrieval: combine gemini-embedding-2 (multimodal image+text) + palette & metadata similarity
    let similarResults = [];
    let retrievalMethod = 'Catalogue metadata & RGB palette similarity';

    try {
      const catEmb = embeddingsCache && Array.isArray(embeddingsCache.vectors) && embeddingsCache.vectors.length === artworks.length
        ? embeddingsCache
        : null;
      if (catEmb) {
        const [textEmbRes, imgEmbRes] = await Promise.all([
          ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: `${analysis.likelyStyle} ${analysis.likelyCategory}. ${analysis.subjectMatter}. ${(analysis.visualCharacteristics || []).join(' ')}`,
          }),
          ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
          }),
        ]);

        const textVec = textEmbRes.embeddings?.[0]?.values;
        const imgVec = imgEmbRes.embeddings?.[0]?.values;

        if (textVec && imgVec) {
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
              const embSim = (cosineSimilarity(imgVec, vec) + cosineSimilarity(textVec, vec)) / 2;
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

          retrievalMethod = 'Multimodal Gemini embeddings (gemini-embedding-2) + RGB palette & metadata ranking';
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

    recordAnalyticsEvent({
      type: 'analyze',
      detail: `${fileName || 'uploaded-image'} (${analysis.likelyStyle})`,
    });

    return res.json({
      model: 'gemini-4-hydrogen',
      retrievalMethod,
      analysis,
      similarArtworks: similarResults,
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.post('/api/ai/artwork-insight', async (req, res) => {
  const artworkId = String(req.body?.artworkId || '').trim();
  const art = artworksById.get(artworkId);
  if (!art) {
    return res.status(404).json({ error: 'Artwork not found.' });
  }

  if (insightsCache[art.id]) {
    return res.json({ cached: true, insight: insightsCache[art.id] });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI service is not configured on this server.',
    });
  }

  try {
    const prompt = `Provide an insightful, concise curatorial interpretation for this verified museum painting.
Verified museum record:
- Title: ${art.title}
- Artist: ${art.artist} (${art.artistBio || 'biography not supplied'})
- Date: ${art.date}
- Category: ${art.category}
- Style: ${art.style}
- Medium: ${art.medium}
- Dimensions: ${art.dimensions}
- Source Museum: ${art.sourceName} (${art.accessionNumber})
- Description from archive: ${art.description}

Rules:
- Do NOT invent biographical dates, provenance owners, or archival facts not listed above or well-established in art history for this exact work.
- Clearly frame visual reading and thematic discussion as AI curatorial interpretation.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualReading: { type: Type.STRING },
            techniqueAndLight: { type: Type.STRING },
            artHistoricalSignificance: { type: Type.STRING },
            viewingPrompts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['visualReading', 'techniqueAndLight', 'artHistoricalSignificance', 'viewingPrompts'],
        },
      },
    });

    const insight = {
      ...JSON.parse((response.text || '{}').trim()),
      generatedAt: new Date().toISOString(),
      model: 'gemini-4-hydrogen',
      disclaimer: 'AI curatorial commentary generated from verified museum record. Historical facts remain anchored to the source archive.',
    };

    insightsCache[art.id] = insight;
    writeJsonSafe(INSIGHTS_CACHE_PATH, insightsCache);

    return res.json({ cached: false, insight });
  } catch (err) {
    const formatted = formatAiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.post('/api/ai/assistant', async (req, res) => {
  const { message, history = [], contextArtworkIds = [] } = req.body || {};
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }
  if (cleanMsg.length > 1500) {
    return res.status(400).json({ error: 'Message is too long (max 1500 characters).' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI assistant is not configured on this server. Configure GEMINI_API_KEY in Secrets to enable chat.',
    });
  }

  // Retrieve relevant artworks from the 100-work catalogue for grounded RAG
  const explicitWorks = (Array.isArray(contextArtworkIds) ? contextArtworkIds : [])
    .slice(0, 3)
    .map((id) => artworksById.get(id))
    .filter(Boolean);

  const retrievedWorks = filterAndSortArtworks(artworks, { query: cleanMsg }, getPopularityMap()).slice(0, 6);

  const contextMap = new Map();
  for (const w of [...explicitWorks, ...retrievedWorks]) {
    contextMap.set(w.id, w);
  }
  const groundedWorks = Array.from(contextMap.values()).slice(0, 8);

  const catalogueContext = groundedWorks
    .map(
      (w) =>
        `[${w.id}] "${w.title}" by ${w.artist} (${w.date}) | Category: ${w.category} | Style: ${w.style} | Medium: ${w.medium} | Museum: ${w.sourceName} (${w.accessionNumber}) | Summary: ${w.description.slice(0, 220)}`,
    )
    .join('\n');

  const conversationSnippet = (Array.isArray(history) ? history : [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Visitor' : 'Curator'}: ${String(m.text || '').slice(0, 500)}`)
    .join('\n');

  try {
    const prompt = `${conversationSnippet ? `Recent conversation:\n${conversationSnippet}\n\n` : ''}Retrieved ArtMind Catalogue Records:\n${catalogueContext || 'No direct catalogue keyword match; answer general art history accurately and suggest relevant ArtMind categories.'}\n\nVisitor question: ${cleanMsg}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: `You are the ArtMind AI Curator Assistant inside a digital art museum with 100 verified public-domain paintings across 6 categories (${CORE_CATEGORIES.join(', ')}).
Rules:
1. Ground references to ArtMind artworks ONLY in the Retrieved ArtMind Catalogue Records provided in the prompt. Never fabricate accession numbers, museum holdings, or unretrieved catalogue entries.
2. Clearly distinguish verified museum metadata (dates, medium, museum, dimensions) from AI art-historical interpretation.
3. If comparing two paintings, organize your comparison clearly across composition, brushwork/medium, color palette, and period context.
4. Return structured JSON with "reply" (clear editorial prose, no raw HTML) and "referencedArtworkIds" (array of matching IDs from the Retrieved ArtMind Catalogue Records you mention or recommend, up to 4).`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            referencedArtworkIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['reply', 'referencedArtworkIds'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const validIds = (parsed.referencedArtworkIds || []).filter((id) => artworksById.has(id)).slice(0, 4);

    recordAnalyticsEvent({
      type: 'assistant',
      artworkId: explicitWorks[0]?.id || null,
      detail: cleanMsg.slice(0, 80),
    });

    return res.json({
      reply: parsed.reply || 'I could not generate a response for that question.',
      referencedArtworks: validIds.map((id) => artworksById.get(id)),
      groundedCount: groundedWorks.length,
    });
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

app.post('/api/analytics/event', (req, res) => {
  const ok = recordAnalyticsEvent(req.body);
  if (!ok) {
    return res.status(400).json({ error: 'Invalid analytics event type.' });
  }
  return res.json({ ok: true, totals: analyticsState.totals });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ArtMind AI Portal server listening on http://localhost:${PORT} (${IS_PROD ? 'production' : 'development'})`);
    const ai = getAiClient();
    if (ai && !embeddingsCache) {
      ensureCatalogueEmbeddings(ai).catch(() => {});
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
