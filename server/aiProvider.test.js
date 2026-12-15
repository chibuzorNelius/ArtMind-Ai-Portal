import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeArtworkImage,
  createCatalogueEmbeddings,
  formatAiError,
  generateAiRecommendations,
  generateAssistantReply,
  getAiConfig,
  getAiModels,
  getTimeoutMs,
  interpretSearchQuery,
  isGeminiKeyValid,
  streamAssistantReply,
} from './aiProvider.js';

test('isGeminiKeyValid rejects empty and placeholder keys', () => {
  assert.equal(isGeminiKeyValid(''), false);
  assert.equal(isGeminiKeyValid('MY_GEMINI_API_KEY'), false);
  assert.equal(isGeminiKeyValid('your_gemini_api_key_here'), false);
  assert.equal(isGeminiKeyValid('your_api_key_here'), false);
  assert.equal(isGeminiKeyValid('AIzaSyExampleKey123456'), true);
});

test('getAiModels normalizes aliases and guards against deprecated or invalid model overrides', () => {
  const prevChat = process.env.GEMINI_CHAT_MODEL;
  const prevVision = process.env.GEMINI_VISION_MODEL;
  const prevEmb = process.env.GEMINI_EMBEDDING_MODEL;
  const prevTimeout = process.env.GEMINI_TIMEOUT_MS;
  process.env.GEMINI_CHAT_MODEL = 'AQ.Ab8RN6KfzD9lJPijCpdFYTpMpk-fake-token';
  process.env.GEMINI_VISION_MODEL = 'GEMINI-3.O';
  process.env.GEMINI_EMBEDDING_MODEL = 'GEMINI-3.O';
  process.env.GEMINI_TIMEOUT_MS = '30000';
  try {
    const models = getAiModels();
    assert.equal(models.chat, 'gemini-3.5-flash-lite');
    assert.equal(models.vision, 'gemini-3.5-flash-lite');
    assert.equal(models.embeddings, 'gemini-embedding-2');
    assert.equal(getTimeoutMs(), 45000);
    assert.equal(getAiConfig().provider, 'gemini');
  } finally {
    if (prevChat === undefined) delete process.env.GEMINI_CHAT_MODEL;
    else process.env.GEMINI_CHAT_MODEL = prevChat;
    if (prevVision === undefined) delete process.env.GEMINI_VISION_MODEL;
    else process.env.GEMINI_VISION_MODEL = prevVision;
    if (prevEmb === undefined) delete process.env.GEMINI_EMBEDDING_MODEL;
    else process.env.GEMINI_EMBEDDING_MODEL = prevEmb;
    if (prevTimeout === undefined) delete process.env.GEMINI_TIMEOUT_MS;
    else process.env.GEMINI_TIMEOUT_MS = prevTimeout;
  }
});

test('formatAiError maps auth, quota, rate limit, model, timeout, and upstream errors without leaking keys', () => {
  const authErr = formatAiError({ status: 403, message: 'PERMISSION_DENIED AIzaSecretKey' });
  assert.equal(authErr.status, 503);
  assert.equal(authErr.code, 'GEMINI_KEY_ERROR');
  assert.ok(!authErr.message.includes('AIzaSecretKey'));

  const quotaErr = formatAiError({ status: 429, message: 'RESOURCE_EXHAUSTED: Quota exceeded' });
  assert.equal(quotaErr.status, 429);
  assert.equal(quotaErr.code, 'GEMINI_QUOTA_EXCEEDED');

  const rateErr = formatAiError({ status: 429, message: 'Rate limit exceeded' });
  assert.equal(rateErr.status, 429);
  assert.equal(rateErr.code, 'GEMINI_RATE_LIMIT');

  const modelErr = formatAiError({ status: 404, code: 'NOT_FOUND' });
  assert.equal(modelErr.status, 502);
  assert.equal(modelErr.code, 'GEMINI_MODEL_NOT_FOUND');

  const timeoutErr = formatAiError({ name: 'AbortError', message: 'Request timed out' });
  assert.equal(timeoutErr.status, 504);
  assert.equal(timeoutErr.code, 'GEMINI_TIMEOUT');
});

