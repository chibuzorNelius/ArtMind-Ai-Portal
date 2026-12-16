import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { app } from './app.js';
import { resetAuthVerifierForTesting, setAuthVerifierForTesting } from './auth.js';

async function withServer(fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('public catalogue and health endpoints work without auth and omit private analytics/insights', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.ok(health.artworkCount >= 100);

    const listRes = await fetch(`${baseUrl}/api/artworks`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.artworks.length, health.artworkCount);
    assert.deepEqual(listData.popularity, {});

    const detailRes = await fetch(`${baseUrl}/api/artworks/art-001`);
    assert.equal(detailRes.status, 200);
    const detailData = await detailRes.json();
    assert.equal(detailData.artwork.id, 'art-001');
    assert.equal(detailData.cachedInsight, null);
  });
});

test('protected AI, search-interpret, and analytics endpoints reject unauthenticated requests with 401', async () => {
  await withServer(async (baseUrl) => {
    const protectedEndpoints = [
      ['GET', '/api/analytics'],
      ['POST', '/api/analytics/event', { type: 'view', artworkId: 'art-001' }],
      ['POST', '/api/search/interpret', { query: 'blue landscape' }],
      ['POST', '/api/ai/analyze-image', { imageBase64: '', mimeType: 'image/jpeg' }],
      ['POST', '/api/ai/artwork-insight', { artworkId: 'art-001' }],
      ['POST', '/api/ai/assistant', { message: 'Tell me about Mondrian' }],
      ['POST', '/api/ai/assistant/stream', { message: 'Tell me about Mondrian' }],
      ['POST', '/api/ai/recommendations', { favoriteIds: ['art-001'] }],
    ];

    for (const [method, endpoint, body] of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(res.status, 401, `${method} ${endpoint} should return 401 when unauthenticated`);
      const json = await res.json();
      assert.equal(json.code, 'AUTH_REQUIRED');
    }
  });
});

test('authenticated requests with verified Firebase token succeed on protected analytics endpoint', async () => {
  setAuthVerifierForTesting(async (token) => {
    if (token !== 'valid-test-token') {
      throw Object.assign(new Error('Invalid token'), { code: 'INVALID_AUTH_TOKEN' });
    }
    return {
      uid: 'test-uid-1',
      email: 'collector@example.com',
      name: 'Collector',
      emailVerified: true,
    };
  });

  try {
    await withServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/analytics`, {
        headers: { Authorization: 'Bearer valid-test-token' },
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.ok(json.totals);
      assert.ok(Array.isArray(json.categoryBreakdown));
    });
  } finally {
    resetAuthVerifierForTesting();
  }
});
