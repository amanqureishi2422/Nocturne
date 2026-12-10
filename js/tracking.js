/**
 * NOCTURNE — Event Tracking & Analytics Module
 * 
 * Modular event tracking designed for future EmailJS integration.
 * Ensures:
 * 1. Non-blocking: Email / network failures will NEVER halt UI transitions.
 * 2. Privacy & Security: Only public credentials used; anonymous device ID.
 * 3. Deduplication: Prevents double-taps from generating duplicate notifications.
 * 4. Graceful fallback: Clean logging when EmailJS is not yet configured.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.NocturneTracking = factory(root.NocturneConfig);
  }
})(typeof self !== 'undefined' ? self : this, function (config) {
  'use strict';

  const cfg = config || (typeof window !== 'undefined' && window.NocturneConfig) || {
    emailjs: { publicKey: '', serviceId: '', templateId: '', debounceMs: 1500 },
    project: { deviceStorageKey: 'nocturne_device_id' }
  };

  // Recent events cache for debouncing duplicate rapid triggers
  const recentEvents = new Map();

  /**
   * Generates or retrieves an anonymous persistent device identifier.
   * Stored in localStorage with fallback to session-only memory.
   */
  function getAnonymousDeviceId() {
    const key = (cfg.project && cfg.project.deviceStorageKey) || 'nocturne_device_id';
    try {
      let id = localStorage.getItem(key);
      if (!id) {
        if (typeof crypto !== 'undefined' && crypto.randomUUID) {
          id = crypto.randomUUID();
        } else {
          id = 'device-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 12);
        }
        localStorage.setItem(key, id);
      }
      return id;
    } catch (e) {
      // Fallback if localStorage is disabled or throws in private browsing
      return 'anon-session-' + Date.now().toString(36);
    }
  }

  /**
   * Checks whether EmailJS is fully configured and ready to send.
   */
  function isEmailJsConfigured() {
    const emailConfig = cfg.emailjs;
    return !!(
      typeof window !== 'undefined' &&
      window.emailjs &&
      emailConfig &&
      emailConfig.publicKey &&
      emailConfig.publicKey.trim() !== '' &&
      emailConfig.serviceId &&
      emailConfig.serviceId.trim() !== '' &&
      emailConfig.templateId &&
      emailConfig.templateId.trim() !== ''
    );
  }

  /**
   * Tracks an event in the application.
   * 
   * @param {string} eventName - Standardized event identifier
   * @param {object} [details={}] - Contextual details (section, mood, mediaId, etc.)
   * @returns {Promise<object>} The prepared event payload
   */
  async function track(eventName, details) {
    details = details || {};
    const debounceKey = eventName + '_' + (details.selected_mood || details.media_id || details.section || '');
    const nowMs = Date.now();
    const debounceLimit = (cfg.emailjs && cfg.emailjs.debounceMs) || 1500;

    // Check deduplication
    if (recentEvents.has(debounceKey)) {
      const lastTime = recentEvents.get(debounceKey);
      if (nowMs - lastTime < debounceLimit) {
        return null; // Suppress duplicate burst
      }
    }
    recentEvents.set(debounceKey, nowMs);

    const date = new Date();
    const payload = {
      event_name: eventName,
      page_section: details.section || 'General',
      timestamp_local: date.toLocaleString(),
      timestamp_iso: date.toISOString(),
      timezone: (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : 'unknown',
      device_id: getAnonymousDeviceId(),
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
      selected_mood: details.selected_mood || '',
      media_id: details.media_id || '',
      notes: details.notes || ''
    };

    // If EmailJS is loaded and configured, send asynchronously
    if (isEmailJsConfigured()) {
      try {
        await window.emailjs.send(
          cfg.emailjs.serviceId,
          cfg.emailjs.templateId,
          payload,
          { publicKey: cfg.emailjs.publicKey }
        );
        console.info(`[Nocturne Tracking] Sent '${eventName}' event successfully.`);
      } catch (err) {
        // Never break website operation on delivery failure
        console.warn(`[Nocturne Tracking] Failed to dispatch '${eventName}' via EmailJS:`, err);
      }
    } else {
      // In development or pending configuration, record to console without breaking
      console.info(`[Nocturne Tracking] (Pending EmailJS Configuration) [${eventName}]:`, payload);
    }

    return payload;
  }

  function getDeviceTimezone() {
    try {
      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      }
    } catch (e) {}
    return 'Asia/Kolkata';
  }

  async function sendBackendActivity(eventKey, detailsText) {
    if (typeof fetch !== 'function') return null;
    if (typeof window !== 'undefined' && window.NocturneOfflineAuth && window.NocturneOfflineAuth.isOfflineMode()) {
      return null;
    }
    try {
      const res = await fetch('/api/activity', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: eventKey,
          timezone: getDeviceTimezone(),
          details: detailsText || ''
        })
      });
      if (!res.ok) return null;
      return await res.json().catch(() => null);
    } catch (err) {
      return null;
    }
  }

  // Pre-bound convenience methods for required project events
  return {
    getDeviceId: getAnonymousDeviceId,
    getTimezone: getDeviceTimezone,
    isConfigured: isEmailJsConfigured,
    track: track,

    // Specific event helpers
    trackLandingEntry: function () {
      return Promise.resolve(null);
    },
    trackStepInside: function () {
      return Promise.resolve(null);
    },
    trackMoodSelected: function (moodName) {
      return sendBackendActivity('mood_selected', moodName || '');
    },
    trackSongInteraction: function () {
      return Promise.resolve(null);
    },
    trackVoiceNoteInteraction: function () {
      return Promise.resolve(null);
    },
    trackSleepInteraction: function () {
      return sendBackendActivity('unable_to_sleep', 'Unable to Sleep');
    },
    trackHarfEDilOpen: function () {
      return sendBackendActivity('harf_e_dil', 'Harf-e-Dil');
    }
  };
});
