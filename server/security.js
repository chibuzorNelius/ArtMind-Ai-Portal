import crypto from 'node:crypto';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

export function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function validateImagePayload({ imageBase64, mimeType }) {
  if (!mimeType || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP painting image.',
    };
  }
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return {
      ok: false,
      status: 400,
      error: 'Missing image data.',
    };
  }

  const trimmed = imageBase64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid base64 image payload.',
    };
  }

  const approxBytes = Math.ceil((trimmed.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      status: 400,
      error: 'Image exceeds the 6 MB upload limit.',
    };
  }

  const decodedHead = Buffer.from(trimmed.slice(0, 32), 'base64');
  if (!hasValidImageMagicBytes(decodedHead, mimeType)) {
    return {
      ok: false,
      status: 400,
      error: 'Image file header does not match the declared JPEG, PNG, or WebP format.',
    };
  }

  return { ok: true, cleanBase64: trimmed, approxBytes };
}

export function computeCatalogueHash(artworks = []) {
  const hash = crypto.createHash('sha256');
  for (const a of artworks) {
    hash.update(
      `${a.id}|${a.title}|${a.artist}|${a.category}|${a.style}|${(a.colorFamilies || []).join(',')}|${a.description || ''}\n`,
    );
  }
  return hash.digest('hex').slice(0, 16);
}

export function createRateLimiter({ windowMs = 60_000, maxRequests = 30, name = 'api' } = {}) {
  const buckets = new Map();
  let lastPrune = Date.now();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    if (now - lastPrune > windowMs && buckets.size > 200) {
      for (const [k, timestamps] of buckets.entries()) {
        const fresh = timestamps.filter((t) => now - t < windowMs);
        if (fresh.length) buckets.set(k, fresh);
        else buckets.delete(k);
      }
      lastPrune = now;
    }

    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const clientIp = forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${name}:${clientIp}`;

    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    return next();
  };
}

export function applySecurityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
}
