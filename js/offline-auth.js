/**
 * NOCTURNE — Frontend Offline Ticket Verifier (Public Key Only)
 *
 * - Contains ONLY the ECDSA P-256 public verification key (cannot sign tickets).
 * - Verifies server-issued 7-day offline authorization tickets using Web Crypto API.
 * - Stores no passwords, OTPs, or session secrets.
 * - Rejects expired, malformed, tampered, or clock-rolled-back tickets.
 */

(function (root) {
  'use strict';

  var TICKET_STORAGE_KEY = 'nocturne_offline_ticket';
  var LAST_SEEN_KEY = 'nocturne_last_seen_at';
  var MAX_TICKET_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000 + 60 * 1000; // 7 days + 60s skew
  var MAX_CLOCK_ROLLBACK_MS = 5 * 60 * 1000; // 5 minutes tolerance

  // Public verification key ONLY (ECDSA P-256)
  var PUBLIC_JWK = {
    kty: 'EC',
    crv: 'P-256',
    x: 'rW9jnvTD1ISLaBuSuPuxx0dNJ93yDM3LxLYlF34B0G4',
    y: 'gsy8p5MeEl-lEg6pG5Sb6CfLfsHnxd_ItTELfVPCpZ4'
  };

  var _publicKeyPromise = null;
  var _offlineMode = false;

  function base64UrlToUint8Array(str) {
    if (typeof str !== 'string' || !str) return null;
    var padded = str.replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4 !== 0) padded += '=';
    try {
      var bin = atob(padded);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    } catch (e) {
      return null;
    }
  }

  function getPublicKey() {
    if (_publicKeyPromise) return _publicKeyPromise;
    if (!root.crypto || !root.crypto.subtle) {
      return Promise.reject(new Error('Web Crypto is unavailable.'));
    }
    _publicKeyPromise = root.crypto.subtle.importKey(
      'jwk',
      PUBLIC_JWK,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    return _publicKeyPromise;
  }

  function updateLastSeenClock(nowMs) {
    try {
      var prev = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
      if (nowMs > prev) {
        localStorage.setItem(LAST_SEEN_KEY, String(nowMs));
      }
    } catch (e) {}
  }

  function getLastSeenClock() {
    try {
      return Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
    } catch (e) {
      return 0;
    }
  }

  function saveTicket(ticket) {
    if (!ticket || typeof ticket !== 'string') return false;
    try {
      localStorage.setItem(TICKET_STORAGE_KEY, ticket);
      updateLastSeenClock(Date.now());
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearTicket() {
    _offlineMode = false;
    try {
      localStorage.removeItem(TICKET_STORAGE_KEY);
    } catch (e) {}
  }

  function getStoredTicket() {
    try {
      return localStorage.getItem(TICKET_STORAGE_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function verifyTicketString(ticket) {
    if (!ticket || typeof ticket !== 'string') {
      return Promise.resolve({ valid: false, reason: 'missing' });
    }

    var parts = ticket.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return Promise.resolve({ valid: false, reason: 'malformed' });
    }

    var payloadB64 = parts[0];
    var sigB64 = parts[1];

    var payloadBytes = base64UrlToUint8Array(payloadB64);
    var sigBytes = base64UrlToUint8Array(sigB64);
    if (!payloadBytes || !sigBytes || sigBytes.length !== 64) {
      return Promise.resolve({ valid: false, reason: 'malformed' });
    }

    var payload;
    try {
      var jsonStr = new TextDecoder().decode(payloadBytes);
      payload = JSON.parse(jsonStr);
    } catch (e) {
      return Promise.resolve({ valid: false, reason: 'malformed' });
    }

    if (
      !payload ||
      payload.v !== 1 ||
      (payload.role !== 'user' && payload.role !== 'owner') ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= payload.iat ||
      (payload.exp - payload.iat) > MAX_TICKET_LIFETIME_MS
    ) {
      return Promise.resolve({ valid: false, reason: 'invalid-claims' });
    }

    if (typeof payload.aud !== 'string' || !payload.aud.trim()) {
      return Promise.resolve({ valid: false, reason: 'missing-aud' });
    }

    if (
      typeof root.location !== 'undefined' &&
      root.location.host &&
      String(payload.aud).toLowerCase() !== String(root.location.host).toLowerCase()
    ) {
      return Promise.resolve({ valid: false, reason: 'origin-mismatch' });
    }

    var now = Date.now();
    var lastSeen = getLastSeenClock();
    if (lastSeen > 0 && now < lastSeen - MAX_CLOCK_ROLLBACK_MS) {
      return Promise.resolve({ valid: false, reason: 'clock-rollback' });
    }
    if (now > payload.exp) {
      return Promise.resolve({ valid: false, reason: 'expired' });
    }

    var dataBytes = new TextEncoder().encode(payloadB64);
    return getPublicKey()
      .then(function (key) {
        return root.crypto.subtle.verify(
          { name: 'ECDSA', hash: { name: 'SHA-256' } },
          key,
          sigBytes,
          dataBytes
        );
      })
      .then(function (isValidSig) {
        if (!isValidSig) {
          return { valid: false, reason: 'bad-signature' };
        }
        updateLastSeenClock(now);
        return {
          valid: true,
          role: payload.role,
          expiresAt: payload.exp
        };
      })
      .catch(function () {
        return { valid: false, reason: 'crypto-error' };
      });
  }

  function verifyStoredTicket() {
    var ticket = getStoredTicket();
    return verifyTicketString(ticket).then(function (res) {
      if (!res.valid && ticket) {
        clearTicket();
      }
      return res;
    });
  }

  function setOfflineMode(val) {
    _offlineMode = Boolean(val);
  }

  function isOfflineMode() {
    return _offlineMode;
  }

  root.NocturneOfflineAuth = {
    saveTicket: saveTicket,
    clearTicket: clearTicket,
    verifyTicketString: verifyTicketString,
    verifyStoredTicket: verifyStoredTicket,
    setOfflineMode: setOfflineMode,
    isOfflineMode: isOfflineMode
  };

})(typeof self !== 'undefined' ? self : this);
