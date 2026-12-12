/**
 * NOCTURNE — Activity Notification Endpoint (Backend Deduplicated)
 * POST /api/activity
 *
 * Handles the 3 per-session deduplicated activity events:
 * - mood_selected   -> "Mood Selected"   (max 1 per 30-day session)
 * - unable_to_sleep -> "Unable to Sleep" (max 1 per 30-day session)
 * - harf_e_dil      -> "Harf-e-Dil"      (max 1 per 30-day session)
 *
 * Never sends notifications for Bravo 6 owner sessions.
 */

'use strict';

const redis = require('./_lib/redis');
const security = require('./_lib/security');
const emailjs = require('./_lib/emailjs');

const EVENT_MAP = {
  mood_selected: 'Mood Selected',
  unable_to_sleep: 'Unable to Sleep',
  harf_e_dil: 'Harf-e-Dil'
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return security.sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!security.isOriginAllowed(req)) {
    return security.sendJson(res, 403, { error: 'Forbidden origin.' });
  }

  try {
    const session = await security.getSessionFromRequest(req);
    if (!session) {
      return security.sendJson(res, 401, { error: 'Unauthorized.' });
    }

    // Never send activity notifications for Bravo 6 owner bypass
    if (session.role === 'owner') {
      return security.sendJson(res, 200, { ok: true, skipped: true });
    }

    const body = await security.readJsonBody(req);
    const eventKey = typeof body.event === 'string' ? body.event.trim() : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'Asia/Kolkata';
    const details = typeof body.details === 'string' ? body.details.trim().slice(0, 120) : '';

    const eventName = EVENT_MAP[eventKey];
    if (!eventName) {
      return security.sendJson(res, 400, { error: 'Unsupported activity event.' });
    }

    const dedupeKey = `nocturne:dedupe:${session.id}:${eventKey}`;
    const remainingTtl = session.expiresAt
      ? Math.max(60, Math.ceil((Number(session.expiresAt) - Date.now()) / 1000))
      : security.SESSION_TTL_SECONDS;

    // Atomic SET NX ensures double clicks, refreshes, or concurrent requests never send duplicates
    const acquired = await redis.setNx(dedupeKey, String(Date.now()), remainingTtl);
    if (!acquired) {
      return security.sendJson(res, 200, { ok: true, deduplicated: true });
    }

    try {
      await emailjs.sendActivityEmail({
        eventName,
        userEmail: session.email,
        timezone,
        subject: `Nocturne — ${eventName}`,
        details
      });
    } catch (sendErr) {
      // Release lock if email failed so a future visit can still report it
      await redis.del(dedupeKey).catch(() => {});
      console.warn(`[Nocturne Activity] Failed to send '${eventName}':`, sendErr.message);
      return security.sendJson(res, 502, { error: 'Notification delivery failed.' });
    }

    return security.sendJson(res, 200, { ok: true, sent: true });
  } catch (err) {
    console.error('[Nocturne Activity] Error:', err.message);
    return security.sendJson(res, 500, { error: 'Activity tracking error.' });
  }
};
