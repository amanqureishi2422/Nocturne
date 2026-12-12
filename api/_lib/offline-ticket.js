/**
 * NOCTURNE — Asymmetric Signed Offline Authorization Ticket (ECDSA P-256 / SHA-256)
 *
 * - Private key lives ONLY on the server (`OFFLINE_TICKET_PRIVATE_KEY`).
 * - Frontend holds ONLY the matching public key JWK to verify signature & expiry.
 * - Ticket contains NO password, NO OTP, and NO session secret.
 * - Valid for 7 days for offline reopening of an already-authenticated device.
 */

'use strict';

const crypto = require('crypto');

const OFFLINE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function toBase64Url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function loadPrivateKey() {
  const raw = (process.env.OFFLINE_TICKET_PRIVATE_KEY || '').trim();
  if (!raw) return null;

  let pem = raw;
  if (!raw.includes('BEGIN PRIVATE KEY')) {
    try {
      pem = Buffer.from(raw, 'base64').toString('utf8');
    } catch (e) {
      return null;
    }
  } else {
    pem = raw.replace(/\\n/g, '\n');
  }

  try {
    return crypto.createPrivateKey({ key: pem, format: 'pem', type: 'pkcs8' });
  } catch (e) {
    console.warn('[Nocturne Offline Ticket] Invalid OFFLINE_TICKET_PRIVATE_KEY:', e.message);
    return null;
  }
}

function issueOfflineTicket(role, host) {
  const privateKey = loadPrivateKey();
  if (!privateKey) return null;

  const now = Date.now();
  const payload = {
    v: 1,
    role: role === 'owner' ? 'owner' : 'user',
    aud: typeof host === 'string' && host.trim() ? host.trim().toLowerCase() : undefined,
    iat: now,
    exp: now + OFFLINE_TTL_MS,
    jti: crypto.randomBytes(16).toString('hex')
  };

  const payloadB64 = toBase64Url(Buffer.from(JSON.stringify(payload), 'utf8'));
  const signature = crypto.sign('sha256', Buffer.from(payloadB64, 'utf8'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363'
  });

  return `${payloadB64}.${toBase64Url(signature)}`;
}

module.exports = {
  OFFLINE_TTL_MS,
  issueOfflineTicket
};
