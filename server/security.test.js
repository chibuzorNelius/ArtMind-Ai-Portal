import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCatalogueHash,
  createRateLimiter,
  hasValidImageMagicBytes,
  validateImagePayload,
} from './security.js';

test('hasValidImageMagicBytes verifies JPEG, PNG, and WebP headers', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.from('RIFF0000WEBP', 'ascii');
  const fake = Buffer.from('<html>not an image</html>', 'utf8');

  assert.equal(hasValidImageMagicBytes(jpeg, 'image/jpeg'), true);
  assert.equal(hasValidImageMagicBytes(png, 'image/png'), true);
  assert.equal(hasValidImageMagicBytes(webp, 'image/webp'), true);
  assert.equal(hasValidImageMagicBytes(fake, 'image/jpeg'), false);
  assert.equal(hasValidImageMagicBytes(png, 'image/jpeg'), false);
});

test('validateImagePayload rejects invalid MIME, non-base64, and mismatched headers', () => {
  const badMime = validateImagePayload({ mimeType: 'image/svg+xml', imageBase64: 'AAAA' });
  assert.equal(badMime.ok, false);

  const htmlBase64 = Buffer.from('<script>alert(1)</script>').toString('base64');
  const badHeader = validateImagePayload({ mimeType: 'image/jpeg', imageBase64: htmlBase64 });
  assert.equal(badHeader.ok, false);

  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]).toString('base64');
  const okRes = validateImagePayload({ mimeType: 'image/png', imageBase64: validPng });
  assert.equal(okRes.ok, true);
});

test('createRateLimiter allows within window and blocks excess requests with 429', () => {
  const limiter = createRateLimiter({ windowMs: 10000, maxRequests: 2, name: 'test' });
  let nextCount = 0;
  let lastStatus = null;
  let lastHeader = null;

  const req = { headers: {}, ip: '127.0.0.1' };
  const res = {
    setHeader: (k, v) => {
      if (k === 'Retry-After') lastHeader = v;
    },
    status: (code) => {
      lastStatus = code;
      return { json: () => {} };
    },
  };

  limiter(req, res, () => {
    nextCount += 1;
  });
  limiter(req, res, () => {
    nextCount += 1;
  });
  limiter(req, res, () => {
    nextCount += 1;
  });

  assert.equal(nextCount, 2);
  assert.equal(lastStatus, 429);
  assert.ok(Number(lastHeader) >= 1);
});

test('computeCatalogueHash reacts to changes in artwork descriptions or colorFamilies', () => {
  const a1 = [{ id: 'art-001', title: 'A', artist: 'B', category: 'C', style: 'D', colorFamilies: [], description: 'X' }];
  const a2 = [{ id: 'art-001', title: 'A', artist: 'B', category: 'C', style: 'D', colorFamilies: ['Gold & Ochre'], description: 'X' }];
  assert.notEqual(computeCatalogueHash(a1), computeCatalogueHash(a2));
});
