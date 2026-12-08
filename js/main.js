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
    const authGate = document.getElementById('auth-gate');
    const authForm = document.getElementById('auth-form');
    const authInput = document.getElementById('auth-input');
    const authSubmit = document.getElementById('auth-submit');
    const authError = document.getElementById('auth-error');
    const authHint = document.getElementById('auth-hint');
    const landing = document.getElementById('landing');
    const landingNotice = document.getElementById('landing-notice');
    const landingNoticeDismiss = document.getElementById('landing-notice-dismiss');
    let landingNoticeShown = false;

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
      tracker.trackLandingEntry();
      return;
    }

    const CORRECT_CODE = '2208';
    const SPECIAL_CODE = '1008';
    const HINT_DELAY_MS = 2400;

    let hintTimer = null;
    let hintRevealed = false;
    let isUnlocked = false;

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

      tracker.trackLandingEntry();
      authGate.classList.add('is-unlocking');

      const unlockDelay = reduceMotion ? 0 : 850;
      setTimeout(() => {
        authGate.hidden = true;
        authGate.setAttribute('aria-hidden', 'true');
        showLandingNotice();
      }, unlockDelay);
    }

    authInput.addEventListener('input', () => {
      authInput.classList.remove('has-error');
    });

    authForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (isUnlocked) return;

      const entered = authInput.value.trim();

      if (entered === CORRECT_CODE) {
        unlockWebsite();
        return;
      }

      clearPendingHintTimer();
      showErrorMessage("That doesn't seem right.");
      authInput.value = '';

      if (entered === SPECIAL_CODE) {
        if (!hintRevealed) {
          hintTimer = setTimeout(() => {
            hintTimer = null;
            revealSpecialHint();
          }, HINT_DELAY_MS);
        }
      } else if (!hintRevealed && authHint) {
        authHint.hidden = true;
        authHint.classList.remove('is-visible');
      }
    });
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

    if (!moodEntry || !moodOptions) return;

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
            const encodedSrc = encodeURI(moodData.videoPath);
            const currentSrc = videoSource.getAttribute('src') || '';

            nativeVideo.hidden = false;
            if (placeholderContent) placeholderContent.hidden = true;

            if (currentSrc !== encodedSrc) {
              videoSource.setAttribute('src', encodedSrc);
              nativeVideo.load();
            } else if (nativeVideo.ended) {
              nativeVideo.currentTime = 0;
            }

            const playPromise = nativeVideo.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch((err) => {
                if (err && err.name === 'NotAllowedError') {
                  setMoodStatusMessage(moodLabel, 'Tap play to begin.');
                } else if (err && err.name !== 'AbortError') {
                  console.warn('[Nocturne] Video playback could not start:', err);
                }
              });
            }
          } else {
            // Keep central play indicator present but non-functional inside the exact same frame
            if (nativeVideo) {
              nativeVideo.pause();
              nativeVideo.hidden = true;
            }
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
  function init() {
    initMotionPreference();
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
