import { GoogleGenAI } from '@google/genai';
import {
  COLOR_FAMILIES,
  CORE_CATEGORIES,
  filterAndSortArtworks,
} from '../src/utils/catalogueEngine.js';

const DEFAULT_CHAT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_VISION_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-2';
const DEFAULT_TIMEOUT_MS = 60000;
const MIN_TIMEOUT_MS = 45000;
const MAX_TIMEOUT_MS = 120000;

const PROHIBITED_LEGACY_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

export function getTimeoutMs() {
  const parsed = Number(process.env.GEMINI_TIMEOUT_MS);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TIMEOUT_MS;
  return Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.round(parsed)));
}

function getThinkingConfig(model) {
  return model === 'gemini-3.5-flash-lite'
    ? { thinking_level: 'minimal' }
    : { thinking_level: 'low' };
}

function isRetryableModelFallbackError(err) {
  const status = Number(err?.status || err?.statusCode || err?.error?.code || 0);
  const code = String(err?.code || err?.error?.status || err?.statusText || '').toUpperCase();
  const msg = String(err?.message || '');
  return (
    status === 429 ||
    status === 408 ||
    status === 503 ||
    status === 504 ||
    code === 'RESOURCE_EXHAUSTED' ||
    code === 'DEADLINE_EXCEEDED' ||
    err?.name === 'AbortError' ||
    /rate limit|quota|resource_exhausted|timed out|timeout|deadline_exceeded/i.test(msg)
  );
}

async function runWithModelFallback(primaryModel, fn) {
  try {
    return { model: primaryModel, result: await fn(primaryModel) };
  } catch (err) {
    if (primaryModel !== DEFAULT_CHAT_MODEL && isRetryableModelFallbackError(err)) {
      return { model: DEFAULT_CHAT_MODEL, result: await fn(DEFAULT_CHAT_MODEL) };
    }
    throw err;
  }
}

const VALID_TEXT_MODEL_RE = /^gemini-(2\.5|3\.[0-9]+|4(\.[0-9]+)?)-(hydrogen|neon|argon|carbon|flash-lite|flash|pro)(-[a-z0-9-]+)*$/;
const VALID_EMBEDDING_MODEL_RE = /^gemini-embedding-(2|001)$/;