test('interpretSearchQuery parses strict structured output from mock Gemini Interactions client', async () => {
  let capturedPayload = null;
  const mockClient = {
    interactions: {
      create: async (payload) => {
        capturedPayload = payload;
        return {
          output_text: JSON.stringify({
            categories: ['Landscape'],
            styles: ['Romanticism'],
            colors: ['Gold & Ochre'],
            keywords: ['mountain', 'sunset'],
            minYear: 1800,
            maxYear: 1900,
            explanation: 'Romantic mountain landscapes with warm golden tones.',
          }),
        };
      },
    },
  };

  const result = await interpretSearchQuery('Golden mountain landscapes from 1800s', mockClient);
  assert.equal(result.model, 'gemini-3.5-flash-lite');
  assert.equal(result.intent.categories[0], 'Landscape');
  assert.equal(result.intent.minYear, 1800);
  assert.equal(capturedPayload.store, false);
  assert.equal(capturedPayload.generation_config.thinking_level, 'minimal');
  assert.equal(capturedPayload.response_format.type, 'text');
  assert.equal(capturedPayload.response_format.mime_type, 'application/json');
});

test('interpretSearchQuery automatically falls back to gemini-3.5-flash-lite when override hits 429 rate limit', async () => {
  const prevChat = process.env.GEMINI_CHAT_MODEL;
  process.env.GEMINI_CHAT_MODEL = 'gemini-4-hydrogen';
  const attempted = [];
  const mockClient = {
    interactions: {
      create: async (payload) => {
        attempted.push({ model: payload.model, thinking: payload.generation_config?.thinking_level });
        if (payload.model === 'gemini-4-hydrogen') {
          throw Object.assign(new Error('Rate limit exceeded'), { status: 429 });
        }
        return {
          output_text: JSON.stringify({
            categories: ['Abstract art'],
            styles: ['Modernism'],
            colors: [],
            keywords: ['geometric'],
            explanation: 'Geometric abstract works.',
          }),
        };
      },
    },
  };
  try {
    const result = await interpretSearchQuery('geometric abstraction', mockClient);
    assert.equal(attempted.length, 2);
    assert.deepEqual(attempted[0], { model: 'gemini-4-hydrogen', thinking: 'low' });
    assert.deepEqual(attempted[1], { model: 'gemini-3.5-flash-lite', thinking: 'minimal' });
    assert.equal(result.model, 'gemini-3.5-flash-lite');
  } finally {
    if (prevChat === undefined) delete process.env.GEMINI_CHAT_MODEL;
    else process.env.GEMINI_CHAT_MODEL = prevChat;
  }
});

test('analyzeArtworkImage sends multimodal image + text blocks and bounds pigments & score', async () => {
  let sentInput = null;
  const mockClient = {
    interactions: {
      create: async (payload) => {
        sentInput = payload.input;
        return {
          output_text: JSON.stringify({
            likelyStyle: 'Impressionism',
            styleConfidence: { score: 1.2, label: 'High', caveat: 'Visual estimate only.' },
            likelyCategory: 'Flower and floral art',
            subjectMatter: 'Garden irises',
            dominantColors: [{ hex: '1e3a8a', name: 'Cobalt' }],
            visualCharacteristics: ['Loose brushwork'],
            conciseExplanation: 'Broken color suggests Impressionism.',
            searchKeywords: ['iris', 'garden'],
          }),
        };
      },
    },
  };

  const res = await analyzeArtworkImage({ imageBase64: 'AAAA', mimeType: 'image/jpeg' }, mockClient);
  assert.equal(sentInput[0].type, 'image');
  assert.equal(sentInput[0].mime_type, 'image/jpeg');
  assert.equal(res.analysis.dominantColors[0].hex, '#1E3A8A');
  assert.equal(res.analysis.styleConfidence.score, 0.95);
});

