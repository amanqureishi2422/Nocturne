/**
 * NOCTURNE — Session Inspection & Logout Endpoint
 * GET /api/session    -> checks 30-day verified session or owner session
 * DELETE /api/session -> invalidates current session cookie (preserves downloaded videos)
 */

'use strict';

const redis = require('./_lib/redis');
const security = require('./_lib/security');
const offlineTicket = require('./_lib/offline-ticket');

module.exports = async function handler(req, res) {
  const secure = security.isSecureRequest(req);

  if (req.method === 'GET') {
    try {
      const session = await security.getSessionFromRequest(req);
      if (!session) {
        return security.sendJson(res, 200, {
          authenticated: false,
          skipEmail: false,
          skipPassword: false
        });
      }

      // Renew 400-day sliding TTL & cookie ONLY after confirming a valid PWA session
      const headers = {};
      if (session.context === 'pwa') {
        const renewed = await security.renewSession(session);
        if (renewed) {
          headers['Set-Cookie'] = security.buildSessionCookie(renewed.signedToken, renewed.ttlSeconds, secure);
        }
      }

      // Always require 2208 password on every fresh launch (skipPassword is always false)
      return security.sendJson(
        res,
        200,
        {
          authenticated: true,
          role: session.role,
          email: session.role === 'owner' ? '' : (session.email || ''),
          context: session.context || 'web',
          skipEmail: true,
          skipPassword: false
        },
        headers
      );
    } catch (err) {
      console.error('[Nocturne Session] Error checking session:', err.message);
      return security.sendJson(res, 500, {
        authenticated: false,
        error: 'Could not verify session.'
      });
    }
  }

  if (req.method === 'DELETE') {
    if (!security.isOriginAllowed(req)) {
      return security.sendJson(res, 403, { error: 'Forbidden origin.' });
    }
    try {
      const session = await security.getSessionFromRequest(req);
      if (session && session.id) {
        await redis.del(`nocturne:sess:${session.id}`).catch(() => {});
      }
      return security.sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': security.buildClearCookie(secure) }
      );
    } catch (err) {
      return security.sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': security.buildClearCookie(secure) }
      );
    }
  }

  return security.sendJson(res, 405, { error: 'Method not allowed.' });
};