function normalizeModelName(rawValue, fallback, kind = 'text') {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return fallback;

  const withoutPrefix = trimmed.replace(/^models\//i, '');
  const compact = withoutPrefix.toLowerCase();

  if (PROHIBITED_LEGACY_MODELS.has(compact) || compact.startsWith('gpt-')) {
    return fallback;
  }

  if (kind === 'embedding') {
    if (
      compact === 'gemini-embedding' ||
      compact === 'gemini embedding' ||
      compact === 'gemini embedding 2' ||
      compact === 'gemini-embedding-2' ||
      compact === 'text-embedding-004' ||
      compact === 'text-embedding-3-small' ||
      compact === 'text-embedding-3-large'
    ) {
      return 'gemini-embedding-2';
    }
    return VALID_EMBEDDING_MODEL_RE.test(compact) ? compact : fallback;
  }

  if (
    compact === 'gemini flash' ||
    compact === 'gemini 4 flash' ||
    compact === 'gemini hydrogen' ||
    compact === 'gemini 4 hydrogen' ||
    compact === 'gemini4hydrogen'
  ) {
    return 'gemini-4-hydrogen';
  }
  if (compact === 'gemini lite' || compact === 'flash lite') {
    return 'gemini-3.5-flash-lite';
  }
  if (compact === 'gemini pro' || compact === 'gemini 4' || compact === 'gemini neon' || compact === 'gemini 4 neon') {
    return 'gemini-4-neon';
  }
  if (compact === 'gemini argon' || compact === 'gemini 4 argon') {
    return 'gemini-4-argon';
  }
  if (compact === 'gemini carbon' || compact === 'gemini 4 carbon') {
    return 'gemini-4-carbon';
  }

  return VALID_TEXT_MODEL_RE.test(compact) ? compact : fallback;
}

export function getAiModels() {
  return {
    chat: normalizeModelName(process.env.GEMINI_CHAT_MODEL, DEFAULT_CHAT_MODEL, 'text'),
    vision: normalizeModelName(process.env.GEMINI_VISION_MODEL, DEFAULT_VISION_MODEL, 'text'),
    embeddings: normalizeModelName(
      process.env.GEMINI_EMBEDDING_MODEL,
      DEFAULT_EMBEDDING_MODEL,
      'embedding',
    ),
  };
}

export function isGeminiKeyValid(rawKey = process.env.GEMINI_API_KEY) {
  const key = String(rawKey || '').trim();
  if (!key) return false;
  const lower = key.toLowerCase();
  if (
    lower === 'my_gemini_api_key' ||
    lower === 'your_gemini_api_key_here' ||
    lower === 'your_api_key_here' ||
    lower === '<gemini_api_key>' ||
    lower === 'undefined' ||
    lower === 'null'
  ) {
    return false;
  }
  return true;
}

export function getAiConfig() {
  return {
    provider: 'gemini',
    configured: isGeminiKeyValid(),
    models: getAiModels(),
    timeoutMs: getTimeoutMs(),
  };
}

let cachedClient = null;
let cachedKeyHash = null;

export function getAiClient(overrideClient = null) {
  if (overrideClient) return overrideClient;
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!isGeminiKeyValid(apiKey)) {
    cachedClient = null;
    cachedKeyHash = null;
    return null;
  }

  // Re-instantiate only if the key value changed in env
  const fingerprint = `${apiKey.length}:${apiKey.slice(-4)}`;
  if (!cachedClient || cachedKeyHash !== fingerprint) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: getTimeoutMs(),
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    cachedKeyHash = fingerprint;
  }
  return cachedClient;
}

async function withTimeout(promise, ms = getTimeoutMs()) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error('Gemini API request timed out.');
      err.name = 'AbortError';
      err.status = 408;
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export function formatAiError(err) {
  const status = Number(err?.status || err?.statusCode || err?.error?.code || 0);
  const code = String(err?.code || err?.error?.status || err?.statusText || '').toUpperCase();
  const msg = String(err?.message || '');

  if (
    status === 401 ||
    status === 403 ||
    code === 'PERMISSION_DENIED' ||
    code === 'UNAUTHENTICATED' ||
    /api_key_invalid|api key not valid|permission_denied|unauthenticated|invalid api key/i.test(msg)
  ) {
    return {
      status: 503,
      code: 'GEMINI_KEY_ERROR',
      message:
        'Gemini API key is missing, invalid, or lacks permission. Please verify the server GEMINI_API_KEY configuration.',
    };
  }

  if (
    status === 404 ||
    code === 'NOT_FOUND' ||
    /not_found|is not found for api version|model not found/i.test(msg)
  ) {
    return {
      status: 502,
      code: 'GEMINI_MODEL_NOT_FOUND',
      message:
        'Configured Gemini model was not found or is unsupported. Check GEMINI_CHAT_MODEL, GEMINI_VISION_MODEL, and GEMINI_EMBEDDING_MODEL.',
    };
  }

  if (
    status === 429 ||
    code === 'RESOURCE_EXHAUSTED' ||
    /resource_exhausted|quota|rate limit|429/i.test(msg)
  ) {
    const isQuota = /quota|billing|exceeded your current quota/i.test(msg);
    return {
      status: 429,
      code: isQuota ? 'GEMINI_QUOTA_EXCEEDED' : 'GEMINI_RATE_LIMIT',
      message: isQuota
        ? 'Gemini API quota is exceeded for this key. Please check your Gemini API plan or usage limits.'
        : 'Gemini API rate limit reached. Please wait a moment and retry.',
    };
  }

  if (
    status === 408 ||
    code === 'DEADLINE_EXCEEDED' ||
    err?.name === 'AbortError' ||
    /timed out|timeout|deadline_exceeded|aborted/i.test(msg)
  ) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'Gemini API request timed out. Please try again.',
    };
  }

  if (status === 400 || code === 'INVALID_ARGUMENT') {
    return {
      status: 400,
      code: 'GEMINI_BAD_REQUEST',
      message: 'The request could not be processed by Gemini. Please verify your input and retry.',
    };
  }

  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: 'Unable to reach Gemini API right now. Please try again shortly.',
  };
}

