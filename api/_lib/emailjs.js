/**
 * NOCTURNE — Backend EmailJS Delivery Helper
 *
 * Sends OTP emails and owner activity notifications via EmailJS REST API
 * using server-side environment variables.
 */

'use strict';

const EMAILJS_API_URL = 'https://api.emailjs.com/api/v1.0/email/send';

function getEmailJsConfig() {
  const serviceId = (process.env.EMAILJS_SERVICE_ID || '').trim();
  const publicKey = (process.env.EMAILJS_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.EMAILJS_PRIVATE_KEY || '').trim();
  const otpTemplateId = (process.env.EMAILJS_OTP_TEMPLATE_ID || '').trim();
  const activityTemplateId = (process.env.EMAILJS_ACTIVITY_TEMPLATE_ID || '').trim();
  const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'amanqureishi17@gmail.com').trim();

  return {
    serviceId,
    publicKey,
    privateKey,
    otpTemplateId,
    activityTemplateId,
    ownerEmail
  };
}

function formatDateTime(timezone) {
  const now = new Date();
  let tz = (typeof timezone === 'string' && timezone.trim()) ? timezone.trim() : 'Asia/Kolkata';

  // Validate timezone; fall back safely to Asia/Kolkata if invalid
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz }).format(now);
  } catch (e) {
    tz = 'Asia/Kolkata';
  }

  const dateParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(now); // e.g. "10 December 2026"

  const timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(now); // e.g. "06:35 AM"

  const tzDisplay = tz === 'Asia/Kolkata' ? 'IST (Asia/Kolkata)' : tz;

  return {
    date: dateParts,
    time: timeParts,
    timezone: tzDisplay,
    localTime: `${dateParts}, ${timeParts}`,
    timestampLocal: `${dateParts}, ${timeParts} (${tzDisplay})`
  };
}

async function sendViaEmailJs(templateId, templateParams) {
  const cfg = getEmailJsConfig();
  if (!cfg.serviceId || !cfg.publicKey || !cfg.privateKey || !templateId) {
    throw new Error('EmailJS backend environment variables are incomplete.');
  }

  const body = {
    service_id: cfg.serviceId,
    template_id: templateId,
    user_id: cfg.publicKey,
    accessToken: cfg.privateKey,
    template_params: templateParams
  };

  const res = await fetch(EMAILJS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`EmailJS delivery failed (${res.status}): ${errText.slice(0, 180)}`);
  }
}

async function sendOtpEmail({ toEmail, otp }) {
  const cfg = getEmailJsConfig();
  const message = [
    'Welcome to Nocturne.',
    '',
    'Your verification code is:',
    otp,
    '',
    'This code will expire in 5 minutes.',
    'Please do not share this code with anyone.',
    '',
    '— Nocturne'
  ].join('\n');

  await sendViaEmailJs(cfg.otpTemplateId, {
    to_email: toEmail,
    user_email: toEmail,
    email: toEmail,
    sender_name: 'Nocturne',
    from_name: 'Nocturne',
    subject: 'Your Nocturne Verification Code',
    otp: otp,
    code: otp,
    passcode: otp,
    expiry_minutes: '5',
    message: message
  });
}

async function sendActivityEmail({ eventName, userEmail, timezone, subject, details }) {
  const cfg = getEmailJsConfig();
  const dt = formatDateTime(timezone);
  const emailSubject = subject || `Nocturne — ${eventName}`;

  const summary = [
    `Event: ${eventName}`,
    `Verified User: ${userEmail || 'Unknown'}`,
    `Date: ${dt.date}`,
    `Time: ${dt.time}`,
    `Timezone: ${dt.timezone}`,
    details ? `Details: ${details}` : ''
  ].filter(Boolean).join('\n');

  await sendViaEmailJs(cfg.activityTemplateId, {
    to_email: cfg.ownerEmail,
    sender_name: 'Nocturne',
    from_name: 'Nocturne',
    subject: emailSubject,
    event_name: eventName,
    user_email: userEmail || 'Unknown',
    local_time: dt.localTime,
    date: dt.date,
    time: dt.time,
    timezone: dt.timezone,
    timestamp_local: dt.timestampLocal,
    notes: summary,
    message: summary
  });
}

module.exports = {
  formatDateTime,
  sendOtpEmail,
  sendActivityEmail
};