test('generateAssistantReply preserves recent conversation turns and catalogue grounding', async () => {
  let sentInput = '';
  const mockClient = {
    interactions: {
      create: async (payload) => {
        sentInput = payload.input;
        return {
          output_text: JSON.stringify({
            reply: 'Mondrian uses primary rectangles.',
            referencedArtworkIds: ['art-001'],
          }),
        };
      },
    },
  };

  const history = Array.from({ length: 10 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    text: `Turn ${idx}`,
  }));

  const out = await generateAssistantReply(
    {
      message: 'Tell me about Mondrian',
      history,
      groundedWorks: [
        {
          id: 'art-001',
          title: 'Composition',
          artist: 'Piet Mondrian',
          date: '1927',
          category: 'Abstract art',
          style: 'De Stijl',
          medium: 'oil on canvas',
          sourceName: 'CMA',
          accessionNumber: '1967.215',
          description: 'Primary colors and grid.',
        },
      ],
    },
    mockClient,
  );

  assert.equal(out.referencedArtworkIds[0], 'art-001');
  assert.ok(!sentInput.includes('Turn 0'));
  assert.ok(sentInput.includes('Turn 9'));
  assert.ok(sentInput.includes('[art-001]'));
});

test('generateAiRecommendations excludes favorites and unknown IDs', async () => {
  const sample = [
    { id: 'art-001', title: 'One', artist: 'A', date: '1900', category: 'Abstract art', style: 'Modernism' },
    { id: 'art-002', title: 'Two', artist: 'B', date: '1910', category: 'Landscape', style: 'Impressionism' },
  ];
  const byId = new Map(sample.map((a) => [a.id, a]));
  const mockClient = {
    interactions: {
      create: async () => ({
        output_text: JSON.stringify({
          recommendations: [
            { artworkId: 'art-001', reason: 'Should be filtered because already favorited' },
            { artworkId: 'art-999', reason: 'Hallucinated ID' },
            { artworkId: 'art-002', reason: 'Matches your landscape interest' },
          ],
        }),
      }),
    },
  };

  const res = await generateAiRecommendations(
    { artworks: sample, artworksById: byId, favoriteIds: ['art-001'], viewedIds: [], searchQueries: ['landscape'] },
    mockClient,
  );

  assert.equal(res.recommendations.length, 1);
  assert.equal(res.recommendations[0].artwork.id, 'art-002');
});

test('createCatalogueEmbeddings tags Gemini provider, gemini-embedding-2, and vector dimensions', async () => {
  const sample = [
    { id: 'art-001', title: 'One', artist: 'A', date: '1900', category: 'Abstract art', style: 'Modernism', medium: 'Oil', description: 'Desc' },
    { id: 'art-002', title: 'Two', artist: 'B', date: '1910', category: 'Landscape', style: 'Realism', medium: 'Oil', description: 'Desc 2' },
  ];
  const mockClient = {
    models: {
      embedContent: async ({ contents }) => ({
        embeddings: contents.map((_, idx) => ({ values: [0.1 * (idx + 1), 0.2] })),
      }),
    },
  };

  const cache = await createCatalogueEmbeddings(sample, 'hash123', mockClient);
  assert.equal(cache.provider, 'gemini');
  assert.equal(cache.model, 'gemini-embedding-2');
  assert.equal(cache.catalogueHash, 'hash123');
  assert.equal(cache.dimensions, 2);
  assert.equal(cache.vectors.length, 2);
});

test('streamAssistantReply streams deltas and extracts referenced artwork IDs', async () => {
  const chunks = [];
  const mockClient = {
    interactions: {
      create: async (payload) => {
        assert.equal(payload.stream, true);
        assert.equal(payload.store, false);
        return (async function* () {
          yield { event_type: 'step.delta', delta: { type: 'text', text: 'In Composition with ' } };
          yield { event_type: 'step.delta', delta: { type: 'text', text: 'Red, Yellow, and Blue, Mondrian balances primary planes.' } };
        })();
      },
    },
  };

  const out = await streamAssistantReply(
    {
      message: 'Tell me about Mondrian',
      groundedWorks: [
        {
          id: 'art-001',
          title: 'Composition with Red, Yellow, and Blue',
          artist: 'Piet Mondrian',
          date: '1927',
          category: 'Abstract art',
          style: 'De Stijl',
          medium: 'oil on canvas',
          sourceName: 'CMA',
          accessionNumber: '1967.215',
          description: 'Primary colors and grid.',
        },
      ],
      onDelta: (t) => chunks.push(t),
    },
    mockClient,
  );

  assert.equal(chunks.length, 2);
  assert.ok(out.reply.includes('Mondrian balances primary planes'));
  assert.deepEqual(out.referencedArtworkIds, ['art-001']);
});