function extractInteractionText(interaction) {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const parts = [];
  for (const step of interaction?.steps || []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join('').trim();
}

function parseJsonStrict(rawText) {
  let cleaned = String(rawText || '').trim();
  if (!cleaned) {
    throw new Error('Empty JSON response from Gemini.');
  }
  // Strip accidental markdown fences if present
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return JSON.parse(cleaned);
}

export async function interpretSearchQuery(query, clientOverride = null) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const { chat } = getAiModels();
  const prompt = `Interpret this art museum search query into structured filter signals.
Query: "${query}"
Allowed categories (use exact labels only if relevant): ${CORE_CATEGORIES.join(', ')}.
Allowed color families (use exact labels only if relevant): ${COLOR_FAMILIES.join(', ')}.
Return concise descriptive keywords, relevant styles/movements, optional minYear/maxYear integers only if the query implies a historical period (otherwise omit them), and a brief one-sentence explanation.`;

  const { model: usedModel, result: interaction } = await runWithModelFallback(
    chat,
    (activeModel) =>
      withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction:
            'You parse art discovery queries into structured museum filter intents quickly and concisely. Never invent unrelated filters.',
          input: prompt,
          generation_config: getThinkingConfig(activeModel),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                categories: { type: 'array', items: { type: 'string' } },
                styles: { type: 'array', items: { type: 'string' } },
                colors: { type: 'array', items: { type: 'string' } },
                keywords: { type: 'array', items: { type: 'string' } },
                minYear: { type: 'integer' },
                maxYear: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['categories', 'styles', 'colors', 'keywords', 'explanation'],
            },
          },
        }),
      ),
  );

  const parsed = parseJsonStrict(extractInteractionText(interaction));
  return {
    model: usedModel,
    intent: {
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      styles: Array.isArray(parsed.styles) ? parsed.styles : [],
      colors: Array.isArray(parsed.colors) ? parsed.colors : [],
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      minYear: Number.isInteger(parsed.minYear) && parsed.minYear > 0 ? parsed.minYear : null,
      maxYear: Number.isInteger(parsed.maxYear) && parsed.maxYear > 0 ? parsed.maxYear : null,
      explanation: String(parsed.explanation || 'Structured search intent extracted by Gemini.'),
    },
  };
}

