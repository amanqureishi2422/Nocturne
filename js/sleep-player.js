/**
 * NOCTURNE — Sleep Voice Notes Player (#sleep)
 *
 * Dedicated Midnight Romance audio player for "Can't sleep? Listen to this."
 * - Completely isolated from Auidox ("My Songs") and other sections.
 * - Supports single or multiple voice notes configured in NocturneConfig.collections.sleepNotes.
 * - Does not autoplay when opening or revisiting the section; playback starts only when a recording is selected.
 * - Enforces single active player across recordings and other media players (e.g. Auidox).
 * - Interactive seekable timeline (pointer + touch fallback + keyboard arrows).
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.SleepPlayer = factory(root.NocturneConfig);
  }
})(typeof self !== 'undefined' ? self : this, function (config) {
  'use strict';

  const cfg = config || (typeof window !== 'undefined' && window.NocturneConfig) || {};

  let audio = null;
  let currentIndex = -1;
  let loadedSrc = '';
  let isScrubbing = false;
  let wasPlayingBeforeScrub = false;
  let scrubPercentage = 0;
  let isOpen = false;
  let hasError = false;

  const dom = {
    card: null,
    cardLinkText: null,
    panel: null,
    playerCard: null,
    counter: null,
    title: null,
    subtitle: null,
    status: null,
    currentTime: null,
    durationTime: null,
    timeline: null,
    fill: null,
    thumb: null,
    btnPlay: null,
    iconPlay: null,
    iconPause: null,
    btnPrev: null,
    btnNext: null,
    btnRestart: null,
    trackList: null
  };

  function getNotes() {
    if (
      cfg.collections &&
      cfg.collections.sleepNotes &&
      Array.isArray(cfg.collections.sleepNotes.items)
    ) {
      return cfg.collections.sleepNotes.items;
    }
    return [];
  }

  function getFolder() {
    return (
      (cfg.collections && cfg.collections.sleepNotes && cfg.collections.sleepNotes.folder) ||
      'No Sleep/'
    );
  }

  function resolveTrackSrc(trackItem) {
    if (!trackItem || !trackItem.file) return '';
    const file = trackItem.file;
    if (file.startsWith('http://') || file.startsWith('https://') || file.startsWith('/')) {
      return encodeURI(file);
    }
    return encodeURI(getFolder() + file);
  }

  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0 || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function setStatus(text, isError) {
    if (!dom.status) return;
    dom.status.textContent = text;
    dom.status.classList.toggle('is-error', Boolean(isError));
  }

  function updatePlayButtonUI(isPlaying) {
    if (!dom.btnPlay || !dom.iconPlay || !dom.iconPause) return;
    if (isPlaying) {
      dom.iconPlay.style.display = 'none';
      dom.iconPause.style.display = 'inline-block';
      dom.btnPlay.setAttribute('aria-label', 'Pause voice note');
    } else {
      dom.iconPlay.style.display = 'inline-block';
      dom.iconPause.style.display = 'none';
      dom.btnPlay.setAttribute('aria-label', 'Play voice note');
    }
  }

  function updateProgressUI(pct) {
    const clamped = Math.max(0, Math.min(1, pct || 0));
    const pctStr = (clamped * 100).toFixed(2) + '%';
    if (dom.fill) dom.fill.style.width = pctStr;
    if (dom.thumb) dom.thumb.style.left = pctStr;
    if (dom.timeline) {
      dom.timeline.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    }
  }

  function stopOtherMediaPlayers() {
    if (typeof window !== 'undefined' && window.Auidox) {
      const auidoxAudio =
        window.Auidox.getAudioInstance && window.Auidox.getAudioInstance();
      if (auidoxAudio) {
        if (!auidoxAudio.paused) {
          auidoxAudio.pause();
        }
        if (auidoxAudio.currentTime > 0) {
          try {
            auidoxAudio.currentTime = 0;
          } catch {}
        }
      }
      if (window.Auidox.close) {
        window.Auidox.close();
      }
    }

    if (typeof document !== 'undefined') {
      const moodVideo = document.getElementById('mood-video');
      if (moodVideo && !moodVideo.paused) {
        moodVideo.pause();
      }
    }
  }

  function stopAndResetSleepAudio(hidePlayerCard) {
    if (audio) {
      if (!audio.paused) {
        audio.pause();
      }
      audio.removeAttribute('src');
      audio.load();
    }
    loadedSrc = '';
    hasError = false;
    isScrubbing = false;
    wasPlayingBeforeScrub = false;
    updatePlayButtonUI(false);
    updateProgressUI(0);
    if (dom.currentTime) dom.currentTime.textContent = '0:00';
    if (dom.durationTime) dom.durationTime.textContent = '0:00';
    setStatus('Ready', false);

    if (hidePlayerCard) {
      currentIndex = -1;
      if (dom.playerCard) dom.playerCard.hidden = true;
      updateMetadataUI();
      updateControlsState();
      renderTrackList();
    }
  }

  function updateControlsState() {
    const notes = getNotes();
    const count = notes.length;
    const hasSelected = currentIndex >= 0 && currentIndex < count;
    const hasMultiple = count > 1;

    if (dom.btnPlay) {
      dom.btnPlay.disabled = !hasSelected;
    }
    if (dom.btnRestart) {
      dom.btnRestart.disabled = !hasSelected;
    }
    if (dom.btnPrev) {
      dom.btnPrev.disabled = !hasMultiple || !hasSelected;
      dom.btnPrev.setAttribute(
        'aria-label',
        hasMultiple ? 'Previous voice note' : 'Previous voice note (only one recording available)'
      );
      dom.btnPrev.title = hasMultiple ? 'Previous' : 'Only one voice note right now';
    }
    if (dom.btnNext) {
      dom.btnNext.disabled = !hasMultiple || !hasSelected;
      dom.btnNext.setAttribute(
        'aria-label',
        hasMultiple ? 'Next voice note' : 'Next voice note (only one recording available)'
      );
      dom.btnNext.title = hasMultiple ? 'Next' : 'Only one voice note right now';
    }
  }

  function renderTrackList() {
    if (!dom.trackList) return;
    const notes = getNotes();
    dom.trackList.replaceChildren();

    if (!notes.length) {
      const empty = document.createElement('p');
      empty.className = 'sleep-empty-note';
      empty.textContent = 'Sleep-time voice notes will be added here.';
      dom.trackList.appendChild(empty);
      return;
    }

    notes.forEach((item, index) => {
      const isSelected = index === currentIndex;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sleep-track-item' + (isSelected ? ' is-active' : '');
      btn.setAttribute('aria-current', isSelected ? 'true' : 'false');

      const num = document.createElement('span');
      num.className = 'sleep-track-num';
      num.textContent = String(index + 1).padStart(2, '0');

      const meta = document.createElement('span');
      meta.className = 'sleep-track-info';

      const name = document.createElement('strong');
      name.textContent = item.title || `Voice Note ${index + 1}`;

      const sub = document.createElement('small');
      sub.textContent = item.subtitle || 'Sleep Voice Note';

      meta.appendChild(name);
      meta.appendChild(sub);

      const stateTag = document.createElement('span');
      stateTag.className = 'sleep-track-state';
      if (isSelected && loadedSrc) {
        stateTag.textContent = audio && !audio.paused ? 'Playing' : 'Paused';
      } else {
        stateTag.textContent = 'Listen';
      }

      btn.appendChild(num);
      btn.appendChild(meta);
      btn.appendChild(stateTag);

      btn.addEventListener('click', () => {
        if (isSelected && loadedSrc) {
          togglePlay();
        } else {
          selectAndPlayTrack(index);
        }
      });

      dom.trackList.appendChild(btn);
    });
  }

  function updateMetadataUI() {
    const notes = getNotes();
    const item = currentIndex >= 0 ? notes[currentIndex] : null;

    if (!item) {
      if (dom.title) dom.title.textContent = 'Choose a voice note';
      if (dom.subtitle) dom.subtitle.textContent = 'Select a recording below to listen.';
      if (dom.counter) dom.counter.textContent = `0 / ${notes.length}`;
      return;
    }

    if (dom.title) dom.title.textContent = item.title || 'Sleep Voice Note';
    if (dom.subtitle) dom.subtitle.textContent = item.subtitle || 'Late Night · Sleep Voice Note';
    if (dom.counter) dom.counter.textContent = `${currentIndex + 1} / ${notes.length}`;
  }

  function attemptPlay() {
    if (!audio || !loadedSrc) return;
    hasError = false;
    stopOtherMediaPlayers();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          updatePlayButtonUI(true);
          setStatus('Playing', false);
          renderTrackList();
        })
        .catch((err) => {
          if (err && err.name === 'AbortError') return;
          updatePlayButtonUI(false);
          renderTrackList();
          if (err && err.name === 'NotAllowedError') {
            setStatus('Tap play to begin', false);
          } else {
            hasError = true;
            setStatus('Could not start playback. Please try again.', true);
            console.warn('[SleepPlayer] Playback error:', err);
          }
        });
    }
  }

  function selectAndPlayTrack(index) {
    const notes = getNotes();
    if (!notes.length) return;

    stopOtherMediaPlayers();

    // Stop any previous Sleep recording immediately before loading the newly selected one
    if (currentIndex !== index || !loadedSrc) {
      stopAndResetSleepAudio(false);
    }

    loadTrack(index, true);
  }

  function loadTrack(index, autoPlay) {
    const notes = getNotes();
    if (!notes.length) {
      stopAndResetSleepAudio(true);
      setStatus('No recordings configured', false);
      return;
    }

    const bounded = Math.max(0, Math.min(notes.length - 1, index));
    currentIndex = bounded;
    const item = notes[currentIndex];
    const nextSrc = resolveTrackSrc(item);

    if (dom.playerCard) {
      dom.playerCard.hidden = false;
    }

    updateMetadataUI();
    updateControlsState();

    if (!nextSrc) {
      loadedSrc = '';
      hasError = true;
      updatePlayButtonUI(false);
      setStatus('Audio file path missing', true);
      renderTrackList();
      return;
    }

    if (loadedSrc !== nextSrc) {
      hasError = false;
      loadedSrc = nextSrc;
      audio.src = nextSrc;
      audio.load();
      updateProgressUI(0);
      if (dom.currentTime) dom.currentTime.textContent = '0:00';
      if (dom.durationTime) dom.durationTime.textContent = '0:00';
      setStatus('Ready', false);
    }

    renderTrackList();

    if (autoPlay) {
      attemptPlay();
    }
  }

  function togglePlay() {
    const notes = getNotes();
    if (!notes.length || currentIndex < 0) {
      setStatus('Select a voice note below', false);
      return;
    }

    if (!loadedSrc || hasError) {
      loadedSrc = '';
      loadTrack(currentIndex, true);
      return;
    }

    if (audio.paused) {
      if (audio.ended) {
        audio.currentTime = 0;
      }
      attemptPlay();
    } else {
      audio.pause();
      updatePlayButtonUI(false);
      setStatus('Paused', false);
      renderTrackList();
    }
  }

  function restartTrack() {
    const notes = getNotes();
    if (!notes.length || !audio || currentIndex < 0) return;

    if (!loadedSrc || hasError) {
      loadedSrc = '';
      loadTrack(currentIndex, true);
      return;
    }

    audio.currentTime = 0;
    updateProgressUI(0);
    if (dom.currentTime) dom.currentTime.textContent = '0:00';
    attemptPlay();
  }

  function nextTrack() {
    const notes = getNotes();
    if (notes.length <= 1 || currentIndex < 0) return;
    const nextIdx = (currentIndex + 1) % notes.length;
    const shouldPlay = !audio.paused;
    stopAndResetSleepAudio(false);
    loadTrack(nextIdx, shouldPlay);
  }

  function prevTrack() {
    const notes = getNotes();
    if (notes.length <= 1 || currentIndex < 0) return;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      updateProgressUI(0);
      if (dom.currentTime) dom.currentTime.textContent = '0:00';
      return;
    }
    const prevIdx = (currentIndex - 1 + notes.length) % notes.length;
    const shouldPlay = !audio.paused;
    stopAndResetSleepAudio(false);
    loadTrack(prevIdx, shouldPlay);
  }

  function calculateScrubPercentage(clientX) {
    if (!dom.timeline) return 0;
    const rect = dom.timeline.getBoundingClientRect();
    if (rect.width === 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function onScrubStart(clientX) {
    if (!audio || !loadedSrc) return;
    isScrubbing = true;
    wasPlayingBeforeScrub = !audio.paused;
    if (dom.timeline) dom.timeline.classList.add('is-dragging');

    scrubPercentage = calculateScrubPercentage(clientX);
    updateProgressUI(scrubPercentage);

    const dur = audio.duration && isFinite(audio.duration) ? audio.duration : 0;
    if (dom.currentTime) {
      dom.currentTime.textContent = formatTime(scrubPercentage * dur);
    }
  }

  function onScrubMove(clientX) {
    if (!isScrubbing) return;
    scrubPercentage = calculateScrubPercentage(clientX);
    updateProgressUI(scrubPercentage);

    const dur = audio && audio.duration && isFinite(audio.duration) ? audio.duration : 0;
    if (dom.currentTime) {
      dom.currentTime.textContent = formatTime(scrubPercentage * dur);
    }
  }

  function onScrubEnd() {
    if (!isScrubbing) return;
    isScrubbing = false;
    if (dom.timeline) dom.timeline.classList.remove('is-dragging');

    if (audio && audio.duration && isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = scrubPercentage * audio.duration;
      if (wasPlayingBeforeScrub) {
        attemptPlay();
      }
    }
  }

  function initTimelineEvents() {
    if (!dom.timeline) return;

    if (typeof window !== 'undefined' && window.PointerEvent) {
      dom.timeline.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        if (dom.timeline.setPointerCapture) {
          try {
            dom.timeline.setPointerCapture(e.pointerId);
          } catch {}
        }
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
    } else {
      dom.timeline.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length > 0) {
            e.preventDefault();
            onScrubStart(e.touches[0].clientX);
          }
        },
        { passive: false }
      );

      dom.timeline.addEventListener(
        'touchmove',
        (e) => {
          if (isScrubbing && e.touches.length > 0) {
            e.preventDefault();
            onScrubMove(e.touches[0].clientX);
          }
        },
        { passive: false }
      );

      dom.timeline.addEventListener(
        'touchend',
        (e) => {
          if (isScrubbing) {
            e.preventDefault();
            onScrubEnd();
          }
        },
        { passive: false }
      );
    }

    dom.timeline.addEventListener('keydown', (e) => {
      if (!audio || !audio.duration || !isFinite(audio.duration)) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      }
    });
  }

  function initAudioEngine() {
    if (audio) return;
    audio = new Audio();
    audio.preload = 'metadata';

    audio.addEventListener('loadedmetadata', () => {
      hasError = false;
      if (dom.durationTime) {
        dom.durationTime.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('durationchange', () => {
      if (dom.durationTime && audio.duration && isFinite(audio.duration)) {
        dom.durationTime.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener('timeupdate', () => {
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

    audio.addEventListener('play', () => {
      stopOtherMediaPlayers();
      updatePlayButtonUI(true);
      setStatus('Playing', false);
      renderTrackList();
    });

    audio.addEventListener('pause', () => {
      updatePlayButtonUI(false);
      if (!audio.ended && !hasError && loadedSrc) {
        setStatus(audio.currentTime > 0 ? 'Paused' : 'Ready', false);
      }
      renderTrackList();
    });

    audio.addEventListener('ended', () => {
      const notes = getNotes();
      updatePlayButtonUI(false);
      updateProgressUI(0);
      if (dom.currentTime) dom.currentTime.textContent = '0:00';

      if (notes.length > 1) {
        const nextIdx = (currentIndex + 1) % notes.length;
        stopAndResetSleepAudio(false);
        loadTrack(nextIdx, true);
      } else {
        setStatus('Finished — tap play or restart to listen again', false);
        renderTrackList();
      }
    });

    audio.addEventListener('error', () => {
      if (!loadedSrc) return;
      hasError = true;
      updatePlayButtonUI(false);
      setStatus('Unable to load this voice note right now.', true);
      renderTrackList();
    });
  }

  function bindExternalMediaCoordination() {
    if (typeof window !== 'undefined' && window.Auidox && window.Auidox.getAudioInstance) {
      const auidoxAudio = window.Auidox.getAudioInstance();
      if (auidoxAudio) {
        auidoxAudio.addEventListener('play', () => {
          stopAndResetSleepAudio(true);
        });
      }
    }

    if (typeof document !== 'undefined') {
      const moodVideo = document.getElementById('mood-video');
      if (moodVideo) {
        moodVideo.addEventListener('play', () => {
          stopAndResetSleepAudio(true);
        });
      }
    }
  }

  function setPanelOpen(nextOpen) {
    if (!dom.panel || !dom.card) return;
    isOpen = Boolean(nextOpen);
    dom.panel.hidden = !isOpen;
    dom.card.setAttribute('aria-expanded', String(isOpen));

    if (dom.cardLinkText) {
      dom.cardLinkText.textContent = isOpen ? 'Hide sleep voice notes' : 'Open sleep voice notes';
    }

    if (isOpen) {
      renderTrackList();
      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => {
        dom.panel.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'nearest'
        });
      }, 60);
    }
  }

  function togglePanel() {
    setPanelOpen(!isOpen);
  }

  function init() {
    dom.card = document.getElementById('sleep-entry-card');
    dom.cardLinkText = document.getElementById('sleep-card-link-text');
    dom.panel = document.getElementById('sleep-panel');
    dom.playerCard = document.getElementById('sleep-player-card');
    dom.counter = document.getElementById('sleep-track-counter');
    dom.title = document.getElementById('sleep-track-title');
    dom.subtitle = document.getElementById('sleep-track-subtitle');
    dom.status = document.getElementById('sleep-status');
    dom.currentTime = document.getElementById('sleep-current-time');
    dom.durationTime = document.getElementById('sleep-duration-time');
    dom.timeline = document.getElementById('sleep-timeline');
    dom.fill = document.getElementById('sleep-fill');
    dom.thumb = document.getElementById('sleep-thumb');
    dom.btnPlay = document.getElementById('sleep-play');
    dom.iconPlay = dom.btnPlay ? dom.btnPlay.querySelector('.sleep-icon-play') : null;
    dom.iconPause = dom.btnPlay ? dom.btnPlay.querySelector('.sleep-icon-pause') : null;
    dom.btnPrev = document.getElementById('sleep-prev');
    dom.btnNext = document.getElementById('sleep-next');
    dom.btnRestart = document.getElementById('sleep-restart');
    dom.trackList = document.getElementById('sleep-track-list');

    if (!dom.panel || !dom.card) return;

    initAudioEngine();
    initTimelineEvents();
    bindExternalMediaCoordination();

    if (dom.btnPlay) dom.btnPlay.addEventListener('click', togglePlay);
    if (dom.btnPrev) dom.btnPrev.addEventListener('click', prevTrack);
    if (dom.btnNext) dom.btnNext.addEventListener('click', nextTrack);
    if (dom.btnRestart) dom.btnRestart.addEventListener('click', restartTrack);

    if (dom.playerCard) dom.playerCard.hidden = true;
    updateMetadataUI();
    updateControlsState();
    renderTrackList();
  }

  return {
    init: init,
    openPanel: function () {
      setPanelOpen(true);
    },
    closePanel: function () {
      setPanelOpen(false);
    },
    togglePanel: togglePanel,
    play: attemptPlay,
    pause: function () {
      if (audio && !audio.paused) audio.pause();
    },
    stop: function () {
      stopAndResetSleepAudio(true);
    },
    togglePlay: togglePlay,
    restart: restartTrack,
    next: nextTrack,
    prev: prevTrack,
    getAudioInstance: function () {
      return audio;
    }
  };
});
