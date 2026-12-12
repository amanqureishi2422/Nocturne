/**
 * NOCTURNE — Main Application Controller
 * 
 * Coordinates:
 * - Landing page entrance transition & mobile note
 * - Mood accordion expansion & selection state
 * - Video placeholder 16:9 frame and future HTML5 video player swapping
 * - Interactive collection cards (Songs, Voice Notes, Sleep)
 * - Navigation and active section spy
 * - Toast notification messaging
 * - Full accessibility and prefers-reduced-motion compliance
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./tracking.js'));
  } else {
    root.NocturneApp = factory(root.NocturneConfig, root.NocturneTracking);
  }
})(typeof self !== 'undefined' ? self : this, function (config, tracking) {
  'use strict';

  const cfg = config || (typeof window !== 'undefined' && window.NocturneConfig) || {};
  const tracker = tracking || (typeof window !== 'undefined' && window.NocturneTracking) || {
    trackLandingEntry: function () {},
    trackStepInside: function () {},
    trackMoodSelected: function () {},
    trackSongInteraction: function () {},
    trackVoiceNoteInteraction: function () {},
    trackSleepInteraction: function () {}
  };

  // State management
  let reduceMotion = false;
  let toastTimer = null;

  /**
   * Initialize reduced motion preference listener
   */
  function initMotionPreference() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotion = mediaQuery.matches;

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', (e) => {
        reduceMotion = e.matches;
      });
    }
  }

  /**
   * Display accessible toast message
   */
  function showToast(messageText, duration) {
    duration = duration || 3200;
    const toast = document.getElementById('toast');
    if (!toast) return;

    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    toast.textContent = messageText;
    toast.classList.add('show');

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      toastTimer = null;
    }, duration);
  }

  /**
   * Setup Password-Protected Authentication / Entry Gate
   */
  function initAuthGate() {
    const emailGate = document.getElementById('email-gate');
    const emailStep = document.getElementById('email-step');
    const otpStep = document.getElementById('otp-step');
    const emailForm = document.getElementById('email-form');
    const emailInput = document.getElementById('email-input');
    const emailSubmit = document.getElementById('email-submit');
    const otpForm = document.getElementById('otp-form');
    const otpInput = document.getElementById('otp-input');
    const otpSubmit = document.getElementById('otp-submit');
    const otpTargetEmail = document.getElementById('otp-target-email');
    const otpResendBtn = document.getElementById('otp-resend-btn');
    const otpChangeEmailBtn = document.getElementById('otp-change-email-btn');
    const emailError = document.getElementById('email-error');
    const emailInfo = document.getElementById('email-info');

    const authGate = document.getElementById('auth-gate');
    const authForm = document.getElementById('auth-form');
    const authInput = document.getElementById('auth-input');
    const authSubmit = document.getElementById('auth-submit');
    const authError = document.getElementById('auth-error');
    const authHint = document.getElementById('auth-hint');
    const landing = document.getElementById('landing');
    const dashboard = document.querySelector('.site');
    const landingNotice = document.getElementById('landing-notice');
    const landingNoticeDismiss = document.getElementById('landing-notice-dismiss');
    const offlineGate = document.getElementById('offline-gate');
    const offlineRetryBtn = document.getElementById('offline-retry-btn');
    const offlineAuth = typeof window !== 'undefined' ? window.NocturneOfflineAuth : null;
    const pwaManager = typeof window !== 'undefined' ? window.NocturnePwaManager : null;
    let landingNoticeShown = false;
    let offlineRetryPending = false;

    function getJsonHeaders() {
      return { 'Content-Type': 'application/json' };
    }

    function getTimezone() {
      if (tracker && typeof tracker.getTimezone === 'function') {
        return tracker.getTimezone();
      }
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      } catch (e) {
        return 'Asia/Kolkata';
      }
    }

    function showLandingNotice() {
      if (landingNoticeShown || !landingNotice) return;
      landingNoticeShown = true;
      landingNotice.hidden = false;
      landingNotice.classList.remove('is-leaving');
      requestAnimationFrame(() => {
        landingNotice.classList.add('is-visible');
      });
    }

    if (landingNotice && landingNoticeDismiss) {
      landingNoticeDismiss.addEventListener('click', () => {
        landingNotice.classList.remove('is-visible');
        landingNotice.classList.add('is-leaving');
        const hideDelay = reduceMotion ? 0 : 450;
        setTimeout(() => {
          landingNotice.hidden = true;
          landingNotice.classList.remove('is-leaving');
        }, hideDelay);
      });
    }

    if (!authGate || !authForm || !authInput) {
      if (landing) {
        landing.hidden = false;
        landing.removeAttribute('aria-hidden');
      }
      return;
    }

    const HINT_DELAY_MS = 2400;
    let hintTimer = null;
    let hintRevealed = false;
    let isUnlocked = false;
    let isPasswordPending = false;
    let isEmailPending = false;
    let isOtpPending = false;
    let pendingEmail = '';
    let resendTimer = null;
    let resendRemaining = 0;

    function clearPendingHintTimer() {
      if (hintTimer) {
        clearTimeout(hintTimer);
        hintTimer = null;
      }
    }

    function showErrorMessage(text) {
      if (!authError) return;
      authError.hidden = false;
      authError.textContent = text;
      authError.style.animation = 'none';
      void authError.offsetWidth;
      authError.style.animation = '';
      authInput.classList.add('has-error');
    }

    function hideErrorMessage() {
      if (authError) {
        authError.hidden = true;
        authError.textContent = '';
      }
      authInput.classList.remove('has-error');
    }

    function showEmailError(text) {
      if (!emailError) return;
      emailError.hidden = false;
      emailError.textContent = text;
      emailError.style.animation = 'none';
      void emailError.offsetWidth;
      emailError.style.animation = '';
      if (emailInfo) emailInfo.hidden = true;
    }

    function hideEmailFeedback() {
      if (emailError) {
        emailError.hidden = true;
        emailError.textContent = '';
      }
      if (emailInfo) {
        emailInfo.hidden = true;
        emailInfo.textContent = '';
      }
      if (emailInput) emailInput.classList.remove('has-error');
      if (otpInput) otpInput.classList.remove('has-error');
    }

    function showEmailInfo(text) {
      if (!emailInfo) return;
      if (emailError) emailError.hidden = true;
      emailInfo.hidden = false;
      emailInfo.textContent = text;
    }

    function stopResendCountdown() {
      if (resendTimer) {
        clearInterval(resendTimer);
        resendTimer = null;
      }
      resendRemaining = 0;
      if (otpResendBtn) {
        otpResendBtn.disabled = false;
        otpResendBtn.textContent = 'Resend code';
      }
    }

    function startResendCountdown(seconds) {
      stopResendCountdown();
      resendRemaining = Math.max(0, Number(seconds) || 60);
      if (!otpResendBtn || resendRemaining <= 0) return;

      const updateLabel = () => {
        if (resendRemaining <= 0) {
          stopResendCountdown();
          return;
        }
        otpResendBtn.disabled = true;
        otpResendBtn.textContent = `Resend in ${resendRemaining}s`;
      };

      updateLabel();
      resendTimer = setInterval(() => {
        resendRemaining -= 1;
        updateLabel();
      }, 1000);
    }

    function hideOfflineGateScreen() {
      if (offlineGate) {
        offlineGate.hidden = true;
        offlineGate.setAttribute('aria-hidden', 'true');
      }
    }

    function showOfflineGateScreen() {
      stopResendCountdown();
      hideEmailFeedback();
      if (emailGate) {
        emailGate.hidden = true;
        emailGate.setAttribute('aria-hidden', 'true');
      }
      if (authGate) {
        authGate.hidden = true;
        authGate.setAttribute('aria-hidden', 'true');
      }
      if (offlineGate) {
        offlineGate.hidden = false;
        offlineGate.removeAttribute('aria-hidden');
      }
    }

    function showEmailGateScreen() {
      hideOfflineGateScreen();
      stopResendCountdown();
      hideEmailFeedback();
      if (authGate) {
        authGate.hidden = true;
        authGate.setAttribute('aria-hidden', 'true');
      }
      if (emailGate) {
        emailGate.hidden = false;
        emailGate.removeAttribute('aria-hidden');
        emailGate.classList.remove('is-unlocking');
      }
      if (emailStep) emailStep.hidden = false;
      if (otpStep) otpStep.hidden = true;
      if (emailInput) {
        emailInput.disabled = false;
        emailInput.focus();
      }
    }

    function showPasswordGateScreen() {
      hideOfflineGateScreen();
      if (emailGate) {
        emailGate.hidden = true;
        emailGate.setAttribute('aria-hidden', 'true');
      }
      authGate.hidden = false;
      authGate.removeAttribute('aria-hidden');
      authGate.classList.remove('is-unlocking');
      authInput.disabled = false;
      authInput.value = '';
      if (authSubmit) {
        authSubmit.disabled = false;
        const label = authSubmit.querySelector('span:first-child');
        if (label) label.textContent = 'Unlock';
      }
      setTimeout(() => {
        try { authInput.focus(); } catch (e) {}
      }, 60);
    }

    function openWebsiteDirectlyForOwner() {
      isUnlocked = true;
      clearPendingHintTimer();
      stopResendCountdown();

      if (emailGate) {
        emailGate.hidden = true;
        emailGate.setAttribute('aria-hidden', 'true');
      }
      if (authGate) {
        authGate.hidden = true;
        authGate.setAttribute('aria-hidden', 'true');
      }
      if (landing) {
        landing.hidden = true;
        landing.setAttribute('aria-hidden', 'true');
      }
      if (dashboard) {
        dashboard.classList.add('is-visible');
        dashboard.removeAttribute('aria-hidden');
      }
    }

    function attachOnlineRevalidation() {
      if (onlineRevalidationAttached || typeof window === 'undefined') return;
      onlineRevalidationAttached = true;
      window.addEventListener('online', () => {
        fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
          .then((res) => {
            if (!res.ok) throw new Error('Revalidation failed');
            return res.json();
          })
          .then((session) => {
            if (offlineAuth) offlineAuth.setOfflineMode(false);
            if (!session || !session.authenticated) {
              if (offlineAuth) offlineAuth.clearTicket();
              isUnlocked = false;
              if (dashboard) {
                dashboard.classList.remove('is-visible');
                dashboard.setAttribute('aria-hidden', 'true');
              }
              showEmailGateScreen();
              showEmailError('Your session expired. Please verify your email again.');
            } else if (session.offlineTicket && offlineAuth) {
              offlineAuth.saveTicket(session.offlineTicket);
            }
          })
          .catch(() => {});
      });
    }

    function openWebsiteForOfflineAccess() {
      if (offlineAuth) offlineAuth.setOfflineMode(true);
      openWebsiteDirectlyForOwner();
      attachOnlineRevalidation();
    }

    function revealSpecialHint() {
      if (isUnlocked || !authHint) return;
      hintRevealed = true;
      authHint.hidden = false;
      authHint.classList.remove('is-visible');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          authHint.classList.add('is-visible');
        });
      });
    }

    function unlockWebsite() {
      if (isUnlocked) return;
      isUnlocked = true;
      clearPendingHintTimer();
      hideErrorMessage();
      if (authHint && !hintRevealed) {
        authHint.hidden = true;
      }

      authInput.blur();
      authInput.disabled = true;
      if (authSubmit) {
        authSubmit.disabled = true;
        const label = authSubmit.querySelector('span:first-child');
        if (label) label.textContent = 'Opening';
      }

      if (landing) {
        landing.hidden = false;
        landing.removeAttribute('aria-hidden');
      }

      authGate.classList.add('is-unlocking');

      const unlockDelay = reduceMotion ? 0 : 850;
      setTimeout(() => {
        authGate.hidden = true;
        authGate.setAttribute('aria-hidden', 'true');
        showLandingNotice();
      }, unlockDelay);
    }

    function setButtonLoading(btn, isLoading, loadingText, defaultText) {
      if (!btn) return;
      btn.disabled = isLoading;
      const label = btn.querySelector('span:first-child');
      if (label) label.textContent = isLoading ? loadingText : defaultText;
    }

    async function sendOtpRequest(targetEmail, triggerButton, defaultBtnLabel) {
      if (isEmailPending) return;
      isEmailPending = true;
      hideEmailFeedback();
      setButtonLoading(triggerButton, true, 'Sending...', defaultBtnLabel);

      try {
        const res = await fetch('/api/otp/send', {
          method: 'POST',
          credentials: 'same-origin',
          headers: getJsonHeaders(),
          body: JSON.stringify({ email: targetEmail })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.ownerBypass) {
          // Owner code bypasses email OTP only — always proceed to password gate
          stopResendCountdown();
          if (emailGate) {
            emailGate.classList.add('is-unlocking');
            const transitionDelay = reduceMotion ? 0 : 420;
            setTimeout(() => {
              showPasswordGateScreen();
            }, transitionDelay);
          } else {
            showPasswordGateScreen();
          }
          return;
        }

        if (!res.ok) {
          showEmailError(data.error || 'Could not send verification code.');
          if (emailInput && emailStep && !emailStep.hidden) {
            emailInput.classList.add('has-error');
          }
          if (data.retryAfterSeconds) {
            startResendCountdown(data.retryAfterSeconds);
          }
          return;
        }

        pendingEmail = data.email || targetEmail.toLowerCase();
        if (otpTargetEmail) otpTargetEmail.textContent = pendingEmail;
        if (emailStep) emailStep.hidden = true;
        if (otpStep) otpStep.hidden = false;
        if (otpInput) {
          otpInput.value = '';
          setTimeout(() => {
            try { otpInput.focus(); } catch (e) {}
          }, 50);
        }
        startResendCountdown(data.cooldownSeconds || 60);
        showEmailInfo('A 6-digit code has been sent. It expires in 5 minutes.');
      } catch (err) {
        showEmailError('Network error while sending code. Please check your connection.');
      } finally {
        isEmailPending = false;
        setButtonLoading(triggerButton, false, 'Sending...', defaultBtnLabel);
      }
    }

    if (emailForm && emailInput) {
      emailInput.addEventListener('input', hideEmailFeedback);
      emailForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = emailInput.value.trim();
        if (!raw) {
          showEmailError('Please enter your email address.');
          emailInput.classList.add('has-error');
          return;
        }
        sendOtpRequest(raw, emailSubmit, 'Continue');
      });
    }

    if (otpForm && otpInput) {
      otpInput.addEventListener('input', hideEmailFeedback);
      otpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isOtpPending) return;

        const code = otpInput.value.trim();
        if (!/^\d{6}$/.test(code)) {
          showEmailError('Please enter the 6-digit verification code.');
          otpInput.classList.add('has-error');
          return;
        }

        isOtpPending = true;
        hideEmailFeedback();
        setButtonLoading(otpSubmit, true, 'Verifying...', 'Verify');

        try {
          const res = await fetch('/api/otp/verify', {
            method: 'POST',
            credentials: 'same-origin',
            headers: getJsonHeaders(),
            body: JSON.stringify({
              email: pendingEmail,
              otp: code,
              timezone: getTimezone()
            })
          });
          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            showEmailError(data.error || 'Invalid verification code.');
            otpInput.classList.add('has-error');
            return;
          }

          stopResendCountdown();
          if (emailGate) {
            emailGate.classList.add('is-unlocking');
            const transitionDelay = reduceMotion ? 0 : 420;
            setTimeout(() => {
              showPasswordGateScreen();
            }, transitionDelay);
          } else {
            showPasswordGateScreen();
          }
        } catch (err) {
          showEmailError('Network error while verifying code. Please try again.');
        } finally {
          isOtpPending = false;
          setButtonLoading(otpSubmit, false, 'Verifying...', 'Verify');
        }
      });
    }

    if (otpResendBtn) {
      otpResendBtn.addEventListener('click', () => {
        if (!pendingEmail || resendRemaining > 0) return;
        sendOtpRequest(pendingEmail, otpResendBtn, 'Resend code');
      });
    }

    if (otpChangeEmailBtn) {
      otpChangeEmailBtn.addEventListener('click', () => {
        stopResendCountdown();
        hideEmailFeedback();
        if (otpStep) otpStep.hidden = true;
        if (emailStep) emailStep.hidden = false;
        if (emailInput) emailInput.focus();
      });
    }

    authInput.addEventListener('input', () => {
      authInput.classList.remove('has-error');
    });

    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isUnlocked || isPasswordPending) return;

      const entered = authInput.value.trim();
      if (!entered) {
        showErrorMessage("That doesn't seem right.");
        return;
      }

      isPasswordPending = true;
      setButtonLoading(authSubmit, true, 'Checking...', 'Unlock');

      try {
        const res = await fetch('/api/auth/password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: getJsonHeaders(),
          body: JSON.stringify({
            password: entered,
            timezone: getTimezone()
          })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok) {
          if (data.offlineTicket && offlineAuth) {
            offlineAuth.saveTicket(data.offlineTicket);
          }
          unlockWebsite();
          return;
        }

        if (res.status === 401 && data.requiresEmailVerification) {
          showEmailGateScreen();
          showEmailError('Your verification session expired. Please verify your email again.');
          return;
        }

        clearPendingHintTimer();
        showErrorMessage(data.error || "That doesn't seem right.");
        authInput.value = '';

        if (data.specialHint && !hintRevealed) {
          hintTimer = setTimeout(() => {
            hintTimer = null;
            revealSpecialHint();
          }, HINT_DELAY_MS);
        } else if (!hintRevealed && authHint) {
          authHint.hidden = true;
          authHint.classList.remove('is-visible');
        }
      } catch (err) {
        showErrorMessage('Connection error. Please try again.');
      } finally {
        isPasswordPending = false;
        if (!isUnlocked) {
          setButtonLoading(authSubmit, false, 'Checking...', 'Unlock');
        }
      }
    });

    function checkStartupSession() {
      if (offlineRetryPending) return;
      offlineRetryPending = true;
      let serverResponded = false;

      fetch('/api/session', {
        credentials: 'same-origin',
        cache: 'no-store'
      })
        .then((res) => {
          serverResponded = true;
          if (!res.ok) throw new Error('Session check returned ' + res.status);
          return res.json();
        })
        .then((session) => {
          if (offlineAuth) offlineAuth.setOfflineMode(false);
          if (session && session.skipEmail) {
            // Password gate is ALWAYS required on every fresh launch
            showPasswordGateScreen();
          } else {
            if (offlineAuth) offlineAuth.clearTicket();
            showEmailGateScreen();
          }
        })
        .catch(() => {
          if (serverResponded) {
            showEmailGateScreen();
            return;
          }
          // Fresh launch without internet -> show dedicated You're Offline notice (never skip password)
          showOfflineGateScreen();
        })
        .finally(() => {
          offlineRetryPending = false;
        });
    }

    function startAuthStartup() {
      const isFreshInstall = Boolean(
        pwaManager &&
        typeof pwaManager.isStandalone === 'function' &&
        pwaManager.isStandalone() &&
        typeof pwaManager.consumeFreshInstallFlag === 'function' &&
        pwaManager.consumeFreshInstallFlag()
      );

      if (isFreshInstall) {
        fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' })
          .catch(() => {})
          .finally(() => checkStartupSession());
        return;
      }

      checkStartupSession();
    }

    if (offlineRetryBtn) {
      offlineRetryBtn.addEventListener('click', () => {
        checkStartupSession();
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (offlineGate && !offlineGate.hidden && !isUnlocked) {
          checkStartupSession();
        }
      });

      window.addEventListener('pageshow', (e) => {
        if (e.persisted && !isUnlocked) {
          if (dashboard) {
            dashboard.classList.remove('is-visible');
            dashboard.setAttribute('aria-hidden', 'true');
          }
          checkStartupSession();
        }
      });
    }

    if (
      pwaManager &&
      typeof pwaManager.isPreLoginInstallMode === 'function' &&
      pwaManager.isPreLoginInstallMode()
    ) {
      pwaManager.showPreLoginInstallGate(startAuthStartup);
    } else {
      startAuthStartup();
    }
  }

  /**
   * Setup Landing Page & Entrance Transition
   */
  function initLanding() {
    const landing = document.getElementById('landing');
    const dashboard = document.querySelector('.site');
    const enterButton = document.getElementById('landing-enter');

    if (!landing || !enterButton || !dashboard) return;

    enterButton.addEventListener('click', () => {
      enterButton.disabled = true;
      const textSpan = enterButton.querySelector('span:first-child');
      if (textSpan) textSpan.textContent = 'One moment';

      // Track step inside in the background
      tracker.trackStepInside();

      // Trigger transition
      landing.classList.add('leaving');

      const transitionDelay = reduceMotion ? 0 : 420;
      setTimeout(() => {
        landing.hidden = true;
        landing.setAttribute('aria-hidden', 'true');
        dashboard.classList.add('is-visible');
        dashboard.removeAttribute('aria-hidden');

        window.scrollTo({
          top: 0,
          behavior: reduceMotion ? 'auto' : 'smooth'
        });
      }, transitionDelay);
    });
  }

  /**
   * Setup Mood Section, Accordion, Cards, and Matching Video Placeholder
   */
  function initMoodSection() {
    const moodEntry = document.getElementById('mood-entry');
    const moodOptions = document.getElementById('mood-options');
    const moodEntryLabel = document.getElementById('mood-entry-label');
    const note = document.getElementById('mood-note');
    const message = document.getElementById('mood-message');
    const mediaContainer = document.getElementById('mood-media-container');
    const mediaTitle = document.getElementById('media-title');
    const mediaSubtitle = document.getElementById('media-subtitle');
    const placeholderHeading = document.getElementById('placeholder-heading');
    const placeholderText = document.getElementById('placeholder-text');
    const placeholderContent = document.getElementById('placeholder-content');
    const videoFrame = document.getElementById('video-frame');
    const nativeVideo = document.getElementById('mood-video');
    const videoSource = document.getElementById('video-source');
    const downloadGate = document.getElementById('video-download-gate');
    const dlBadge = document.getElementById('video-dl-badge');
    const dlFilename = document.getElementById('video-dl-filename');
    const dlStatus = document.getElementById('video-dl-status');
    const dlProgressWrap = document.getElementById('video-dl-progress-wrap');
    const dlSize = document.getElementById('video-dl-size');
    const dlPercent = document.getElementById('video-dl-percent');
    const dlTrack = document.getElementById('video-dl-track');
    const dlFill = document.getElementById('video-dl-fill');
    const dlSpeed = document.getElementById('video-dl-speed');
    const dlError = document.getElementById('video-dl-error');
    const dlBtn = document.getElementById('video-dl-btn');
    const dlPlayBtn = document.getElementById('video-dl-play-btn');
    const dlCancelBtn = document.getElementById('video-dl-cancel-btn');
    const dlRemoveBtn = document.getElementById('video-dl-remove-btn');
    const videoCache = typeof window !== 'undefined' ? window.NocturneVideoCache : null;

    let activeMoodContext = null;
    let activeObjectUrl = null;
    let selectionToken = 0;

    if (!moodEntry || !moodOptions) return;

    function revokeActiveObjectUrl() {
      if (activeObjectUrl) {
        try { URL.revokeObjectURL(activeObjectUrl); } catch (e) {}
        activeObjectUrl = null;
      }
    }

    function resetNativeVideo() {
      if (nativeVideo) {
        nativeVideo.pause();
        nativeVideo.hidden = true;
      }
      if (videoSource) {
        videoSource.setAttribute('src', '');
      }
      revokeActiveObjectUrl();
    }

    function setDownloadUIState(state, info) {
      if (!downloadGate) return;
      const fileName = (info && info.fileName) || (activeMoodContext && activeMoodContext.fileName) || 'video.mp4';
      if (dlFilename) dlFilename.textContent = fileName;

      if (dlError) {
        dlError.hidden = !(info && info.error);
        dlError.textContent = (info && info.error) || '';
      }

      if (state === 'ready-to-download') {
        if (dlBadge) {
          dlBadge.textContent = 'OFFLINE VIDEO';
          dlBadge.classList.remove('is-downloaded');
        }
        if (dlStatus) dlStatus.textContent = (info && info.statusText) || 'Download to watch offline.';
        if (dlProgressWrap) dlProgressWrap.hidden = true;
        if (dlBtn) {
          dlBtn.hidden = false;
          dlBtn.textContent = info && info.retry ? 'Retry Download' : 'Download Video';
        }
        if (dlPlayBtn) dlPlayBtn.hidden = true;
        if (dlCancelBtn) dlCancelBtn.hidden = true;
        if (dlRemoveBtn) dlRemoveBtn.hidden = true;
      } else if (state === 'downloading') {
        if (dlBadge) {
          dlBadge.textContent = 'DOWNLOADING';
          dlBadge.classList.remove('is-downloaded');
        }
        if (dlStatus) dlStatus.textContent = 'Downloading ' + fileName;
        if (dlProgressWrap) dlProgressWrap.hidden = false;
        if (dlBtn) dlBtn.hidden = true;
        if (dlPlayBtn) dlPlayBtn.hidden = true;
        if (dlCancelBtn) dlCancelBtn.hidden = false;
        if (dlRemoveBtn) dlRemoveBtn.hidden = true;
        updateDownloadProgressUI(info || {});
      } else if (state === 'unavailable') {
        if (dlBadge) {
          dlBadge.textContent = (info && info.badge) || 'UNAVAILABLE';
          dlBadge.classList.remove('is-downloaded');
        }
        if (dlStatus) dlStatus.textContent = (info && info.statusText) || 'Offline saving is unavailable.';
        if (dlProgressWrap) dlProgressWrap.hidden = true;
        if (dlBtn) dlBtn.hidden = true;
        if (dlPlayBtn) dlPlayBtn.hidden = true;
        if (dlCancelBtn) dlCancelBtn.hidden = true;
        if (dlRemoveBtn) dlRemoveBtn.hidden = true;
      } else if (state === 'downloaded') {
        if (dlBadge) {
          dlBadge.textContent = 'DOWNLOADED';
          dlBadge.classList.add('is-downloaded');
        }
        const sizeLabel = info && info.size && videoCache ? ' · ' + videoCache.formatBytes(info.size) : '';
        if (dlStatus) dlStatus.textContent = 'Saved on this device' + sizeLabel;
        if (dlProgressWrap) dlProgressWrap.hidden = true;
        if (dlBtn) dlBtn.hidden = true;
        if (dlPlayBtn) dlPlayBtn.hidden = false;
        if (dlCancelBtn) dlCancelBtn.hidden = true;
        if (dlRemoveBtn) dlRemoveBtn.hidden = false;
      }
    }

    function updateDownloadProgressUI(progress) {
      if (!videoCache) return;
      const received = Number(progress.receivedBytes) || 0;
      const total = Number(progress.totalBytes) || 0;
      const indeterminate = Boolean(progress.indeterminate) || total <= 0;

      if (dlSize) {
        dlSize.textContent = total > 0
          ? videoCache.formatBytes(received) + ' / ' + videoCache.formatBytes(total)
          : videoCache.formatBytes(received);
      }
      if (dlPercent) {
        dlPercent.textContent = indeterminate ? '' : (progress.percent || 0) + '%';
      }
      if (dlTrack) {
        dlTrack.classList.toggle('is-indeterminate', indeterminate);
        dlTrack.setAttribute('aria-valuenow', indeterminate ? '0' : String(progress.percent || 0));
      }
      if (dlFill) {
        dlFill.style.width = indeterminate ? '' : (progress.percent || 0) + '%';
      }
      if (dlSpeed) {
        dlSpeed.textContent = 'Speed: ' + videoCache.formatSpeed(progress.speedBytesPerSec || 0);
      }
    }

    function startActiveDownload(moodId, moodLabel, videoPath) {
      if (!videoCache) return;
      const fileName = videoCache.extractFileName(videoPath);
      setDownloadUIState('downloading', {
        fileName: fileName,
        receivedBytes: 0,
        totalBytes: 0,
        percent: 0,
        speedBytesPerSec: 0,
        indeterminate: true
      });
      setMoodStatusMessage(moodLabel, 'Downloading video for offline playback...');

      videoCache.downloadVideo({
        id: moodId,
        videoPath: videoPath,
        onProgress: (progress) => {
          if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
          updateDownloadProgressUI(progress);
        }
      }).then((verified) => {
        if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
        setDownloadUIState('downloaded', { fileName: verified.fileName, size: verified.size });
        setMoodStatusMessage(moodLabel, 'Downloaded and ready for offline playback.');
      }).catch((err) => {
        if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
        if (err && err.isCancelled) {
          setDownloadUIState('ready-to-download', {
            fileName: fileName,
            statusText: 'Download cancelled. Tap below to download when ready.'
          });
          setMoodStatusMessage(moodLabel, 'Download cancelled.');
        } else {
          setDownloadUIState('ready-to-download', {
            fileName: fileName,
            retry: true,
            statusText: 'Download could not be completed.',
            error: (err && err.message) || 'Download failed. Please try again.'
          });
          setMoodStatusMessage(moodLabel, 'Download failed. You can retry below.');
        }
      });
    }

    if (dlBtn) {
      dlBtn.addEventListener('click', () => {
        if (!activeMoodContext) return;
        startActiveDownload(activeMoodContext.moodId, activeMoodContext.moodLabel, activeMoodContext.videoPath);
      });
    }

    if (dlCancelBtn) {
      dlCancelBtn.addEventListener('click', () => {
        if (!activeMoodContext || !videoCache) return;
        videoCache.cancelDownload(activeMoodContext.moodId);
      });
    }

    if (dlPlayBtn) {
      dlPlayBtn.addEventListener('click', () => {
        if (!activeMoodContext || !videoCache || !nativeVideo || !videoSource) return;
        const ctx = activeMoodContext;
        videoCache.getPlayableUrl(ctx.moodId, ctx.videoPath).then((playable) => {
          if (!activeMoodContext || activeMoodContext.moodId !== ctx.moodId) {
            try { URL.revokeObjectURL(playable.objectUrl); } catch (e) {}
            return;
          }
          revokeActiveObjectUrl();
          activeObjectUrl = playable.objectUrl;
          videoSource.setAttribute('src', activeObjectUrl);
          nativeVideo.load();
          if (downloadGate) downloadGate.hidden = true;
          nativeVideo.hidden = false;
          setMoodStatusMessage(ctx.moodLabel, 'Playing from local storage.');

          const playPromise = nativeVideo.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((err) => {
              if (err && err.name === 'NotAllowedError') {
                setMoodStatusMessage(ctx.moodLabel, 'Tap play to begin.');
              }
            });
          }
        }).catch((err) => {
          resetNativeVideo();
          if (downloadGate) downloadGate.hidden = false;
          setDownloadUIState('ready-to-download', {
            fileName: ctx.fileName,
            retry: true,
            statusText: 'Saved video was unavailable.',
            error: (err && err.message) || 'Please download the video again.'
          });
          setMoodStatusMessage(ctx.moodLabel, 'Please download the video again.');
        });
      });
    }

    if (dlRemoveBtn) {
      dlRemoveBtn.addEventListener('click', () => {
        if (!activeMoodContext || !videoCache) return;
        const ctx = activeMoodContext;
        resetNativeVideo();
        videoCache.removeVideo(ctx.moodId, ctx.videoPath).then(() => {
          if (!activeMoodContext || activeMoodContext.moodId !== ctx.moodId) return;
          if (downloadGate) downloadGate.hidden = false;
          setDownloadUIState('ready-to-download', {
            fileName: ctx.fileName,
            statusText: 'Download to watch offline.'
          });
          setMoodStatusMessage(ctx.moodLabel, 'Removed from offline storage.');
        });
      });
    }

    if (nativeVideo) {
      nativeVideo.addEventListener('error', () => {
        if (!activeMoodContext || nativeVideo.hidden) return;
        const ctx = activeMoodContext;
        resetNativeVideo();
        if (downloadGate) downloadGate.hidden = false;
        setDownloadUIState('ready-to-download', {
          fileName: ctx.fileName,
          retry: true,
          statusText: 'Could not play cached video.',
          error: 'The saved video could not be played. Please download it again.'
        });
      });
    }

    function setMoodStatusMessage(label, statusText) {
      if (!note || !message) return;
      const strong = document.createElement('strong');
      strong.textContent = label + ' selected. ';
      message.replaceChildren(strong, document.createTextNode(statusText));
      note.classList.add('visible');
    }

    // Accordion Toggle
    moodEntry.addEventListener('click', () => {
      const isExpanded = moodEntry.getAttribute('aria-expanded') === 'true';
      const nextState = !isExpanded;

      moodEntry.setAttribute('aria-expanded', String(nextState));
      moodOptions.hidden = !nextState;
      moodOptions.classList.toggle('open', nextState);

      if (moodEntryLabel) {
        moodEntryLabel.textContent = nextState ? 'CHOOSE A FEELING' : 'EXPLORE YOUR MOOD';
      }

      if (!nextState && nativeVideo && !nativeVideo.paused) {
        nativeVideo.pause();
      }

      if (nextState) {
        setTimeout(() => {
          moodOptions.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'nearest'
          });
        }, 50);
      }
    });

    // Mood Cards Selection
    const moodCards = document.querySelectorAll('.mood-card');
    moodCards.forEach((card) => {
      card.addEventListener('click', () => {
        // Clear previous selections
        moodCards.forEach((c) => {
          c.classList.remove('selected');
          c.setAttribute('aria-pressed', 'false');
        });

        // Set active card state
        card.classList.add('selected');
        card.setAttribute('aria-pressed', 'true');

        const moodId = card.getAttribute('data-mood') || 'Peace';
        const moodData = (cfg.moods && cfg.moods[moodId]) || {
          label: moodId,
          hasVideo: false
        };
        const moodLabel = moodData.label || moodId;
        const hasPlayableVideo = Boolean(moodData.hasVideo && moodData.videoPath && nativeVideo && videoSource);

        // Update status banner
        setMoodStatusMessage(
          moodLabel,
          hasPlayableVideo
            ? 'Here is a quiet moment for you.'
            : 'This peaceful space is currently being prepared.'
        );

        // Update Media Area
        if (mediaContainer) {
          mediaContainer.hidden = false;

          if (videoFrame) {
            videoFrame.classList.toggle('is-portrait', moodData.aspectRatio === '9/16');
          }

          // Upper-right metadata area
          if (mediaTitle) mediaTitle.textContent = moodData.surah || '';
          if (mediaSubtitle) mediaSubtitle.textContent = moodData.ayat || '';

          // Canonical peaceful space placeholder content
          if (placeholderHeading) placeholderHeading.textContent = 'Your peaceful space';
          if (placeholderText) placeholderText.textContent = 'A little moment to pause, breathe and reconnect.';

          // Check if actual video file is provided
          if (hasPlayableVideo) {
            const token = ++selectionToken;
            const fileName = videoCache ? videoCache.extractFileName(moodData.videoPath) : 'video.mp4';
            activeMoodContext = {
              moodId: moodId,
              moodLabel: moodLabel,
              videoPath: moodData.videoPath,
              fileName: fileName
            };

            resetNativeVideo();
            if (placeholderContent) placeholderContent.hidden = true;
            if (downloadGate) downloadGate.hidden = false;

            const supportStatus = videoCache && videoCache.getSupportStatus
              ? videoCache.getSupportStatus()
              : { supported: Boolean(videoCache && videoCache.isSupported()), reason: 'unsupported-browser', message: 'Offline storage is unavailable in this browser.' };

            if (videoCache && supportStatus.supported) {
              const inProgress = videoCache.getActiveDownload(moodId);
              if (inProgress) {
                setDownloadUIState('downloading', inProgress.lastState);
                setMoodStatusMessage(moodLabel, 'Downloading video for offline playback...');
                inProgress.listeners.push((progress) => {
                  if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
                  updateDownloadProgressUI(progress);
                });
                inProgress.promise.then((verified) => {
                  if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
                  setDownloadUIState('downloaded', { fileName: verified.fileName, size: verified.size });
                  setMoodStatusMessage(moodLabel, 'Downloaded and ready for offline playback.');
                }).catch((err) => {
                  if (!activeMoodContext || activeMoodContext.moodId !== moodId) return;
                  setDownloadUIState('ready-to-download', {
                    fileName: fileName,
                    retry: !(err && err.isCancelled),
                    error: (err && err.isCancelled) ? '' : (err && err.message)
                  });
                });
              } else {
                setDownloadUIState('ready-to-download', {
                  fileName: fileName,
                  statusText: 'Checking offline availability...'
                });
                videoCache.verifyVideo(moodId, moodData.videoPath).then((status) => {
                  if (token !== selectionToken || !activeMoodContext || activeMoodContext.moodId !== moodId) return;
                  if (status.downloaded) {
                    setDownloadUIState('downloaded', { fileName: status.fileName, size: status.size });
                    setMoodStatusMessage(moodLabel, 'Downloaded and ready for offline playback.');
                  } else {
                    setDownloadUIState('ready-to-download', {
                      fileName: status.fileName,
                      statusText: status.reason === 'corrupted'
                        ? 'Previous download was incomplete. Please download again.'
                        : 'Download to watch offline.'
                    });
                    setMoodStatusMessage(moodLabel, 'Download this video to watch offline.');
                  }
                });
              }
            } else if (supportStatus.reason === 'insecure-context') {
              setDownloadUIState('unavailable', {
                fileName: fileName,
                badge: 'HTTPS REQUIRED',
                statusText: 'Offline saving is blocked over insecure HTTP.',
                error: supportStatus.message
              });
              setMoodStatusMessage(moodLabel, 'HTTPS is required for offline video saving.');
            } else {
              setDownloadUIState('unavailable', {
                fileName: fileName,
                badge: 'UNAVAILABLE',
                statusText: 'Offline storage is unavailable.',
                error: supportStatus.message || 'Offline storage is not supported in this browser.'
              });
              setMoodStatusMessage(moodLabel, 'Offline storage is unavailable in this browser.');
            }
          } else {
            // Keep central play indicator present but non-functional inside the exact same frame
            activeMoodContext = null;
            resetNativeVideo();
            if (downloadGate) downloadGate.hidden = true;
            if (placeholderContent) placeholderContent.hidden = false;
          }

          // Smoothly bring the media area into view
          setTimeout(() => {
            mediaContainer.scrollIntoView({
              behavior: reduceMotion ? 'auto' : 'smooth',
              block: 'nearest'
            });
          }, 80);
        }

        // Track mood selection event
        tracker.trackMoodSelected(moodId, moodData);
      });
    });

    // Scalable Offline Video Library & Sequential Bulk Download UI
    const libPanel = document.getElementById('video-library-panel');
    const libSummary = document.getElementById('video-library-summary');
    const libList = document.getElementById('video-catalog-list');
    const bulkAllBtn = document.getElementById('video-bulk-all-btn');
    const bulkSelectedBtn = document.getElementById('video-bulk-selected-btn');
    const bulkCancelBtn = document.getElementById('video-bulk-cancel-btn');
    const bulkOverall = document.getElementById('video-bulk-overall');
    const bulkOverallLabel = document.getElementById('video-bulk-overall-label');
    const bulkOverallPercent = document.getElementById('video-bulk-overall-percent');
    const bulkOverallFill = document.getElementById('video-bulk-overall-fill');

    if (libPanel && libList && videoCache && typeof videoCache.getCatalog === 'function') {
      const selectedIds = new Set();
      let catalogEntries = [];

      function updateBulkActionButtons() {
        const running = videoCache.isBulkDownloading();
        if (bulkCancelBtn) bulkCancelBtn.hidden = !running;
        if (bulkAllBtn) bulkAllBtn.disabled = running;
        if (bulkSelectedBtn) {
          bulkSelectedBtn.hidden = running || selectedIds.size === 0;
          bulkSelectedBtn.textContent = `Download Selected (${selectedIds.size})`;
        }
      }

      function renderCatalogRow(entry) {
        const { item, status } = entry;
        const row = document.createElement('div');
        row.className = 'video-catalog-item';
        row.setAttribute('data-video-id', item.id);

        const left = document.createElement('div');
        left.className = 'video-catalog-left';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'video-catalog-check';
        checkbox.checked = selectedIds.has(item.id);
        checkbox.disabled = Boolean(status.downloaded) || videoCache.isBulkDownloading();
        checkbox.setAttribute('aria-label', `Select ${item.title}`);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) selectedIds.add(item.id);
          else selectedIds.delete(item.id);
          updateBulkActionButtons();
        });

        const meta = document.createElement('div');
        meta.className = 'video-catalog-meta';

        const title = document.createElement('strong');
        title.className = 'video-catalog-title';
        title.textContent = item.title;

        const sub = document.createElement('span');
        sub.className = 'video-catalog-sub';
        sub.textContent = item.subtitle ? `${item.subtitle} · ${item.fileName}` : item.fileName;

        const progWrap = document.createElement('div');
        progWrap.className = 'video-catalog-progress';
        progWrap.hidden = true;

        const progText = document.createElement('span');
        progText.className = 'video-catalog-sub';
        progText.setAttribute('data-role', 'prog-text');

        const progTrack = document.createElement('div');
        progTrack.className = 'video-dl-track';
        const progFill = document.createElement('div');
        progFill.className = 'video-dl-fill';
        progTrack.appendChild(progFill);

        progWrap.appendChild(progText);
        progWrap.appendChild(progTrack);

        meta.appendChild(title);
        meta.appendChild(sub);
        meta.appendChild(progWrap);

        left.appendChild(checkbox);
        left.appendChild(meta);

        const right = document.createElement('div');
        right.className = 'video-catalog-right';

        const pill = document.createElement('span');
        pill.className = 'video-status-pill' + (status.downloaded ? ' is-downloaded' : '');
        pill.setAttribute('data-role', 'status-pill');
        pill.textContent = status.downloaded ? 'Downloaded' : 'Not saved';

        const actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = 'video-dl-btn video-dl-btn-ghost video-lib-btn';
        actionBtn.setAttribute('data-role', 'action-btn');

        if (status.downloaded) {
          actionBtn.textContent = 'Play';
          actionBtn.addEventListener('click', () => {
            if (item.moodId) {
              const card = document.querySelector(`.mood-card[data-mood="${item.moodId}"]`);
              if (card) card.click();
            }
          });
        } else {
          actionBtn.textContent = 'Download';
          actionBtn.addEventListener('click', () => {
            runBulkQueue([item]);
          });
        }

        right.appendChild(pill);
        right.appendChild(actionBtn);

        row.appendChild(left);
        row.appendChild(right);
        return row;
      }

      function refreshVideoLibrary() {
        const support = videoCache.getSupportStatus();
        const catalog = videoCache.getCatalog();
        if (!catalog.length) {
          libPanel.hidden = true;
          return;
        }
        libPanel.hidden = false;

        if (!support.supported) {
          if (libSummary) libSummary.textContent = support.message || 'Offline downloads unavailable on this connection.';
          if (bulkAllBtn) bulkAllBtn.hidden = true;
          if (bulkSelectedBtn) bulkSelectedBtn.hidden = true;
          libList.innerHTML = '';
          return;
        }

        if (bulkAllBtn) bulkAllBtn.hidden = false;
        videoCache.verifyCatalog().then((entries) => {
          catalogEntries = entries;
          const downloadedCount = entries.filter((e) => e.status.downloaded).length;
          if (libSummary) {
            libSummary.textContent = `${downloadedCount} of ${entries.length} ${entries.length === 1 ? 'video' : 'videos'} saved offline`;
          }
          libList.innerHTML = '';
          entries.forEach((entry) => {
            if (entry.status.downloaded) selectedIds.delete(entry.item.id);
            libList.appendChild(renderCatalogRow(entry));
          });
          updateBulkActionButtons();
        });
      }

      function runBulkQueue(itemsToDownload) {
        if (!itemsToDownload.length) return;
        if (bulkOverall) bulkOverall.hidden = false;
        updateBulkActionButtons();

        videoCache.startBulkDownload(itemsToDownload, {
          onQueueUpdate: (q) => {
            const pct = q.total > 0 ? Math.round((q.completed / q.total) * 100) : 0;
            if (bulkOverallLabel) bulkOverallLabel.textContent = `${q.completed} / ${q.total} completed`;
            if (bulkOverallPercent) bulkOverallPercent.textContent = `${pct}%`;
            if (bulkOverallFill) bulkOverallFill.style.width = `${pct}%`;

            Object.keys(q.states).forEach((id) => {
              const st = q.states[id];
              const row = libList.querySelector(`.video-catalog-item[data-video-id="${id}"]`);
              if (!row) return;
              const pill = row.querySelector('[data-role="status-pill"]');
              const progWrap = row.querySelector('.video-catalog-progress');
              const progText = row.querySelector('[data-role="prog-text"]');

              if (pill) {
                pill.classList.remove('is-downloaded', 'is-failed');
                if (st.status === 'downloaded') {
                  pill.classList.add('is-downloaded');
                  pill.textContent = 'Downloaded';
                } else if (st.status === 'failed') {
                  pill.classList.add('is-failed');
                  pill.textContent = 'Failed';
                } else if (st.status === 'downloading') {
                  pill.textContent = 'Downloading';
                } else if (st.status === 'cancelled') {
                  pill.textContent = 'Cancelled';
                } else {
                  pill.textContent = 'Pending';
                }
              }

              if (progWrap && st.status === 'failed' && st.error) {
                progWrap.hidden = false;
                if (progText) progText.textContent = st.error;
              }
            });

            if (!q.running) {
              setTimeout(() => {
                if (bulkOverall) bulkOverall.hidden = true;
                refreshVideoLibrary();
              }, 400);
            }
            updateBulkActionButtons();
          },
          onItemProgress: (id, progress, overall) => {
            const row = libList.querySelector(`.video-catalog-item[data-video-id="${id}"]`);
            if (!row) return;
            const progWrap = row.querySelector('.video-catalog-progress');
            const progText = row.querySelector('[data-role="prog-text"]');
            const progTrack = row.querySelector('.video-dl-track');
            const progFill = row.querySelector('.video-dl-fill');

            if (progWrap) progWrap.hidden = false;
            const received = Number(progress.receivedBytes) || 0;
            const total = Number(progress.totalBytes) || 0;
            const indet = Boolean(progress.indeterminate) || total <= 0;
            const sizeStr = total > 0
              ? `${videoCache.formatBytes(received)} / ${videoCache.formatBytes(total)} (${progress.percent || 0}%)`
              : videoCache.formatBytes(received);
            if (progText) progText.textContent = `${sizeStr} · ${videoCache.formatSpeed(progress.speedBytesPerSec || 0)}`;
            if (progTrack) progTrack.classList.toggle('is-indeterminate', indet);
            if (progFill) progFill.style.width = indet ? '' : `${progress.percent || 0}%`;

            if (overall && overall.total > 0 && !indet) {
              const overallPct = Math.min(100, Math.round(((overall.completed + (progress.percent || 0) / 100) / overall.total) * 100));
              if (bulkOverallPercent) bulkOverallPercent.textContent = `${overallPct}%`;
              if (bulkOverallFill) bulkOverallFill.style.width = `${overallPct}%`;
            }
          }
        });
      }

      if (bulkAllBtn) {
        bulkAllBtn.addEventListener('click', () => {
          const pending = catalogEntries.filter((e) => !e.status.downloaded).map((e) => e.item);
          if (!pending.length) {
            showToast('All videos are already downloaded.');
            return;
          }
          runBulkQueue(pending);
        });
      }

      if (bulkSelectedBtn) {
        bulkSelectedBtn.addEventListener('click', () => {
          const chosen = catalogEntries
            .filter((e) => selectedIds.has(e.item.id) && !e.status.downloaded)
            .map((e) => e.item);
          if (chosen.length) runBulkQueue(chosen);
        });
      }

      if (bulkCancelBtn) {
        bulkCancelBtn.addEventListener('click', () => {
          videoCache.cancelBulkDownload();
        });
      }

      refreshVideoLibrary();
    }
  }

  /**
   * Setup My Songs List Panel (Opens song list without autoplaying)
   */
  function initSongsList() {
    const songsPanel = document.getElementById('songs-panel');
    const songsList = document.getElementById('songs-track-list');
    const songsCard = document.getElementById('songs-entry-card');
    const songsLinkText = document.getElementById('songs-card-link-text');

    if (!songsPanel || !songsList || !songsCard) return null;

    function getSongItems() {
      if (cfg.collections && cfg.collections.songs && Array.isArray(cfg.collections.songs.items)) {
        return cfg.collections.songs.items;
      }
      return [];
    }

    function renderSongsList() {
      const songs = getSongItems();
      const auidox = typeof window !== 'undefined' ? window.Auidox : null;
      const auidoxAudio = auidox && auidox.getAudioInstance ? auidox.getAudioInstance() : null;
      const activeIndex = auidox && auidox.getCurrentIndex ? auidox.getCurrentIndex() : -1;
      const isAuidoxPlaying = Boolean(auidoxAudio && !auidoxAudio.paused);
      const hasStarted = Boolean(auidoxAudio && (isAuidoxPlaying || auidoxAudio.currentTime > 0));

      songsList.replaceChildren();

      if (!songs.length) {
        const empty = document.createElement('p');
        empty.className = 'songs-empty-note';
        empty.textContent = 'Personal songs are being recorded and will be added here.';
        songsList.appendChild(empty);
        return;
      }

      songs.forEach((song, index) => {
        const isCurrent = index === activeIndex && hasStarted;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'songs-track-item' + (isCurrent ? ' is-active' : '');
        btn.setAttribute('aria-current', isCurrent ? 'true' : 'false');

        const num = document.createElement('span');
        num.className = 'songs-track-num';
        num.textContent = String(index + 1).padStart(2, '0');

        const info = document.createElement('span');
        info.className = 'songs-track-info';

        const title = document.createElement('strong');
        title.textContent = song.title || `Song ${index + 1}`;

        const artist = document.createElement('small');
        artist.textContent = song.artist || 'My Songs · Collection 01';

        info.appendChild(title);
        info.appendChild(artist);

        const state = document.createElement('span');
        state.className = 'songs-track-state';
        if (isCurrent) {
          state.textContent = isAuidoxPlaying ? 'Playing' : 'Paused';
        } else {
          state.textContent = 'Play';
        }

        btn.appendChild(num);
        btn.appendChild(info);
        btn.appendChild(state);

        btn.addEventListener('click', () => {
          if (!auidox) return;
          if (auidox.getCurrentIndex && auidox.getCurrentIndex() === index && auidoxAudio && auidoxAudio.src) {
            auidox.open();
            auidox.togglePlay();
          } else if (auidox.playTrack) {
            auidox.playTrack(index);
          } else {
            auidox.openAndPlay();
          }
          renderSongsList();
          tracker.trackSongInteraction(song.id || `song_${index + 1}`);
        });

        songsList.appendChild(btn);
      });
    }

    const auidoxAudio =
      typeof window !== 'undefined' && window.Auidox && window.Auidox.getAudioInstance
        ? window.Auidox.getAudioInstance()
        : null;
    if (auidoxAudio) {
      auidoxAudio.addEventListener('play', renderSongsList);
      auidoxAudio.addEventListener('pause', renderSongsList);
      auidoxAudio.addEventListener('ended', renderSongsList);
    }

    renderSongsList();

    return function toggleSongsPanel() {
      const nextOpen = songsPanel.hidden;
      songsPanel.hidden = !nextOpen;
      songsCard.setAttribute('aria-expanded', String(nextOpen));
      if (songsLinkText) {
        songsLinkText.textContent = nextOpen ? 'Hide songs' : 'Open songs';
      }
      if (nextOpen) {
        renderSongsList();
        setTimeout(() => {
          songsPanel.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'nearest'
          });
        }, 60);
      }
    };
  }

  /**
   * Setup Collection Cards (Songs, Voice Notes, Sleep-Time)
   */
  function initCollectionCards() {
    const songsCard = document.querySelector('#songs .feature-card');
    const voiceCard = document.querySelector('#voice .feature-card');
    const sleepCard = document.querySelector('#sleep .feature-card');
    const toggleSongsPanel = initSongsList();

    if (songsCard) {
      const handleSongsActivation = () => {
        if (toggleSongsPanel) {
          toggleSongsPanel();
        } else {
          showToast('Personal songs are being recorded and will be added here.');
        }
        tracker.trackSongInteraction('songs_collection');
      };

      songsCard.addEventListener('click', handleSongsActivation);
      songsCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSongsActivation();
        }
      });
    }

    if (voiceCard) {
      voiceCard.addEventListener('click', () => {
        showToast('Voice notes are being recorded and will live here.');
        tracker.trackVoiceNoteInteraction('voice_notes_collection');
      });
    }

    if (sleepCard) {
      const handleSleepActivation = () => {
        if (typeof window !== 'undefined' && window.SleepPlayer) {
          window.SleepPlayer.togglePanel();
        } else {
          showToast('Quiet sleep-time recordings will be added here.');
        }
        tracker.trackSleepInteraction('sleep_collection');
      };

      sleepCard.addEventListener('click', handleSleepActivation);
      sleepCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSleepActivation();
        }
      });
    }
  }

  /**
   * Setup Intimate Urdu Shayari Section (Single Reveal Below My Songs)
   */
  function initShayariSection() {
    const trigger = document.getElementById('shayari-trigger');
    const reveal = document.getElementById('shayari-reveal');
    const actionLabel = document.getElementById('shayari-action-label');
    const shayariText = document.getElementById('shayari-text');
    const shayariAttribution = document.getElementById('shayari-attribution');

    if (!trigger || !reveal || !shayariText) return;

    const shayariConfig = cfg.shayari || {};
    const content = typeof shayariConfig.text === 'string' ? shayariConfig.text.trim() : '';
    const attribution = typeof shayariConfig.attribution === 'string' ? shayariConfig.attribution.trim() : '';

    if (content) {
      shayariText.textContent = content;
      shayariText.classList.remove('is-placeholder');
    } else {
      shayariText.textContent = 'A few quiet lines chosen for you will rest here soon.';
      shayariText.classList.add('is-placeholder');
    }

    if (shayariAttribution) {
      if (content && attribution) {
        shayariAttribution.textContent = attribution;
        shayariAttribution.hidden = false;
      } else {
        shayariAttribution.textContent = '';
        shayariAttribution.hidden = true;
      }
    }

    trigger.addEventListener('click', () => {
      const isExpanded = trigger.getAttribute('aria-expanded') === 'true';
      const nextState = !isExpanded;

      trigger.setAttribute('aria-expanded', String(nextState));
      reveal.hidden = !nextState;

      if (actionLabel) {
        actionLabel.textContent = nextState ? 'Close' : 'Open';
      }

      if (nextState) {
        setTimeout(() => {
          reveal.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'nearest'
          });
        }, 50);
      }
    });
  }

  /**
   * Setup Navigation and Active Section Spy
   * Fixes original HTML bug where #home was the parent site wrapper
   */
  function initNavigation() {
    const navLinks = Array.from(document.querySelectorAll('.nav a, .mobile-nav a'));
    const sectionIds = ['hero', 'feel', 'songs', 'voice', 'sleep', 'meditation', 'bonus', 'supplications', 'harf-e-dil'];
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    // Smooth scroll for nav anchor clicks
    navLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;

        e.preventDefault();
        const targetId = href === '#home' ? 'hero' : href.substring(1);
        const targetElement = document.getElementById(targetId);

        if (targetElement) {
          targetElement.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'start'
          });

          // Immediate feedback on clicked nav item
          navLinks.forEach((a) => {
            a.classList.toggle('active', a.getAttribute('href') === href);
          });
        }
      });
    });

    // IntersectionObserver to sync active nav items on scroll
    if ('IntersectionObserver' in window && sections.length > 0) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const currentId = entry.target.id;
              const activeHref = currentId === 'hero' ? '#home' : '#' + currentId;

              navLinks.forEach((link) => {
                link.classList.toggle('active', link.getAttribute('href') === activeHref);
              });
            }
          });
        },
        {
          rootMargin: '-20% 0px -55% 0px',
          threshold: 0.1
        }
      );

      sections.forEach((sec) => observer.observe(sec));
    }
  }

  /**
   * Boot the application once DOM is ready
   */
  function initMobileLayoutOffsets() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const rootEl = document.documentElement;
    const mobileNav = document.querySelector('.mobile-nav');
    const auidoxPlayer = document.getElementById('auidox-player');
    if (!mobileNav && !auidoxPlayer) return;

    function updateOffsets() {
      if (mobileNav) {
        const navRect = mobileNav.getBoundingClientRect();
        if (navRect.height > 0) {
          rootEl.style.setProperty('--mobile-nav-height', Math.ceil(navRect.height) + 'px');
        }
      }
      if (auidoxPlayer) {
        const playerRect = auidoxPlayer.getBoundingClientRect();
        if (playerRect.height > 0) {
          rootEl.style.setProperty('--auidox-player-height', Math.ceil(playerRect.height) + 'px');
        }
      }
    }

    updateOffsets();
    window.addEventListener('resize', updateOffsets, { passive: true });
    window.addEventListener('orientationchange', updateOffsets, { passive: true });

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateOffsets);
      if (mobileNav) ro.observe(mobileNav);
      if (auidoxPlayer) ro.observe(auidoxPlayer);
    }
  }

  function init() {
    initMotionPreference();
    initMobileLayoutOffsets();
    initAuthGate();
    initLanding();
    initMoodSection();
    if (typeof window !== 'undefined' && window.Auidox && window.Auidox.init) {
      window.Auidox.init();
    }
    if (typeof window !== 'undefined' && window.SleepPlayer && window.SleepPlayer.init) {
      window.SleepPlayer.init();
    }
    initCollectionCards();
    initShayariSection();
    initNavigation();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    init: init,
    showToast: showToast
  };
});