export async function analyzeArtworkImage({ imageBase64, mimeType }, clientOverride = null) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const { vision } = getAiModels();
  const prompt = `Analyze this uploaded artwork image honestly as an art-historical visual classifier.
Identify:
1. likelyStyle: the closest art movement or stylistic tradition (with an honest caveat if uncertain).
2. styleConfidence: an approximate model-estimated likelihood label (e.g. "Moderate-High Visual Match") and score strictly between 0 and 0.95 (never claim 100% certainty; note in caveat that this is an AI visual estimate, not provenance authentication).
3. likelyCategory: choose the single closest match among (${CORE_CATEGORIES.join(', ')}).
4. subjectMatter: concise description of depicted subject or abstract composition.
5. dominantColors: 4 to 5 hex colors (e.g. "#1E3A8A") and descriptive pigment names visible in the work.
6. visualCharacteristics: 3 to 5 concise observations on brushwork, lighting, composition, and surface feel.
7. conciseExplanation: 2-3 clear sentences explaining why the visual evidence suggests this style and category.
8. searchKeywords: 5 to 8 keywords for matching similar catalogue paintings.`;

  const { model: usedModel, result: interaction } = await runWithModelFallback(
    vision,
    (activeModel) =>
      withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction:
            'You are an honest, scholarly museum visual analysis assistant. Provide concise structured JSON visual estimates without claiming physical provenance or forgery authentication.',
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: imageBase64,
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
          generation_config: getThinkingConfig(activeModel),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                likelyStyle: { type: 'string' },
                styleConfidence: {
                  type: 'object',
                  properties: {
                    score: { type: 'number' },
                    label: { type: 'string' },
                    caveat: { type: 'string' },
                  },
                  required: ['score', 'label', 'caveat'],
                },
                likelyCategory: { type: 'string' },
                subjectMatter: { type: 'string' },
                dominantColors: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      hex: { type: 'string' },
                      name: { type: 'string' },
                    },
                    required: ['hex', 'name'],
                  },
                },
                visualCharacteristics: {
                  type: 'array',
                  items: { type: 'string' },
                },
                conciseExplanation: { type: 'string' },
                searchKeywords: {
                  type: 'array',
                  items: { type: 'string' },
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
        }),
      ),
  );

  const analysis = parseJsonStrict(extractInteractionText(interaction));
  if (Array.isArray(analysis.dominantColors)) {
    analysis.dominantColors = analysis.dominantColors.map((c) => {
      const hexClean = String(c.hex || '78716C').replace('#', '').toUpperCase();
      return {
        name: String(c.name || 'Pigment'),
        hex: /^[0-9A-F]{6}$/.test(hexClean) ? `#${hexClean}` : '#78716C',
      };
    });
  }
  if (analysis.styleConfidence) {
    const rawScore = Number(analysis.styleConfidence.score);
    analysis.styleConfidence.score = Number.isFinite(rawScore)
      ? Math.max(0.05, Math.min(0.95, rawScore))
      : 0.6;
  }

  return { model: usedModel, analysis };
}

export async function generateArtworkInsight(art, clientOverride = null) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const { chat } = getAiModels();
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

  const { model: usedModel, result: interaction } = await runWithModelFallback(
    chat,
    (activeModel) =>
      withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction:
            'You are an art historian writing crisp, factual museum commentary. Keep visualReading, techniqueAndLight, and artHistoricalSignificance concise (2 sentences each) and provide 3 brief viewingPrompts. Never invent provenance or archival dates.',
          input: prompt,
          generation_config: getThinkingConfig(activeModel),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                visualReading: { type: 'string' },
                techniqueAndLight: { type: 'string' },
                artHistoricalSignificance: { type: 'string' },
                viewingPrompts: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['visualReading', 'techniqueAndLight', 'artHistoricalSignificance', 'viewingPrompts'],
            },
          },
        }),
      ),
  );

  const parsed = parseJsonStrict(extractInteractionText(interaction));
  return {
    ...parsed,
    provider: 'gemini',
    model: usedModel,
    generatedAt: new Date().toISOString(),
    disclaimer:
      'AI curatorial commentary generated from verified museum record. Historical facts remain anchored to the source archive.',
  };
}

function buildAssistantPromptPayload({ message, history = [], groundedWorks = [] }) {
  const catalogueContext = groundedWorks
    .slice(0, 6)
    .map(
      (w) =>
        `[${w.id}] "${w.title}" by ${w.artist} (${w.date}) | ${w.category} | ${w.style} | ${w.medium} | ${w.sourceName} (${w.accessionNumber}) | ${String(w.description || '').slice(0, 180)}`,
    )
    .join('\n');

  const safeHistory = (Array.isArray(history) ? history : [])
    .slice(-6)
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => `${m.role === 'user' ? 'Visitor' : 'ArtMind AI'}: ${String(m.text).slice(0, 420)}`);

  const historySection = safeHistory.length
    ? `Recent Conversation:\n${safeHistory.join('\n')}\n\n`
    : '';

  const userPrompt = `${historySection}Retrieved ArtMind Catalogue Records:\n${
    catalogueContext ||
    'No direct catalogue keyword match; answer general art history accurately and suggest relevant ArtMind categories.'
  }\n\nVisitor question: ${message}`;

  return { userPrompt };
}

