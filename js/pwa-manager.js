/**
 * NOCTURNE — PWA Install Prompt & Controlled Update Manager
 *
 * - Captures `beforeinstallprompt` and shows a Midnight Romance install prompt
 *   on the dashboard when running in Chrome (never inside standalone PWA).
 * - Monitors Service Worker updates safely without interrupting active sessions,
 *   downloads, or media playback, and reloads once after user clicks "Update Now".
 */

(function (root) {
  'use strict';

  var DISMISS_KEY = 'nocturne_pwa_install_dismissed_at';
  var INSTALLED_KEY = 'nocturne_pwa_installed';
  var DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
  var UPDATE_LATER_MS = 30 * 60 * 1000; // 30 minutes

  var _deferredPrompt = null;
  var _registration = null;
  var _waitingWorker = null;
  var _updateDeferredUntil = 0;
  var _reloadTriggered = false;

  function $(id) { return document.getElementById(id); }

  function isStandalonePwa() {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
    return false;
  }

  function isDashboardVisible() {
    var site = document.querySelector('.site');
    return Boolean(site && site.classList.contains('is-visible'));
  }

  function getDedicatedOrigin() {
    var cfg = root.NocturneConfig || {};
    var pwa = cfg.pwa || {};
    return typeof pwa.dedicatedOrigin === 'string' ? pwa.dedicatedOrigin.trim().replace(/\/+$/, '') : '';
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

  var _playbackListenersAttached = false;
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

  /* ── Install Popup ──────────────────────────────────────────────────── */
  function hideInstallPopup() {
    var popup = $('pwa-install-popup');
    if (popup) popup.hidden = true;
  }

  function maybeShowInstallPopup() {
    var popup = $('pwa-install-popup');
    if (!popup) return;
    if (isStandalonePwa() || !isDashboardVisible() || wasRecentlyDismissed()) return;

    var dedicated = getDedicatedOrigin();
    var hasNativePrompt = Boolean(_deferredPrompt);
    var isCrossOriginInstall = Boolean(dedicated && typeof location !== 'undefined' && location.origin !== dedicated);

    // Show if native prompt is ready, or dedicated PWA origin is configured, or on mobile/desktop browser fallback
    if (hasNativePrompt || isCrossOriginInstall || (typeof window !== 'undefined' && 'serviceWorker' in navigator)) {
      popup.hidden = false;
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
        try { localStorage.setItem(INSTALLED_KEY, '1'); } catch (e) {}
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
              hideInstallPopup();
            }).catch(hideInstallPopup);
          } else {
            hideInstallPopup();
          }
          return;
        }

        // Honest browser fallback when beforeinstallprompt is unavailable (e.g. iOS Safari / Firefox)
        if (noteEl) {
          noteEl.hidden = false;
          noteEl.textContent = "Tap your browser's Share or Menu icon, then choose 'Add to Home Screen' or 'Install app'.";
        }
      });
    }

    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
        hideInstallPopup();
      });
    }
  }

  /* ── Controlled Service Worker Update Flow ──────────────────────────── */
  function hideUpdatePopup() {
    var popup = $('pwa-update-popup');
    if (popup) popup.hidden = true;
  }

  function showUpdatePopup(worker) {
    if (!worker) return;
    _waitingWorker = worker;
    attachPlaybackEndListeners();

    if (Date.now() < _updateDeferredUntil) return;
    if (!isDashboardVisible()) return;
    if (hasActiveDownload()) {
      // Wait cleanly until active download finishes before prompting
      setTimeout(function () {
        if (_waitingWorker) showUpdatePopup(_waitingWorker);
      }, 3000);
      return;
    }
    if (isMediaPlaying()) {
      // Defer prompting while audio or video is actively playing; re-checked on pause/ended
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

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (_reloadTriggered) return;
      _reloadTriggered = true;
      window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      _registration = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        showUpdatePopup(reg.waiting);
      }

      reg.addEventListener('updatefound', function () {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdatePopup(newWorker);
          }
        });
      });
    }).catch(function (err) {
      console.warn('[Nocturne] Service worker registration failed:', err);
    });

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
        _updateDeferredUntil = Date.now() + UPDATE_LATER_MS;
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
          if (_waitingWorker) showUpdatePopup(_waitingWorker);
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
    checkInstallPrompt: maybeShowInstallPopup
  };

})(typeof self !== 'undefined' ? self : this);
