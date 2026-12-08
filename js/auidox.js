/**
 * AUIDOX — Mini Audio Player for "My Songs"
 * 
 * Scope: Exclusively built for the "My Songs" collection in Nocturne.
 * Features:
 * - Persistent playback: continues across section navigation without interruption.
 * - Singleton HTML5 Audio controller: prevents duplicate playback instances.
 * - WhatsApp-style seekable timeline: tap to jump, smooth dragging forward/backward.
 * - Prevents accidental page scrolling during timeline drag on mobile (touch-action: none).
 * - Full controls: Play/Pause, Next, Previous, Current Time, Duration.
 * - Graceful handling when audio files are pending upload in assets/audio/.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./tracking.js'));
  } else {
    root.Auidox = factory(root.NocturneConfig, root.NocturneTracking);
  }
})(typeof self !== 'undefined' ? self : this, function (config, tracking) {
  'use strict';

  const cfg = config || (typeof window !== 'undefined' && window.NocturneConfig) || {};
  const tracker = tracking || (typeof window !== 'undefined' && window.NocturneTracking) || {};

  // Audio Singleton Engine
  let audio = null;
  let currentIndex = 0;
  let isScrubbing = false;
  let wasPlayingBeforeScrub = false;
  let scrubPercentage = 0;

  // DOM Elements cache
  let dom = {
    player: null,
    title: null,
    artist: null,
    currentTime: null,
    durationTime: null,
    track: null,
    fill: null,
    thumb: null,
    btnPlay: null,
    iconPlay: null,
    iconPause: null,
    btnPrev: null,
    btnNext: null,
    btnClose: null
  };

  /**
   * Format seconds to m:ss
   */
  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0 || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  /**
   * Get available songs from config
   */
  function getSongs() {
    if (cfg.collections && cfg.collections.songs && Array.isArray(cfg.collections.songs.items)) {
      return cfg.collections.songs.items;
    }
    return [];
  }

  /**
   * Get folder prefix
   */
  function getSongsFolder() {
    return (cfg.collections && cfg.collections.songs && cfg.collections.songs.folder) || 'assets/audio/';
  }

  /**
   * Update play / pause UI button state
   */
  function updatePlayButtonUI(isPlaying) {
    if (!dom.iconPlay || !dom.iconPause || !dom.btnPlay) return;
    if (isPlaying) {
      dom.iconPlay.style.display = 'none';
      dom.iconPause.style.display = 'inline-block';
      dom.btnPlay.setAttribute('aria-label', 'Pause song');
    } else {
      dom.iconPlay.style.display = 'inline-block';
      dom.iconPause.style.display = 'none';
      dom.btnPlay.setAttribute('aria-label', 'Play song');
    }
  }

  /**
   * Update progress bar and thumb position
   */
  function updateProgressUI(pct) {
    if (pct < 0) pct = 0;
    if (pct > 1) pct = 1;
    const pctStr = (pct * 100).toFixed(2) + '%';
    if (dom.fill) dom.fill.style.width = pctStr;
    if (dom.thumb) dom.thumb.style.left = pctStr;
    if (dom.track) {
      dom.track.setAttribute('aria-valuenow', Math.round(pct * 100).toString());
    }
  }

  /**
   * Update track metadata in player UI
   */
  function updateMetadataUI(trackItem) {
    if (!trackItem) {
      if (dom.title) dom.title.textContent = 'Some songs, just for you.';
      if (dom.artist) dom.artist.textContent = 'My Songs · Collection 01';
      return;
    }

    if (dom.title) dom.title.textContent = trackItem.title || 'Personal Song';
    if (dom.artist) dom.artist.textContent = trackItem.artist || 'My Songs · Collection 01';
  }

  /**
   * Load track by index
   */
  function loadTrack(index, autoPlay) {
    const songs = getSongs();
    if (!songs || songs.length === 0) {
      currentIndex = 0;
      updateMetadataUI(null);
      if (dom.durationTime) dom.durationTime.textContent = '0:00';
      if (dom.currentTime) dom.currentTime.textContent = '0:00';
      updateProgressUI(0);
      updateNavButtonsState();
      return;
    }

    if (index < 0) index = 0;
    if (index >= songs.length) index = songs.length - 1;
    currentIndex = index;

    const trackItem = songs[currentIndex];
    updateMetadataUI(trackItem);
    updateNavButtonsState();

    const folder = getSongsFolder();
    const filePath = trackItem.file ? (trackItem.file.startsWith('http') || trackItem.file.startsWith('/') ? trackItem.file : folder + trackItem.file) : '';

    if (filePath) {
      audio.src = filePath;
      audio.load();

      if (autoPlay) {
        audio.play().catch(function (err) {
          console.warn('[Auidox] Playback deferred or file not found:', err.message);
          updatePlayButtonUI(false);
        });
      }
    } else {
      audio.removeAttribute('src');
      audio.load();
      updatePlayButtonUI(false);
    }
  }

  /**
   * Update previous / next button state
   */
  function updateNavButtonsState() {
    const songs = getSongs();
    const hasMultiple = songs.length > 1;

    if (dom.btnPrev) {
      dom.btnPrev.disabled = !hasMultiple;
      dom.btnPrev.style.opacity = hasMultiple ? '1' : '0.4';
    }
    if (dom.btnNext) {
      dom.btnNext.disabled = !hasMultiple;
      dom.btnNext.style.opacity = hasMultiple ? '1' : '0.4';
    }
  }

  /**
   * Play or Pause toggle
   */
  function togglePlay() {
    const songs = getSongs();

    // If no songs uploaded yet, notify the user gracefully
    if (!songs || songs.length === 0) {
      if (typeof window !== 'undefined' && window.NocturneApp && window.NocturneApp.showToast) {
        window.NocturneApp.showToast('Audio recordings will play here once added to assets/audio/.');
      }
      return;
    }

    if (!audio.src || audio.src === '' || audio.src === window.location.href) {
      loadTrack(currentIndex, true);
      return;
    }

    if (audio.paused) {
      audio.play().then(function () {
        updatePlayButtonUI(true);
      }).catch(function (err) {
        console.warn('[Auidox] Cannot start playback:', err.message);
        if (typeof window !== 'undefined' && window.NocturneApp && window.NocturneApp.showToast) {
          window.NocturneApp.showToast('Audio file pending upload in assets/audio/.');
        }
        updatePlayButtonUI(false);
      });
    } else {
      audio.pause();
      updatePlayButtonUI(false);
    }
  }

  /**
   * Next track
   */
  function nextTrack() {
    const songs = getSongs();
    if (!songs || songs.length <= 1) {
      if (audio.duration) audio.currentTime = 0;
      return;
    }
    const nextIdx = (currentIndex + 1) % songs.length;
    const shouldPlay = !audio.paused;
    loadTrack(nextIdx, shouldPlay);
  }

  /**
   * Previous track
   */
  function prevTrack() {
    const songs = getSongs();
    if (!songs || songs.length <= 1) {
      if (audio.duration) audio.currentTime = 0;
      return;
    }

    // If more than 3 seconds in, restart current track; otherwise go to prev
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    const prevIdx = (currentIndex - 1 + songs.length) % songs.length;
    const shouldPlay = !audio.paused;
    loadTrack(prevIdx, shouldPlay);
  }

  /**
   * Open / reveal player
   */
  function openPlayer() {
    if (!dom.player) return;
    dom.player.classList.add('is-visible');
    dom.player.setAttribute('aria-hidden', 'false');
    document.body.classList.add('auidox-active');
  }

  /**
   * Close / minimize player
   */
  function closePlayer() {
    if (!dom.player) return;

    // Stop audio immediately — pause and reset to start
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    // Reset playback UI
    updatePlayButtonUI(false);
    updateProgressUI(0);
    if (dom.currentTime) dom.currentTime.textContent = '0:00';
    if (dom.duration)    dom.duration.textContent    = '0:00';

    // Hide player
    dom.player.classList.remove('is-visible');
    dom.player.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('auidox-active');
  }

  /**
   * Timeline Seeking Logic (WhatsApp audio behavior)
   */
  function calculateScrubPercentage(clientX) {
    if (!dom.track) return 0;
    const rect = dom.track.getBoundingClientRect();
    if (rect.width === 0) return 0;
    let offset = clientX - rect.left;
    let pct = offset / rect.width;
    if (pct < 0) pct = 0;
    if (pct > 1) pct = 1;
    return pct;
  }

  function onScrubStart(clientX) {
    isScrubbing = true;
    wasPlayingBeforeScrub = audio && !audio.paused;
    if (dom.track) dom.track.classList.add('is-dragging');

    scrubPercentage = calculateScrubPercentage(clientX);
    updateProgressUI(scrubPercentage);

    const dur = (audio && audio.duration && !isNaN(audio.duration)) ? audio.duration : 0;
    if (dom.currentTime) {
      dom.currentTime.textContent = formatTime(scrubPercentage * dur);
    }
  }

  function onScrubMove(clientX) {
    if (!isScrubbing) return;
    scrubPercentage = calculateScrubPercentage(clientX);
    updateProgressUI(scrubPercentage);

    const dur = (audio && audio.duration && !isNaN(audio.duration)) ? audio.duration : 0;
    if (dom.currentTime) {
      dom.currentTime.textContent = formatTime(scrubPercentage * dur);
    }
  }

  function onScrubEnd() {
    if (!isScrubbing) return;
    isScrubbing = false;
    if (dom.track) dom.track.classList.remove('is-dragging');

    if (audio && audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
      audio.currentTime = scrubPercentage * audio.duration;
      if (wasPlayingBeforeScrub) {
        audio.play().catch(function () {});
      }
    }
  }

  /**
   * Setup Timeline Event Listeners (Touch, Pointer, Keyboard)
   */
  function initTimelineEvents() {
    if (!dom.track) return;

    // Pointer events (handles both mouse and touch unified)
    dom.track.addEventListener('pointerdown', function (e) {
      // Only main button
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      dom.track.setPointerCapture(e.pointerId);
      onScrubStart(e.clientX);

      function handleMove(moveEvent) {
        moveEvent.preventDefault();
        onScrubMove(moveEvent.clientX);
      }

      function handleUp(upEvent) {
        upEvent.preventDefault();
        onScrubEnd();
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      }

      window.addEventListener('pointermove', handleMove, { passive: false });
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    });

    // Touch fallbacks specifically preventing mobile scrolling while scrubbing
    dom.track.addEventListener('touchstart', function (e) {
      if (e.touches.length > 0) {
        e.preventDefault();
        onScrubStart(e.touches[0].clientX);
      }
    }, { passive: false });

    dom.track.addEventListener('touchmove', function (e) {
      if (isScrubbing && e.touches.length > 0) {
        e.preventDefault(); // Prevents page scroll on mobile
        onScrubMove(e.touches[0].clientX);
      }
    }, { passive: false });

    dom.track.addEventListener('touchend', function (e) {
      if (isScrubbing) {
        e.preventDefault();
        onScrubEnd();
      }
    }, { passive: false });

    // Keyboard accessibility (Left / Right arrow keys seek 5 seconds)
    dom.track.addEventListener('keydown', function (e) {
      if (!audio || !audio.duration) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      }
    });
  }

  /**
   * Initialize Audio Engine and listeners
   */
  function initAudioEngine() {
    if (audio) return;
    audio = new Audio();
    audio.preload = 'metadata';

    audio.addEventListener('timeupdate', function () {
      if (isScrubbing) return;
      const current = audio.currentTime || 0;
      const duration = audio.duration || 0;

      if (dom.currentTime) dom.currentTime.textContent = formatTime(current);

      if (duration > 0 && isFinite(duration)) {
        updateProgressUI(current / duration);
      } else {
        updateProgressUI(0);
      }
    });

    audio.addEventListener('loadedmetadata', function () {
      if (dom.durationTime) {
        dom.durationTime.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('durationchange', function () {
      if (dom.durationTime && audio.duration && !isNaN(audio.duration)) {
        dom.durationTime.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('play', function () {
      updatePlayButtonUI(true);
    });

    audio.addEventListener('pause', function () {
      updatePlayButtonUI(false);
    });

    audio.addEventListener('ended', function () {
      updatePlayButtonUI(false);
      updateProgressUI(0);
      if (dom.currentTime) dom.currentTime.textContent = '0:00';
      // Automatically advance to next track if available
      nextTrack();
    });

    audio.addEventListener('error', function (e) {
      console.warn('[Auidox] Audio error or missing resource:', e);
      updatePlayButtonUI(false);
    });
  }

  /**
   * Cache DOM elements and bind controls
   */
  function init() {
    dom.player = document.getElementById('auidox-player');
    if (!dom.player) return;

    dom.title = document.getElementById('auidox-title');
    dom.artist = document.getElementById('auidox-artist');
    dom.currentTime = document.getElementById('auidox-current-time');
    dom.durationTime = document.getElementById('auidox-duration-time');
    dom.track = document.getElementById('auidox-timeline');
    dom.fill = document.getElementById('auidox-fill');
    dom.thumb = document.getElementById('auidox-thumb');
    dom.btnPlay = document.getElementById('auidox-play');
    dom.iconPlay = dom.btnPlay ? dom.btnPlay.querySelector('.auidox-icon-play') : null;
    dom.iconPause = dom.btnPlay ? dom.btnPlay.querySelector('.auidox-icon-pause') : null;
    dom.btnPrev = document.getElementById('auidox-prev');
    dom.btnNext = document.getElementById('auidox-next');
    dom.btnClose = document.getElementById('auidox-close');

    initAudioEngine();
    initTimelineEvents();

    if (dom.btnPlay) dom.btnPlay.addEventListener('click', togglePlay);
    if (dom.btnPrev) dom.btnPrev.addEventListener('click', prevTrack);
    if (dom.btnNext) dom.btnNext.addEventListener('click', nextTrack);
    if (dom.btnClose) dom.btnClose.addEventListener('click', closePlayer);

    // Initial setup with first track metadata (or placeholder)
    loadTrack(0, false);
  }

  /**
   * Public API
   */
  return {
    init: init,
    open: openPlayer,
    close: closePlayer,
    play: function () {
      if (audio && audio.paused) togglePlay();
    },
    pause: function () {
      if (audio && !audio.paused) togglePlay();
    },
    togglePlay: togglePlay,
    next: nextTrack,
    prev: prevTrack,
    openAndPlay: function () {
      openPlayer();
      togglePlay();
    },
    playTrack: function (index) {
      openPlayer();
      loadTrack(index, true);
    },
    getCurrentIndex: function () {
      return currentIndex;
    },
    getAudioInstance: function () {
      return audio;
    }
  };
});