function matchReferencedArtworkIds(replyText, groundedWorks = []) {
  const normalizedReply = String(replyText || '').toLowerCase();
  const matched = [];
  for (const work of groundedWorks) {
    if (!work?.id) continue;
    const titleLower = String(work.title || '').toLowerCase();
    const artistParts = String(work.artist || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((p) => p.length > 3);
    const lastArtistToken = artistParts[artistParts.length - 1] || '';

    const mentionsId = normalizedReply.includes(work.id.toLowerCase());
    const mentionsTitle = titleLower.length >= 4 && normalizedReply.includes(titleLower);
    const mentionsArtist = lastArtistToken && normalizedReply.includes(lastArtistToken);

    if (mentionsId || mentionsTitle || mentionsArtist) {
      matched.push(work.id);
    }
    if (matched.length >= 4) break;
  }
  return matched;
}

export async function generateAssistantReply(
  { message, history = [], groundedWorks = [], totalArtworks = null },
  clientOverride = null,
) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const { chat } = getAiModels();
  const { userPrompt } = buildAssistantPromptPayload({ message, history, groundedWorks });
  const catalogueLabel = totalArtworks ? `${totalArtworks} verified public-domain paintings` : 'verified public-domain paintings';

  const { model: usedModel, result: interaction } = await runWithModelFallback(
    chat,
    (activeModel) =>
      withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction: `You are the ArtMind AI Curator Assistant inside a digital art museum with ${catalogueLabel} across ${CORE_CATEGORIES.length} categories (${CORE_CATEGORIES.join(', ')}).
Rules:
1. Ground references to ArtMind artworks ONLY in the Retrieved ArtMind Catalogue Records provided in the prompt. Never fabricate accession numbers, museum holdings, or unretrieved catalogue entries.
2. Clearly distinguish verified museum metadata (dates, medium, museum, dimensions) from AI art-historical interpretation.
3. Keep responses crisp, helpful, and well-structured (around 120–220 words unless comparing multiple paintings).
4. Return structured JSON with "reply" (clear editorial prose, no raw HTML) and "referencedArtworkIds" (array of matching IDs from the Retrieved ArtMind Catalogue Records you mention or recommend, up to 4).`,
          input: userPrompt,
          generation_config: getThinkingConfig(activeModel),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string' },
                referencedArtworkIds: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['reply', 'referencedArtworkIds'],
            },
          },
        }),
      ),
  );

  const parsed = parseJsonStrict(extractInteractionText(interaction));
  return {
    model: usedModel,
    reply: String(parsed.reply || 'I could not generate a response for that question.'),
    referencedArtworkIds: Array.isArray(parsed.referencedArtworkIds)
      ? parsed.referencedArtworkIds
      : [],
  };
}

