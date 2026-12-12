/**
 * NOCTURNE — PWA Install Prompt & Controlled Update Manager
 *
 * - Supports pre-login installation when `?install=1` is opened on the dedicated PWA origin.
 * - Captures `beforeinstallprompt` and shows a Midnight Romance install popup
 *   on the browser dashboard when not installed (never inside standalone PWA).
 * - Tracks fresh installs via `appinstalled` so the first standalone launch
 *   always requires fresh email verification (processed once).
 * - Monitors Service Worker updates strictly inside the installed standalone PWA
 *   (never on the regular website) and reloads once when user clicks "Update Now".
 */

(function (root) {
  'use strict';

  var DISMISS_KEY = 'nocturne_pwa_install_dismissed_at';
  var INSTALLED_KEY = 'nocturne_pwa_installed';
  var FRESH_INSTALL_KEY = 'nocturne_pwa_fresh_install';
  var DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  var _deferredPrompt = null;
  var _registration = null;
  var _waitingWorker = null;
  var _updateDeferredThisLaunch = false;
  var _reloadTriggered = false;
  var _playbackListenersAttached = false;

  function $(id) { return document.getElementById(id); }

  function isStandalonePwa() {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
    return false;
  }

  function getDedicatedOrigin() {
    var cfg = root.NocturneConfig || {};
    var pwa = cfg.pwa || {};
    return typeof pwa.dedicatedOrigin === 'string' ? pwa.dedicatedOrigin.trim().replace(/\/+$/, '') : '';
  }

  function isPwaContext() {
    if (isStandalonePwa()) return true;
    var dedicated = getDedicatedOrigin();
    if (dedicated && typeof location !== 'undefined' && location.origin === dedicated) return true;
    return false;
  }

  function isPreLoginInstallMode() {
    if (isStandalonePwa() || typeof location === 'undefined') return false;
    try {
      var params = new URLSearchParams(location.search || '');
      return params.get('install') === '1';
    } catch (e) {
      return false;
    }
  }

  function consumeFreshInstallFlag() {
    try {
      var val = localStorage.getItem(FRESH_INSTALL_KEY);
      if (val === '1') {
        localStorage.removeItem(FRESH_INSTALL_KEY);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function isDashboardVisible() {
    var site = document.querySelector('.site');
    return Boolean(site && site.classList.contains('is-visible'));
  }

  function wasRecentlyDismissed() {
    try {
      if (localStorage.getItem(INSTALLED_KEY) === '1') return true;
      var ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return ts > 0 && (Date.now() - ts) < DISMISS_TTL_MS;
    } catch (e) {
      return false;
    }
  }

  function hasActiveDownload() {
    return Boolean(
      root.NocturneVideoCache &&
      typeof root.NocturneVideoCache.hasAnyActiveDownload === 'function' &&
      root.NocturneVideoCache.hasAnyActiveDownload()
    );
  }

  function isElementPlaying(el) {
    return Boolean(el && !el.paused && !el.ended && el.readyState > 0);
  }

  function isMediaPlaying() {
    if (typeof document === 'undefined') return false;
    var els = document.querySelectorAll('audio, video');
    for (var i = 0; i < els.length; i++) {
      if (isElementPlaying(els[i])) return true;
    }
    if (root.Auidox && typeof root.Auidox.getAudioInstance === 'function') {
      if (isElementPlaying(root.Auidox.getAudioInstance())) return true;
    }
    if (root.SleepPlayer && typeof root.SleepPlayer.getAudioInstance === 'function') {
      if (isElementPlaying(root.SleepPlayer.getAudioInstance())) return true;
    }
    return false;
  }

  function attachPlaybackEndListeners() {
    if (_playbackListenersAttached || typeof document === 'undefined') return;
    _playbackListenersAttached = true;

    function recheckWaitingUpdate() {
      if (_waitingWorker && !hasActiveDownload() && !isMediaPlaying()) {
        showUpdatePopup(_waitingWorker);
      }
    }

    document.addEventListener('ended', recheckWaitingUpdate, true);
    document.addEventListener('pause', recheckWaitingUpdate, true);

    if (root.Auidox && typeof root.Auidox.getAudioInstance === 'function') {
      var auidoxAudio = root.Auidox.getAudioInstance();
      if (auidoxAudio) {
        auidoxAudio.addEventListener('ended', recheckWaitingUpdate);
        auidoxAudio.addEventListener('pause', recheckWaitingUpdate);
      }
    }
    if (root.SleepPlayer && typeof root.SleepPlayer.getAudioInstance === 'function') {
      var sleepAudio = root.SleepPlayer.getAudioInstance();
      if (sleepAudio) {
        sleepAudio.addEventListener('ended', recheckWaitingUpdate);
        sleepAudio.addEventListener('pause', recheckWaitingUpdate);
      }
    }
  }

  /* ── Native Prompt Trigger ──────────────────────────────────────────── */
  function triggerNativeInstall(fallbackNoteEl, onDone) {
    if (_deferredPrompt && typeof _deferredPrompt.prompt === 'function') {
      var promptEvent = _deferredPrompt;
      _deferredPrompt = null;
      promptEvent.prompt();
      if (promptEvent.userChoice && typeof promptEvent.userChoice.then === 'function') {
        promptEvent.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            try { localStorage.setItem(INSTALLED_KEY, '1'); } catch (e) {}
          } else {
            try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
          }
          if (typeof onDone === 'function') onDone(choice);
        }).catch(function () {
          if (typeof onDone === 'function') onDone(null);
        });
      } else if (typeof onDone === 'function') {
        onDone(null);
      }
      return true;
    }

    if (fallbackNoteEl) {
      fallbackNoteEl.hidden = false;
      fallbackNoteEl.textContent = "Tap your browser's Share or Menu icon, then choose 'Add to Home Screen' or 'Install app'.";
    }
    return false;
  }

  /* ── Install Popup & Pre-Login Install Screen ───────────────────────── */
  function hideInstallPopup() {
    var popup = $('pwa-install-popup');
    if (popup) popup.hidden = true;
  }

  function maybeShowInstallPopup() {
    var popup = $('pwa-install-popup');
    if (!popup) return;
    if (isStandalonePwa() || isPreLoginInstallMode() || !isDashboardVisible() || wasRecentlyDismissed()) return;

    var dedicated = getDedicatedOrigin();
    var hasNativePrompt = Boolean(_deferredPrompt);
    var isCrossOriginInstall = Boolean(dedicated && typeof location !== 'undefined' && location.origin !== dedicated);

    if (hasNativePrompt || isCrossOriginInstall || (typeof window !== 'undefined' && 'serviceWorker' in navigator)) {
      popup.hidden = false;
    }
  }

  function showPreLoginInstallGate(onContinueToLogin) {
    var gate = $('pwa-install-gate');
    var gateBtn = $('pwa-gate-install-btn');
    var continueBtn = $('pwa-gate-continue-btn');
    var noteEl = $('pwa-gate-note');
    if (!gate) {
      if (typeof onContinueToLogin === 'function') onContinueToLogin();
      return;
    }

    gate.hidden = false;
    gate.removeAttribute('aria-hidden');

    if (gateBtn && !gateBtn.dataset.bound) {
      gateBtn.dataset.bound = '1';
      gateBtn.addEventListener('click', function () {
        triggerNativeInstall(noteEl, function (choice) {
          if (choice && choice.outcome === 'accepted' && noteEl) {
            noteEl.hidden = false;
            noteEl.textContent = 'Nocturne is installing. Open it from your home screen once ready.';
          }
        });
      });
    }

    if (continueBtn && !continueBtn.dataset.bound) {
      continueBtn.dataset.bound = '1';
      continueBtn.addEventListener('click', function () {
        gate.hidden = true;
        gate.setAttribute('aria-hidden', 'true');
        if (typeof onContinueToLogin === 'function') onContinueToLogin();
      });
    }
  }

  function initInstallFlow() {
    var installBtn = $('pwa-install-btn');
    var dismissBtn = $('pwa-install-dismiss');
    var noteEl = $('pwa-install-note');

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        _deferredPrompt = e;
        maybeShowInstallPopup();
      });

      window.addEventListener('appinstalled', function () {
        _deferredPrompt = null;
        try {
          localStorage.setItem(INSTALLED_KEY, '1');
          // Mark fresh install ONLY from browser install flow, never inside an existing standalone PWA
          if (!isStandalonePwa()) {
            localStorage.setItem(FRESH_INSTALL_KEY, '1');
          }
        } catch (e) {}
        hideInstallPopup();
      });
    }

    if (installBtn) {
      installBtn.addEventListener('click', function () {
        var dedicated = getDedicatedOrigin();
        if (dedicated && typeof location !== 'undefined' && location.origin !== dedicated) {
          window.open(dedicated + '/?install=1', '_blank', 'noopener');
          hideInstallPopup();
          return;
        }
        triggerNativeInstall(noteEl, function () {
          hideInstallPopup();
        });
      });
    }

    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
        hideInstallPopup();
      });
    }
  }

  /* ── Controlled Service Worker Update Flow (PWA-Only) ───────────────── */
  function hideUpdatePopup() {
    var popup = $('pwa-update-popup');
    if (popup) popup.hidden = true;
  }

  function showUpdatePopup(worker) {
    if (!worker) return;
    _waitingWorker = worker;

    // Strictly for the installed standalone PWA — never show on the regular website
    if (!isStandalonePwa()) return;
    if (_updateDeferredThisLaunch) return;

    attachPlaybackEndListeners();

    if (hasActiveDownload()) {
      setTimeout(function () {
        if (_waitingWorker) showUpdatePopup(_waitingWorker);
      }, 3000);
      return;
    }
    if (isMediaPlaying()) {
      return;
    }

    var popup = $('pwa-update-popup');
    var noteEl = $('pwa-update-note');
    if (noteEl) noteEl.hidden = true;
    if (popup) popup.hidden = false;
  }

  function initUpdateFlow() {
    var updateNowBtn = $('pwa-update-now-btn');
    var laterBtn = $('pwa-update-later-btn');
    var noteEl = $('pwa-update-note');

    if (typeof window === 'undefined' || window.isSecureContext === false) return;
    if (!('serviceWorker' in navigator)) return;

    if (isStandalonePwa()) {
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (_reloadTriggered) return;
        _reloadTriggered = true;
        window.location.reload();
      });
    }

    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      _registration = reg;

      if (isStandalonePwa()) {
        if (reg.waiting && navigator.serviceWorker.controller) {
          showUpdatePopup(reg.waiting);
        }

        // Proactively check for updates deployed while the PWA was closed
        reg.update().catch(function () {});

        reg.addEventListener('updatefound', function () {
          var newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', function () {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdatePopup(newWorker);
            }
          });
        });
      }
    }).catch(function (err) {
      console.warn('[Nocturne] Service worker registration failed:', err);
    });

    if (!isStandalonePwa()) return;

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && _registration) {
        _registration.update().catch(function () {});
        if (_registration.waiting && navigator.serviceWorker.controller) {
          showUpdatePopup(_registration.waiting);
        }
      }
    });

    if (updateNowBtn) {
      updateNowBtn.addEventListener('click', function () {
        if (hasActiveDownload()) {
          if (noteEl) {
            noteEl.hidden = false;
            noteEl.textContent = 'A video download is in progress. Please let it finish or cancel it first, then tap Update Now.';
          }
          return;
        }
        if (isMediaPlaying()) {
          if (noteEl) {
            noteEl.hidden = false;
            noteEl.textContent = 'Audio or video is currently playing. Pause or finish playback first, then tap Update Now.';
          }
          return;
        }
        var target = (_registration && _registration.waiting) || _waitingWorker;
        if (!target) {
          hideUpdatePopup();
          return;
        }
        updateNowBtn.disabled = true;
        updateNowBtn.textContent = 'Updating...';
        target.postMessage({ type: 'SKIP_WAITING' });
      });
    }

    if (laterBtn) {
      laterBtn.addEventListener('click', function () {
        // Deferred in memory for this launch only; reappears on every fresh PWA launch while pending
        _updateDeferredThisLaunch = true;
        hideUpdatePopup();
      });
    }
  }

  function observeDashboardVisibility() {
    var site = document.querySelector('.site');
    if (!site || typeof MutationObserver !== 'function') return;

    var observer = new MutationObserver(function () {
      if (isDashboardVisible()) {
        setTimeout(function () {
          maybeShowInstallPopup();
          if (isStandalonePwa() && _waitingWorker) showUpdatePopup(_waitingWorker);
        }, 650);
      }
    });
    observer.observe(site, { attributes: true, attributeFilter: ['class'] });
  }

  function init() {
    initInstallFlow();
    initUpdateFlow();
    observeDashboardVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  root.NocturnePwaManager = {
    isStandalone: isStandalonePwa,
    isPwaContext: isPwaContext,
    isPreLoginInstallMode: isPreLoginInstallMode,
    consumeFreshInstallFlag: consumeFreshInstallFlag,
    showPreLoginInstallGate: showPreLoginInstallGate,
    checkInstallPrompt: maybeShowInstallPopup
  };

})(typeof self !== 'undefined' ? self : this);
