/**
 * NOCTURNE — Password Gate & Bravo 6 Owner Bypass Endpoint
 * POST /api/auth/password
 *
 * - Validates NOCTURNE_OWNER_CODE (Bravo 6) on the backend -> direct owner session, zero emails.
 * - For normal users, requires a valid verified 30-day session, checks NOCTURNE_USER_PASSWORD (2208),
 *   and sends a "Nocturne Open" notification on every genuine app opening.
 */

'use strict';

const security = require('../_lib/security');
const emailjs = require('../_lib/emailjs');
const offlineTicket = require('../_lib/offline-ticket');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return security.sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const body = await security.readJsonBody(req);
    const entered = typeof body.password === 'string' ? body.password.trim() : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'Asia/Kolkata';

    const ownerCode = (process.env.NOCTURNE_OWNER_CODE || '').trim();
    const userPassword = (process.env.NOCTURNE_USER_PASSWORD || '2208').trim();

    // Bravo 6 owner bypass (no OTP required, zero notifications)
    if (ownerCode && security.timingSafeEqualString(entered, ownerCode)) {
      const { signedToken, ttlSeconds } = await security.createSession({
        email: '',
        role: 'owner'
      });
      return security.sendJson(
        res,
        200,
        {
          ok: true,
          role: 'owner',
          ownerBypass: true,
          offlineTicket: offlineTicket.issueOfflineTicket('owner', req.headers && req.headers.host)
        },
        { 'Set-Cookie': security.buildSessionCookie(signedToken, ttlSeconds, security.isSecureRequest(req)) }
      );
    }

    // Normal user flow requires an existing verified 30-day email session
    const session = await security.getSessionFromRequest(req);
    if (!session) {
      return security.sendJson(res, 401, {
        error: 'Please verify your email first.',
        requiresEmailVerification: true
      });
    }

    if (session.role === 'owner') {
      return security.sendJson(res, 200, { ok: true, role: 'owner', ownerBypass: true });
    }

    if (!security.timingSafeEqualString(entered, userPassword)) {
      return security.sendJson(res, 401, {
        ok: false,
        specialHint: entered === '1008',
        error: "That doesn't seem right."
      });
    }

    // Password 2208 verified: send "Nocturne Open" notification (no per-session limit)
    try {
      await emailjs.sendActivityEmail({
        eventName: 'Nocturne Open',
        userEmail: session.email,
        timezone,
        subject: 'Nocturne — Nocturne Open'
      });
    } catch (notifyErr) {
      console.warn('[Nocturne Auth] Nocturne Open notification failed:', notifyErr.message);
    }

    return security.sendJson(res, 200, {
      ok: true,
      role: 'user',
      email: session.email,
      offlineTicket: offlineTicket.issueOfflineTicket('user', req.headers && req.headers.host)
    });
  } catch (err) {
    console.error('[Nocturne Auth] Password check error:', err.message);
    return security.sendJson(res, 500, {
      error: 'Unable to verify password right now.'
    });
  }
};
