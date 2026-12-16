import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  extractBearerToken,
  getFirebaseProjectId,
  optionalFirebaseAuth,
  requireFirebaseAuth,
  resetAuthVerifierForTesting,
  setAuthVerifierForTesting,
  verifyFirebaseIdToken,
} from './auth.js';

function toBase64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(JSON.stringify(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function signTestJwt(header, payload, privateKey) {
  const encodedHeader = toBase64Url(header);
  const encodedPayload = toBase64Url(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${signingInput}.${toBase64Url(signature)}`;
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const TEST_KID = 'test-key-1';
const TEST_PROJECT = 'helical-diorama-jlhpf';

function makeValidPayload(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    aud: TEST_PROJECT,
    iss: `https://securetoken.google.com/${TEST_PROJECT}`,
    sub: 'user-uid-123',
    email: 'collector@example.com',
    email_verified: true,
    name: 'Test Collector',
    iat: now - 30,
    auth_time: now - 30,
    exp: now + 3600,
    ...overrides,
  };
}

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('getFirebaseProjectId reads projectId from firebase-applet-config.json', () => {
  assert.equal(getFirebaseProjectId(), TEST_PROJECT);
});

test('extractBearerToken parses Bearer Authorization header cleanly', () => {
  assert.equal(extractBearerToken({ headers: { authorization: 'Bearer abc.def.ghi' } }), 'abc.def.ghi');
  assert.equal(extractBearerToken({ headers: { authorization: 'bearer token123' } }), 'token123');
  assert.equal(extractBearerToken({ headers: {} }), '');
  assert.equal(extractBearerToken({ headers: { authorization: 'Basic xyz' } }), '');
});

test('verifyFirebaseIdToken accepts valid RS256 token with matching claims', async () => {
  const token = signTestJwt({ alg: 'RS256', kid: TEST_KID, typ: 'JWT' }, makeValidPayload(), privateKey);
  const decoded = await verifyFirebaseIdToken(token, {
    projectId: TEST_PROJECT,
    getPublicKeys: async () => ({ [TEST_KID]: publicKey }),
  });

  assert.deepEqual(decoded, {
    uid: 'user-uid-123',
    email: 'collector@example.com',
    name: 'Test Collector',
    emailVerified: true,
  });
});

test('verifyFirebaseIdToken rejects expired, wrong-audience, and tampered tokens', async () => {
  const now = Math.floor(Date.now() / 1000);
  const keys = async () => ({ [TEST_KID]: publicKey });

  const expiredToken = signTestJwt(
    { alg: 'RS256', kid: TEST_KID },
    makeValidPayload({ exp: now - 10 }),
    privateKey,
  );
  await assert.rejects(
    () => verifyFirebaseIdToken(expiredToken, { projectId: TEST_PROJECT, getPublicKeys: keys, nowSeconds: now }),
    { code: 'TOKEN_EXPIRED' },
  );

  const wrongAudToken = signTestJwt(
    { alg: 'RS256', kid: TEST_KID },
    makeValidPayload({ aud: 'other-project' }),
    privateKey,
  );
  await assert.rejects(
    () => verifyFirebaseIdToken(wrongAudToken, { projectId: TEST_PROJECT, getPublicKeys: keys, nowSeconds: now }),
    { code: 'INVALID_AUTH_TOKEN' },
  );

  const validToken = signTestJwt({ alg: 'RS256', kid: TEST_KID }, makeValidPayload(), privateKey);
  const tampered = `${validToken.slice(0, -4)}AAAA`;
  await assert.rejects(
    () => verifyFirebaseIdToken(tampered, { projectId: TEST_PROJECT, getPublicKeys: keys, nowSeconds: now }),
    { code: 'INVALID_AUTH_TOKEN' },
  );
});

test('requireFirebaseAuth rejects missing tokens, unverified emails, and allows verified users', async () => {
  const missingReq = { headers: {} };
  const missingRes = createMockRes();
  let nextCalled = false;
  await requireFirebaseAuth(missingReq, missingRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(missingRes.statusCode, 401);
  assert.equal(missingRes.body?.code, 'AUTH_REQUIRED');

  setAuthVerifierForTesting(async () => ({
    uid: 'u1',
    email: 'unverified@example.com',
    name: 'Unverified',
    emailVerified: false,
  }));

  try {
    const unverifiedReq = { headers: { authorization: 'Bearer mock-token' } };
    const unverifiedRes = createMockRes();
    await requireFirebaseAuth(unverifiedReq, unverifiedRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(unverifiedRes.statusCode, 403);
    assert.equal(unverifiedRes.body?.code, 'EMAIL_UNVERIFIED');

    setAuthVerifierForTesting(async () => ({
      uid: 'u2',
      email: 'verified@example.com',
      name: 'Verified Collector',
      emailVerified: true,
    }));

    const okReq = { headers: { authorization: 'Bearer mock-token' } };
    const okRes = createMockRes();
    await requireFirebaseAuth(okReq, okRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(okReq.user?.uid, 'u2');

    // optionalFirebaseAuth populates req.user when valid, null when missing
    const optAnonReq = { headers: {} };
    await optionalFirebaseAuth(optAnonReq, createMockRes(), () => {});
    assert.equal(optAnonReq.user, null);

    const optAuthedReq = { headers: { authorization: 'Bearer mock-token' } };
    await optionalFirebaseAuth(optAuthedReq, createMockRes(), () => {});
    assert.equal(optAuthedReq.user?.uid, 'u2');
  } finally {
    resetAuthVerifierForTesting();
  }
});
