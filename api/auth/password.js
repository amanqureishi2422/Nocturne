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

  if (!security.isOriginAllowed(req)) {
    return security.sendJson(res, 403, { error: 'Forbidden origin.' });
  }

  try {
    const body = await security.readJsonBody(req);
    const entered = typeof body.password === 'string' ? body.password.trim() : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'Asia/Kolkata';

    const userPassword = (process.env.NOCTURNE_USER_PASSWORD || '2208').trim();

    // Require an existing verified session (from Email OTP or Bravo 6 identity bypass)
    const session = await security.getSessionFromRequest(req);
    if (!session) {
      return security.sendJson(res, 401, {
        error: 'Please verify your email first.',
        requiresEmailVerification: true
      });
    }

    // 2208 password is ALWAYS required for both normal users and Bravo 6 owner
    if (!security.timingSafeEqualString(entered, userPassword)) {
      return security.sendJson(res, 401, {
        ok: false,
        specialHint: entered === '1008',
        error: "That doesn't seem right."
      });
    }

    // Renew 400-day PWA TTL & cookie ONLY after successful password validation
    const headers = {};
    if (session.context === 'pwa') {
      const renewed = await security.renewSession(session);
      if (renewed) {
        headers['Set-Cookie'] = security.buildSessionCookie(
          renewed.signedToken,
          renewed.ttlSeconds,
          security.isSecureRequest(req)
        );
      }
    }

    // Send "Nocturne Open" notification only for normal verified users (zero emails for Bravo 6)
    if (session.role !== 'owner') {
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
    }

    return security.sendJson(
      res,
      200,
      {
        ok: true,
        role: session.role,
        email: session.role === 'owner' ? '' : (session.email || ''),
        offlineTicket: offlineTicket.issueOfflineTicket(session.role, req.headers && req.headers.host)
      },
      headers
    );
  } catch (err) {
    console.error('[Nocturne Auth] Password check error:', err.message);
    return security.sendJson(res, 500, {
      error: 'Unable to verify password right now.'
    });
  }
};
