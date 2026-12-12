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

      if (session.role === 'owner') {
        return security.sendJson(res, 200, {
          authenticated: true,
          role: 'owner',
          skipEmail: true,
          skipPassword: true,
          offlineTicket: offlineTicket.issueOfflineTicket('owner', req.headers && req.headers.host)
        });
      }

      return security.sendJson(res, 200, {
        authenticated: true,
        role: 'user',
        email: session.email,
        skipEmail: true,
        skipPassword: false
      });
    } catch (err) {
      console.error('[Nocturne Session] Error checking session:', err.message);
      return security.sendJson(res, 500, {
        authenticated: false,
        error: 'Could not verify session.'
      });
    }
  }

  if (req.method === 'DELETE') {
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
