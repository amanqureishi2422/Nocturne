/**
 * NOCTURNE — Send 6-Digit Email OTP Endpoint
 * POST /api/otp/send
 *
 * - Supports Bravo 6 owner bypass if entered directly.
 * - Enforces 60-second resend cooldown + per-email & per-IP hourly rate limits.
 * - Generates cryptographically secure 6-digit OTP, stores only HMAC hash (5 min TTL).
 * - Sends OTP via EmailJS backend API; never logs or returns the OTP.
 */

'use strict';

const redis = require('../_lib/redis');
const security = require('../_lib/security');
const emailjs = require('../_lib/emailjs');

const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_EMAIL_PER_HOUR = 6;
const MAX_IP_PER_HOUR = 15;

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return security.sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!security.isOriginAllowed(req)) {
    return security.sendJson(res, 403, { error: 'Forbidden origin.' });
  }

  try {
    const body = await security.readJsonBody(req);
    const rawInput = typeof body.email === 'string' ? body.email.trim() : '';
    const ownerCode = (process.env.NOCTURNE_OWNER_CODE || '').trim();

    // Bravo 6 bypasses ONLY email/OTP verification; 2208 password is still required
    if (ownerCode && security.timingSafeEqualString(rawInput, ownerCode)) {
      const context = security.getContextFromRequest(req);
      const { signedToken, ttlSeconds } = await security.createSession({
        email: '',
        role: 'owner',
        context
      });
      return security.sendJson(
        res,
        200,
        {
          ok: true,
          ownerBypass: true,
          skipEmail: true,
          skipPassword: false
        },
        { 'Set-Cookie': security.buildSessionCookie(signedToken, ttlSeconds, security.isSecureRequest(req)) }
      );
    }

    const email = rawInput.toLowerCase();
    if (!isValidEmail(email)) {
      return security.sendJson(res, 400, { error: 'Please enter a valid email address.' });
    }

    const clientIp = security.getClientIp(req);
    const cooldownKey = `nocturne:otp_cd:${email}`;
    const emailRlKey = `nocturne:otp_rl_email:${email}`;
    const ipRlKey = `nocturne:otp_rl_ip:${clientIp}`;
    const otpKey = `nocturne:otp:${email}`;

    // Check 60s resend cooldown
    const cdTtl = await redis.ttl(cooldownKey);
    if (cdTtl > 0) {
      return security.sendJson(res, 429, {
        error: `Please wait ${cdTtl} seconds before requesting another code.`,
        retryAfterSeconds: cdTtl
      });
    }

    // Rate limit by email and IP
    const [emailCount, ipCount] = await Promise.all([
      redis.incrWithExpiry(emailRlKey, 3600),
      redis.incrWithExpiry(ipRlKey, 3600)
    ]);

    if (emailCount > MAX_EMAIL_PER_HOUR || ipCount > MAX_IP_PER_HOUR) {
      return security.sendJson(res, 429, {
        error: 'Too many verification code requests. Please try again later.'
      });
    }

    const otp = security.generateOtp();
    const otpRecord = {
      hash: security.hashOtp(email, otp),
      attempts: 0,
      maxAttempts: 5,
      expiresAt: Date.now() + OTP_TTL_SECONDS * 1000
    };

    await Promise.all([
      redis.setJson(otpKey, otpRecord, OTP_TTL_SECONDS),
      redis.setJson(cooldownKey, { sentAt: Date.now() }, RESEND_COOLDOWN_SECONDS)
    ]);

    try {
      await emailjs.sendOtpEmail({ toEmail: email, otp });
    } catch (sendErr) {
      // Clean up OTP & cooldown if email delivery failed so user can retry
      await Promise.all([
        redis.del(otpKey).catch(() => {}),
        redis.del(cooldownKey).catch(() => {})
      ]);
      console.error('[Nocturne OTP] EmailJS send error:', sendErr.message);
      return security.sendJson(res, 502, {
        error: 'Could not send verification email right now. Please try again shortly.'
      });
    }

    return security.sendJson(res, 200, {
      ok: true,
      email,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      expiresInSeconds: OTP_TTL_SECONDS
    });
  } catch (err) {
    console.error('[Nocturne OTP] Send error:', err.message);
    return security.sendJson(res, 500, {
      error: 'Unable to process verification request right now.'
    });
  }
};
