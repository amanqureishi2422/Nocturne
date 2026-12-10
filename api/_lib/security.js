/**
 * NOCTURNE — Backend Security, OTP Hashing & Session Cookie Helpers
 */

'use strict';

const crypto = require('crypto');
const redis = require('./redis');

const SESSION_COOKIE_NAME = 'nocturne_sid';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const OWNER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getSessionSecret() {
  const secret = (process.env.SESSION_SECRET || '').trim();
  if (!secret) {
    throw new Error('SESSION_SECRET environment variable is not configured.');
  }
  return secret;
}

function isSecureRequest(req) {
  if (!req || !req.headers) return false;
  if (req.headers['x-forwarded-proto'] === 'https') return true;
  if (req.socket && req.socket.encrypted) return true;
  return false;
}

function getClientIp(req) {
  if (!req || !req.headers) return 'unknown';
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const xReal = req.headers['x-real-ip'];
  if (typeof xReal === 'string' && xReal.trim()) {
    return xReal.trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function parseCookies(req) {
  const header = (req && req.headers && req.headers.cookie) || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch (e) {
        out[k] = v;
      }
    }
  });
  return out;
}

function signSessionId(sessionId) {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const sigHex = token.slice(dotIdx + 1);
  if (!/^[a-f0-9]{64}$/i.test(sigHex)) return null;

  const expectedHex = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('hex');

  const a = Buffer.from(sigHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return sessionId;
}

function buildSessionCookie(token, maxAgeSeconds, secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function buildClearCookie(secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(email, otp) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${email.toLowerCase()}:${otp}`)
    .digest('hex');
}

function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getSessionFromRequest(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  const sessionId = verifySignedToken(rawToken);
  if (!sessionId) return null;

  const session = await redis.getJson(`nocturne:sess:${sessionId}`);
  if (!session || !session.id) return null;
  if (session.expiresAt && Date.now() > Number(session.expiresAt)) {
    await redis.del(`nocturne:sess:${sessionId}`).catch(() => {});
    return null;
  }
  return session;
}

async function createSession({ email, role }) {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const ttlSeconds = role === 'owner' ? OWNER_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS;
  const now = Date.now();
  const session = {
    id: sessionId,
    email: email || '',
    role: role === 'owner' ? 'owner' : 'user',
    verifiedAt: now,
    expiresAt: now + ttlSeconds * 1000
  };
  await redis.setJson(`nocturne:sess:${sessionId}`, session, ttlSeconds);
  const signedToken = signSessionId(sessionId);
  return { session, signedToken, ttlSeconds };
}

function readJsonBody(req) {
  if (req && req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 16384) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload, extraHeaders) {
  const headers = Object.assign(
    {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    },
    extraHeaders || {}
  );
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}

module.exports = {
  SESSION_TTL_SECONDS,
  OWNER_SESSION_TTL_SECONDS,
  isSecureRequest,
  getClientIp,
  buildSessionCookie,
  buildClearCookie,
  generateOtp,
  hashOtp,
  timingSafeEqualString,
  getSessionFromRequest,
  createSession,
  readJsonBody,
  sendJson
};