export async function streamAssistantReply(
  { message, history = [], groundedWorks = [], totalArtworks = null, onDelta, signal },
  clientOverride = null,
) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const { chat } = getAiModels();
  const { userPrompt } = buildAssistantPromptPayload({ message, history, groundedWorks });
  const catalogueLabel = totalArtworks ? `${totalArtworks} verified public-domain paintings` : 'verified public-domain paintings';

  const systemInstruction = `You are the ArtMind AI Curator Assistant inside a digital art museum with ${catalogueLabel} across ${CORE_CATEGORIES.length} categories (${CORE_CATEGORIES.join(', ')}).
Rules:
1. Ground references to ArtMind artworks ONLY in the Retrieved ArtMind Catalogue Records provided in the prompt. Never fabricate accession numbers, museum holdings, or unretrieved catalogue entries.
2. Clearly distinguish verified museum metadata (dates, medium, museum, dimensions) from AI art-historical interpretation.
3. Write clear, helpful editorial prose (no raw HTML, no JSON wrappers). Keep responses focused (~120–220 words) unless comparing two artworks across composition, brushwork/medium, palette, and period context.`;

  let hasStreamed = false;
  const runStream = async (activeModel) => {
    const stream = await withTimeout(
      ai.interactions.create({
        model: activeModel,
        system_instruction: systemInstruction,
        input: userPrompt,
        generation_config: getThinkingConfig(activeModel),
        stream: true,
        store: false,
      }),
    );

    let fullText = '';
    for await (const event of stream) {
      if (signal?.aborted) break;
      if (event?.event_type === 'step.delta' && event?.delta?.type === 'text' && event.delta.text) {
        hasStreamed = true;
        fullText += event.delta.text;
        onDelta?.(event.delta.text);
      }
    }
    return fullText.trim();
  };

  let usedModel = chat;
  let reply;
  try {
    reply = await runStream(chat);
  } catch (err) {
    // Only fall back before any chunks have been streamed to the client
    if (!hasStreamed && chat !== DEFAULT_CHAT_MODEL && isRetryableModelFallbackError(err)) {
      usedModel = DEFAULT_CHAT_MODEL;
      reply = await runStream(DEFAULT_CHAT_MODEL);
    } else {
      throw err;
    }
  }

  return {
    model: usedModel,
    reply: reply || 'I could not generate a response for that question.',
    referencedArtworkIds: matchReferencedArtworkIds(reply, groundedWorks),
  };
}

export async function generateAiRecommendations(
  { artworks, artworksById, favoriteIds = [], viewedIds = [], searchQueries = [], limit = 6 },
  clientOverride = null,
) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }

  const favSet = new Set(favoriteIds);
  const viewedSet = new Set(viewedIds);

  const favWorks = favoriteIds
    .slice(0, 6)
    .map((id) => artworksById.get(id))
    .filter(Boolean);
  const viewedWorks = viewedIds
    .slice(0, 8)
    .map((id) => artworksById.get(id))
    .filter(Boolean);

  // Build a focused candidate shortlist so prompts remain concise and fast
  const candidatePool = artworks.filter((a) => !favSet.has(a.id));
  const querySignal = [
    ...favWorks.map((a) => `${a.category} ${a.style} ${a.artist}`),
    ...viewedWorks.map((a) => `${a.category} ${a.style}`),
    ...searchQueries.slice(0, 4),
  ]
    .join(' ')
    .trim();

  const keywordMatched = querySignal
    ? filterAndSortArtworks(candidatePool, { query: querySignal }).slice(0, 12)
    : [];
  const diverseExtras = candidatePool.filter((a) => !viewedSet.has(a.id)).slice(0, 8);

  const shortlistMap = new Map();
  for (const item of [...keywordMatched, ...diverseExtras, ...candidatePool.slice(0, 8)]) {
    shortlistMap.set(item.id, item);
    if (shortlistMap.size >= 16) break;
  }
  const shortlist = Array.from(shortlistMap.values());

  const profileSummary = [
    favWorks.length
      ? `Favorited works: ${favWorks.map((w) => `"${w.title}" by ${w.artist} (${w.category}, ${w.style})`).join('; ')}`
      : 'Favorited works: none yet',
    viewedWorks.length
      ? `Recently viewed: ${viewedWorks.map((w) => `"${w.title}" (${w.category}, ${w.style})`).join('; ')}`
      : 'Recently viewed: none yet',
    searchQueries.length
      ? `Recent searches: ${searchQueries.slice(0, 5).map((q) => `"${q}"`).join(', ')}`
      : 'Recent searches: none yet',
  ].join('\n');

  const candidateText = shortlist
    .map(
      (a) =>
        `[${a.id}] "${a.title}" by ${a.artist} (${a.date}) | ${a.category} | ${a.style} | Colors: ${(a.colorFamilies || []).join(', ') || 'varied'}`,
    )
    .join('\n');

  const { chat } = getAiModels();
  const { model: usedModel, result: interaction } = await runWithModelFallback(
    chat,
    (activeModel) =>
      withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction:
            'You curate personalized painting recommendations strictly from the provided candidate list. Only select IDs from the candidate list, avoid duplicates, and write a crisp one-sentence reason (under 25 words) linking each choice to the collector profile.',
          input: `Collector Taste Signals:\n${profileSummary}\n\nCandidate Artworks (pick up to ${limit}):\n${candidateText}`,
          generation_config: getThinkingConfig(activeModel),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                recommendations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      artworkId: { type: 'string' },
                      reason: { type: 'string' },
                    },
                    required: ['artworkId', 'reason'],
                  },
                },
              },
              required: ['recommendations'],
            },
          },
        }),
      ),
  );

  const parsed = parseJsonStrict(extractInteractionText(interaction));
  const seen = new Set();
  const valid = [];
  for (const rec of parsed.recommendations || []) {
    const id = String(rec?.artworkId || '').trim();
    if (!id || favSet.has(id) || seen.has(id)) continue;
    const art = artworksById.get(id);
    if (!art) continue;
    seen.add(id);
    valid.push({
      artwork: art,
      reason: String(rec.reason || `Recommended pairing in ${art.category}`).slice(0, 220),
    });
    if (valid.length >= limit) break;
  }

  return { model: usedModel, recommendations: valid };
}

