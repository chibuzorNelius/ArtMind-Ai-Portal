import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIREBASE_CONFIG_PATH = path.join(ROOT_DIR, 'firebase-applet-config.json');
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedProjectId = null;
let cachedCerts = null;
let cachedCertsExpiresAt = 0;
let lastCertsFetchAt = 0;
let customVerifierForTesting = null;

export function getFirebaseProjectId() {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  if (cachedProjectId) return cachedProjectId;

  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.projectId) {
      cachedProjectId = String(parsed.projectId).trim();
      return cachedProjectId;
    }
  } catch {
    // ignore missing config file
  }
  return '';
}

function decodeBase64UrlJson(segment) {
  if (!segment || typeof segment !== 'string') {
    throw new Error('Malformed JWT segment.');
  }
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw);
}

function decodeBase64UrlBuffer(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

function parseCacheMaxAge(cacheControlHeader) {
  const match = String(cacheControlHeader || '').match(/max-age=(\d+)/i);
  const seconds = match ? Number(match[1]) : 3600;
  return Math.max(60, Number.isFinite(seconds) ? seconds : 3600);
}

export async function fetchFirebasePublicKeys({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal }).finally(() =>
      clearTimeout(timer),
    );
    if (!res.ok) {
      throw new Error(`Certificate endpoint returned HTTP ${res.status}`);
    }
    const certs = await res.json();
    if (!certs || typeof certs !== 'object') {
      throw new Error('Invalid Firebase certificate payload.');
    }
    const ttlMs = parseCacheMaxAge(res.headers.get('cache-control')) * 1000;
    cachedCerts = certs;
    cachedCertsExpiresAt = now + ttlMs;
    lastCertsFetchAt = now;
    return cachedCerts;
  } catch (err) {
    // Use previously cached certificates briefly if upstream fails transiently
    if (cachedCerts && now - lastCertsFetchAt < 24 * 60 * 60 * 1000) {
      return cachedCerts;
    }
    throw err;
  }
}

export function clearFirebaseKeyCache() {
  cachedCerts = null;
  cachedCertsExpiresAt = 0;
  lastCertsFetchAt = 0;
}

export function setAuthVerifierForTesting(fn) {
  customVerifierForTesting = typeof fn === 'function' ? fn : null;
}

export function resetAuthVerifierForTesting() {
  customVerifierForTesting = null;
}

export function extractBearerToken(req) {
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization || '';
  if (typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^\s*Bearer\s+(\S+)\s*$/i);
  return match ? match[1].trim() : '';
}

export async function verifyFirebaseIdToken(
  token,
  {
    projectId = getFirebaseProjectId(),
    getPublicKeys = fetchFirebasePublicKeys,
    nowSeconds = Math.floor(Date.now() / 1000),
  } = {},
) {
  if (customVerifierForTesting) {
    return customVerifierForTesting(token);
  }

  if (!token || typeof token !== 'string') {
    throw Object.assign(new Error('Missing authentication token.'), { code: 'AUTH_REQUIRED' });
  }
  if (!projectId) {
    throw Object.assign(new Error('Firebase projectId is not configured on the server.'), {
      code: 'AUTH_MISCONFIGURED',
    });
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw Object.assign(new Error('Invalid authentication token format.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    throw Object.assign(new Error('Malformed authentication token payload.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw Object.assign(new Error('Unsupported authentication token header.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  let keys = await getPublicKeys({ forceRefresh: false });
  let certPem = keys?.[header.kid];
  if (!certPem) {
    keys = await getPublicKeys({ forceRefresh: true });
    certPem = keys?.[header.kid];
  }
  if (!certPem || typeof certPem !== 'string') {
    throw Object.assign(new Error('Signing key for authentication token was not recognized.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, decodeBase64UrlBuffer(signatureB64));
  if (!signatureValid) {
    throw Object.assign(new Error('Authentication token signature verification failed.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload?.aud !== projectId) {
    throw Object.assign(new Error('Authentication token audience mismatch.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }
  if (payload?.iss !== expectedIssuer) {
    throw Object.assign(new Error('Authentication token issuer mismatch.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }
  if (typeof payload?.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw Object.assign(new Error('Authentication token subject is missing.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSeconds) {
    throw Object.assign(new Error('Your session has expired. Please sign in again.'), {
      code: 'TOKEN_EXPIRED',
    });
  }
  if (typeof payload?.iat !== 'number' || payload.iat > nowSeconds + 300) {
    throw Object.assign(new Error('Authentication token issued-at time is invalid.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }
  if (typeof payload?.auth_time !== 'number' || payload.auth_time > nowSeconds + 300) {
    throw Object.assign(new Error('Authentication time claim is invalid.'), {
      code: 'INVALID_AUTH_TOKEN',
    });
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    name: typeof payload.name === 'string' ? payload.name : '',
    emailVerified: payload.email_verified === true,
  };
}

export async function requireFirebaseAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Please sign in with your Google account to access this ArtMind feature.',
    });
  }

  try {
    const decoded = await verifyFirebaseIdToken(token);
    if (!decoded.emailVerified) {
      return res.status(403).json({
        code: 'EMAIL_UNVERIFIED',
        error: 'A verified Google account email is required to use this feature.',
      });
    }
    req.user = decoded;
    return next();
  } catch (err) {
    const code = err?.code || 'INVALID_AUTH_TOKEN';
    if (code === 'AUTH_MISCONFIGURED') {
      return res.status(500).json({
        code,
        error: 'Authentication is not properly configured on the server.',
      });
    }
    return res.status(401).json({
      code,
      error: err?.message || 'Invalid or expired session. Please sign in again.',
    });
  }
}

export async function optionalFirebaseAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = await verifyFirebaseIdToken(token);
    req.user = decoded.emailVerified ? decoded : null;
  } catch {
    req.user = null;
  }
  return next();
}
