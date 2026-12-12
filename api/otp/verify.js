/**
 * NOCTURNE — Verify 6-Digit Email OTP Endpoint
 * POST /api/otp/verify
 *
 * - Verifies 6-digit OTP against hashed value in Redis.
 * - Max 5 attempts per OTP; invalidates on expiry or successful verification.
 * - Creates 30-day verified HttpOnly session cookie.
 * - Immediately sends "Email Verified" notification to owner.
 */

'use strict';

const redis = require('../_lib/redis');
const security = require('../_lib/security');
const emailjs = require('../_lib/emailjs');

const MAX_ATTEMPTS = 5;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return security.sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!security.isOriginAllowed(req)) {
    return security.sendJson(res, 403, { error: 'Forbidden origin.' });
  }

  try {
    const body = await security.readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : 'Asia/Kolkata';

    if (!email || !/^\d{6}$/.test(otp)) {
      return security.sendJson(res, 400, {
        error: 'Please enter the 6-digit verification code sent to your email.'
      });
    }

    const otpKey = `nocturne:otp:${email}`;
    const record = await redis.getJson(otpKey);

    if (!record || !record.hash || !record.expiresAt || Date.now() > Number(record.expiresAt)) {
      await redis.del(otpKey).catch(() => {});
      return security.sendJson(res, 400, {
        error: 'This verification code has expired. Please request a new one.',
        expired: true
      });
    }

    const attempts = Number(record.attempts) || 0;
    if (attempts >= MAX_ATTEMPTS) {
      await redis.del(otpKey).catch(() => {});
      return security.sendJson(res, 429, {
        error: 'Too many incorrect attempts. Please request a new verification code.',
        locked: true
      });
    }

    const candidateHash = security.hashOtp(email, otp);
    if (!security.timingSafeEqualString(candidateHash, record.hash)) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= MAX_ATTEMPTS) {
        await redis.del(otpKey).catch(() => {});
        return security.sendJson(res, 429, {
          error: 'Too many incorrect attempts. Please request a new verification code.',
          locked: true
        });
      }

      const remainingSeconds = Math.max(1, Math.ceil((Number(record.expiresAt) - Date.now()) / 1000));
      await redis.setJson(
        otpKey,
        {
          hash: record.hash,
          attempts: nextAttempts,
          maxAttempts: MAX_ATTEMPTS,
          expiresAt: record.expiresAt
        },
        remainingSeconds
      );

      const left = MAX_ATTEMPTS - nextAttempts;
      return security.sendJson(res, 400, {
        error: `Invalid verification code. ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining.`
      });
    }

    // OTP valid: invalidate OTP immediately and create 30-day session
    await Promise.all([
      redis.del(otpKey).catch(() => {}),
      redis.del(`nocturne:otp_cd:${email}`).catch(() => {})
    ]);

    const context = security.getContextFromRequest(req);
    const { signedToken, ttlSeconds } = await security.createSession({
      email,
      role: 'user',
      context
    });

    // Send "Email Verified" notification immediately after OTP verification
    try {
      await emailjs.sendActivityEmail({
        eventName: 'Email Verified',
        userEmail: email,
        timezone,
        subject: 'Nocturne — Email Verified'
      });
    } catch (notifyErr) {
      console.warn('[Nocturne OTP] Email Verified notification failed:', notifyErr.message);
    }

    return security.sendJson(
      res,
      200,
      { ok: true, email },
      { 'Set-Cookie': security.buildSessionCookie(signedToken, ttlSeconds, security.isSecureRequest(req)) }
    );
  } catch (err) {
    console.error('[Nocturne OTP] Verify error:', err.message);
    return security.sendJson(res, 500, {
      error: 'Could not verify code right now. Please try again.'
    });
  }
};