export function buildArtworkEmbeddingText(artwork) {
  return `${artwork.title} by ${artwork.artist} (${artwork.date}). Category: ${artwork.category}. Style: ${artwork.style}. Medium: ${artwork.medium}. Colors: ${(artwork.colorFamilies || []).join(', ')}. Tags: ${(artwork.tags || []).join(', ')}. ${artwork.description || ''}`.slice(
    0,
    2000,
  );
}

export async function createTextEmbedding(text, clientOverride = null) {
  const ai = getAiClient(clientOverride);
  if (!ai) {
    throw Object.assign(new Error('Gemini API key not configured.'), { status: 401 });
  }
  const { embeddings } = getAiModels();
  const cleanInput = String(text || '').trim().slice(0, 4000);
  if (!cleanInput) return null;

  const res = await withTimeout(
    ai.models.embedContent({
      model: embeddings,
      contents: cleanInput,
    }),
  );
  return res?.embeddings?.[0]?.values || res?.embedding?.values || null;
}

export async function createCatalogueEmbeddings(artworks, catalogueHash, clientOverride = null) {
  const ai = getAiClient(clientOverride);
  if (!ai) return null;

  const { embeddings } = getAiModels();
  const vectors = new Array(artworks.length);
  const batchSize = 25;

  for (let i = 0; i < artworks.length; i += batchSize) {
    const batch = artworks.slice(i, i + batchSize);
    const inputs = batch.map(buildArtworkEmbeddingText);
    const res = await withTimeout(
      ai.models.embedContent({
        model: embeddings,
        contents: inputs,
      }),
    );

    const list = res?.embeddings || [];
    for (let j = 0; j < batch.length; j += 1) {
      const vec = list[j]?.values;
      if (Array.isArray(vec) && vec.length > 0) {
        vectors[i + j] = vec;
      }
    }
  }

  if (!vectors.every((v) => Array.isArray(v) && v.length > 0)) {
    return null;
  }

  return {
    provider: 'gemini',
    model: embeddings,
    dimensions: vectors[0].length,
    catalogueHash,
    createdAt: new Date().toISOString(),
    vectors,
  };
}
