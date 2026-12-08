/**
 * NOCTURNE — Tasbeeh / Bonus Module
 *
 * Digital tasbeeh with animated water-droplet interaction.
 *
 * Animation & audio synchronization:
 *   - Default slow cycle: 1 350 ms (impact at 48 % = 648 ms).
 *   - Rapid taps adapt the fall speed to match the user's tap pace so
 *     droplet fall, impact ripple, Water sound.mp3 playback, and count++
 *     stay synchronized at every speed without dropping taps.
 */

(function (root) {
  'use strict';

  /* ── Constants ──────────────────────────────────────────────── */
  var CYCLE_MS     = 1350;   // max/default cycle duration (ms)
  var MIN_CYCLE_MS = 220;    // fastest cycle when tapping rapidly (ms)
  var IMPACT_RATIO = 0.48;   // 48 % of linear dropFall keyframe = surface contact
  var MAX_COUNT    = 100;
  var TAP_SRC      = 'Sounds/Water sound.mp3';
  var POOL_SIZE    = 6;

  /* ── State ──────────────────────────────────────────────────── */
  var _counts            = {};
  var _items             = [];
  var _data              = {};
  var _active            = null;
  var _hasStarted        = false;
  var _muted             = false;
  var _audioPool         = [];
  var _audioIdx          = 0;
  var _lastTapTime       = 0;
  var _lastImpactTime    = 0;
  var _inFlight          = 0;
  var _pendingTimers     = [];
  var _resetConfirmTimer = null;

  /* ── Fallback Content ───────────────────────────────────────── */
  var _defaultItems = [
    {
      id: 'astagh',
      phrase: 'Astaghfirullah',
      meaning: '"I seek forgiveness from Allah." A sincere acknowledgement of our shortcomings and a return to His mercy. The Prophet (peace be upon him) said: "By Allah, I seek forgiveness and repent to Him more than seventy times a day." \u2014 Bukhari 6307. Saying it with presence is what counts.'
    },
    {
      id: 'subhan',
      phrase: 'SubhanAllah',
      meaning: '"Glory be to Allah." An expression of wonder \u2014 acknowledging that Allah is free from all imperfection. Allah says: "Exalt the name of your Lord, the Most High." (Qur\'an 87:1). The Prophet (peace be upon him) said two phrases are beloved to Allah and light on the tongue: SubhanAllahi wa bihamdihi, SubhanAllahil-\'Azeem. \u2014 Bukhari 6682.'
    }
  ];

  function loadDhikrData() {
    var configured = root.NocturneConfig && Array.isArray(root.NocturneConfig.bonusDhikr)
      ? root.NocturneConfig.bonusDhikr
      : _defaultItems;
    _items = configured;
    _data = {};
    _items.forEach(function (item) {
      if (!item || !item.id) return;
      _data[item.id] = item;
      if (typeof _counts[item.id] !== 'number') {
        _counts[item.id] = 0;
      }
    });
  }

  /* ── Utility ────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }

  function clearPendingDrops() {
    for (var i = 0; i < _pendingTimers.length; i++) {
      clearTimeout(_pendingTimers[i]);
    }
    _pendingTimers = [];
    _inFlight = 0;
    _lastTapTime = 0;
    _lastImpactTime = 0;

    var container = document.querySelector('.drop-container');
    if (container) {
      var clones = container.querySelectorAll('.droplet-clone');
      for (var j = 0; j < clones.length; j++) {
        clones[j].parentNode.removeChild(clones[j]);
      }
    }

    var restDrop = $('droplet');
    if (restDrop) restDrop.style.opacity = '';
  }

  /* ── Audio Pool ─────────────────────────────────────────────── */
  function initAudio() {
    _audioPool = [];
    for (var i = 0; i < POOL_SIZE; i++) {
      var a = new Audio(TAP_SRC);
      a.preload = 'auto';
      a.volume = 0.9;
      _audioPool.push(a);
    }
  }

  function playTap() {
    if (_muted || _audioPool.length === 0) return;
    var a = _audioPool[_audioIdx];
    _audioIdx = (_audioIdx + 1) % _audioPool.length;
    try {
      a.pause();
      a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  /* ── Panel Toggle ───────────────────────────────────────────── */
  function togglePanel() {
    var panel = $('bonus-panel');
    var card  = $('bonus-entry-card');
    var label = $('bonus-card-link-text');
    if (!panel) return;

    var willOpen = panel.hidden;
    panel.hidden = !willOpen;

    if (card)  card.setAttribute('aria-expanded', String(willOpen));
    if (label) label.textContent = willOpen ? 'Close bonus' : 'Open bonus';

    if (willOpen) {
      if (_hasStarted) {
        showBonusSelect();
      } else {
        showBonusIntro();
      }
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } else {
      clearPendingDrops();
    }
  }

  function parkTasbeehView() {
    var panel = $('bonus-panel');
    var tas = $('bonus-tasbeeh');
    if (tas) {
      tas.hidden = true;
      if (panel && tas.parentNode !== panel) {
        panel.appendChild(tas);
      }
    }
  }

  function restoreOptionButtons() {
    var listEl = $('bonus-options');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.bonus-option-btn');
    buttons.forEach(function (btn) {
      btn.hidden = false;
    });
  }

  function renderOptions() {
    var listEl = $('bonus-options');
    if (!listEl) return;
    parkTasbeehView();
    listEl.innerHTML = '';

    _items.forEach(function (item, idx) {
      var entry = document.createElement('div');
      entry.className = 'bonus-entry';
      entry.setAttribute('data-dhikr-id', item.id);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bonus-option-btn' + (_active === item.id ? ' is-active' : '');
      btn.setAttribute('data-dhikr-id', item.id);
      btn.setAttribute('aria-current', _active === item.id ? 'true' : 'false');

      var num = document.createElement('span');
      num.className = 'bonus-option-index';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(idx + 1).padStart(2, '0');

      var meta = document.createElement('span');
      meta.className = 'bonus-option-meta';

      var phrase = document.createElement('span');
      phrase.className = 'bonus-option-phrase';
      phrase.textContent = item.phrase || '';

      var sub = document.createElement('span');
      sub.className = 'bonus-option-sub';
      sub.textContent = item.source || item.meaning || '';

      meta.appendChild(phrase);
      if (sub.textContent) meta.appendChild(sub);

      btn.appendChild(num);
      btn.appendChild(meta);

      btn.addEventListener('click', function () {
        showTasbeeh(item.id);
      });

      entry.appendChild(btn);
      listEl.appendChild(entry);
    });
  }

  function updateActiveOptionUI() {
    var listEl = $('bonus-options');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.bonus-option-btn');
    buttons.forEach(function (btn) {
      var id = btn.getAttribute('data-dhikr-id');
      var active = id === _active;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    });
  }

  /* ── Screens ────────────────────────────────────────────────── */
  function showBonusIntro() {
    clearPendingDrops();
    _active = null;
    restoreOptionButtons();
    parkTasbeehView();
    var intro = $('bonus-intro');
    var sel   = $('bonus-select');
    if (intro) intro.hidden = false;
    if (sel)   sel.hidden   = true;
    updateActiveOptionUI();
  }

  function startBonus() {
    _hasStarted = true;
    showBonusSelect();
  }

  function showBonusSelect() {
    clearPendingDrops();
    _active = null;
    restoreOptionButtons();
    parkTasbeehView();
    var intro = $('bonus-intro');
    var sel   = $('bonus-select');
    if (intro) intro.hidden = _hasStarted;
    if (sel)   sel.hidden   = !_hasStarted;
    updateActiveOptionUI();
  }

  function showTasbeeh(type) {
    var d = _data[type];
    if (!d) return;

    clearPendingDrops();
    _active = type;
    _hasStarted = true;

    var intro  = $('bonus-intro');
    var sel    = $('bonus-select');
    var listEl = $('bonus-options');
    var tas    = $('bonus-tasbeeh');
    if (intro) intro.hidden = true;
    if (sel)   sel.hidden   = false;

    restoreOptionButtons();
    if (listEl && tas) {
      var entries = listEl.querySelectorAll('.bonus-entry');
      var targetEntry = null;
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].getAttribute('data-dhikr-id') === type) {
          targetEntry = entries[i];
          break;
        }
      }
      if (targetEntry) {
        var btn = targetEntry.querySelector('.bonus-option-btn');
        if (btn) btn.hidden = true;
        targetEntry.appendChild(tas);
      }
    }
    if (tas) tas.hidden = false;

    var phraseEl  = $('tasbeeh-phrase');
    var meaningEl = $('tasbeeh-meaning');
    var virtueEl  = $('tasbeeh-virtue');
    var sourceEl  = $('tasbeeh-source');

    if (phraseEl)  phraseEl.textContent  = d.phrase || '';
    if (meaningEl) meaningEl.textContent = d.meaning || '';
    if (virtueEl) {
      virtueEl.hidden = !d.virtue;
      virtueEl.textContent = d.virtue || '';
    }
    if (sourceEl) {
      sourceEl.hidden = !d.source;
      sourceEl.textContent = d.source || '';
    }

    var hint = $('drop-tap-hint');
    if (hint) hint.style.opacity = '';

    resetDropVisual();
    updateCounterUI();
    updateCompletionUI();
    hideResetConfirm();
    updateActiveOptionUI();

    if (tas) {
      setTimeout(function () {
        var rect = tas.getBoundingClientRect();
        if (rect.top < 84 || rect.top > window.innerHeight * 0.7) {
          tas.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 40);
    }
  }

  /* ── Counter ────────────────────────────────────────────────── */
  function getCount() {
    return _active ? (_counts[_active] || 0) : 0;
  }

  function incrementCount() {
    if (!_active || _counts[_active] >= MAX_COUNT) return;
    _counts[_active]++;
    updateCounterUI();
    updateCompletionUI();
  }

  function updateCounterUI() {
    var el = $('tasbeeh-count');
    if (el) el.textContent = getCount() + ' / ' + MAX_COUNT;
  }

  function updateCompletionUI() {
    var done  = getCount() >= MAX_COUNT;
    var comp  = $('tasbeeh-complete');
    var area  = $('tasbeeh-drop-area');
    var hint  = $('drop-tap-hint');
    var reset = $('tasbeeh-reset');

    if (comp)  comp.hidden              = !done;
    if (area)  area.style.pointerEvents = done ? 'none' : '';
    if (hint)  hint.style.opacity       = done ? '0' : '';
    if (reset) reset.style.opacity      = done ? '1' : '';
  }

  /* ── Drop animation ─────────────────────────────────────────── */
  function resetDropVisual() {
    clearPendingDrops();
    var ripple = $('drop-ripple');
    if (ripple) {
      ripple.classList.remove('ripple-spread');
      void ripple.offsetWidth;
    }
  }

  function fireRipple(durationMs) {
    var ripple = $('drop-ripple');
    if (!ripple) return;
    var rippleMs = Math.max(240, Math.min(680, Math.round(durationMs * 0.5)));
    ripple.classList.remove('ripple-spread');
    ripple.style.animationDuration = rippleMs + 'ms';
    void ripple.offsetWidth;
    ripple.classList.add('ripple-spread');
  }

  function triggerDrop() {
    if (!_active) return;
    if (getCount() + _inFlight >= MAX_COUNT) return;

    var now = Date.now();
    var dt  = _lastTapTime ? (now - _lastTapTime) : CYCLE_MS;
    _lastTapTime = now;

    // Match falling speed to tap pace
    var cycleMs = Math.max(MIN_CYCLE_MS, Math.min(CYCLE_MS, dt));
    var fallMs  = Math.round(cycleMs * IMPACT_RATIO);

    // Ensure consecutive droplets never overtake an earlier droplet in flight
    if (_lastImpactTime > now) {
      var impactAt = Math.max(now + fallMs, _lastImpactTime + 55);
      fallMs  = impactAt - now;
      cycleMs = Math.round(fallMs / IMPACT_RATIO);
    }
    _lastImpactTime = now + fallMs;
    _inFlight++;

    var hint      = $('drop-tap-hint');
    var restDrop  = $('droplet');
    var container = document.querySelector('.drop-container');

    if (hint && hint.style.opacity !== '0') hint.style.opacity = '0';
    if (restDrop) restDrop.style.opacity = '0';

    var dropEl = null;
    if (container) {
      dropEl = document.createElement('div');
      dropEl.className = 'droplet droplet-clone drop-fall';
      dropEl.setAttribute('aria-hidden', 'true');
      dropEl.style.animationDuration = cycleMs + 'ms';
      container.appendChild(dropEl);
    }

    // ── IMPACT MOMENT (48 % of cycleMs) ──
    var tImpact = setTimeout(function () {
      playTap();
      incrementCount();
      fireRipple(cycleMs);
    }, fallMs);
    _pendingTimers.push(tImpact);

    // ── END OF CYCLE ──
    var tEnd = setTimeout(function () {
      if (dropEl && dropEl.parentNode) {
        dropEl.parentNode.removeChild(dropEl);
      }
      _inFlight = Math.max(0, _inFlight - 1);
      if (_inFlight === 0 && restDrop && getCount() < MAX_COUNT) {
        restDrop.style.opacity = '';
      }
    }, cycleMs);
    _pendingTimers.push(tEnd);
  }

  /* ── Reset with confirmation ────────────────────────────────── */
  function showResetConfirm() {
    var conf    = $('tasbeeh-reset-confirm');
    var resetBt = $('tasbeeh-reset');
    if (conf)    conf.hidden    = false;
    if (resetBt) resetBt.hidden = true;

    if (_resetConfirmTimer) clearTimeout(_resetConfirmTimer);
    _resetConfirmTimer = setTimeout(hideResetConfirm, 4000);
  }

  function hideResetConfirm() {
    var conf    = $('tasbeeh-reset-confirm');
    var resetBt = $('tasbeeh-reset');
    if (conf)    conf.hidden    = true;
    if (resetBt) resetBt.hidden = false;
    if (_resetConfirmTimer) { clearTimeout(_resetConfirmTimer); _resetConfirmTimer = null; }
  }

  function doReset() {
    if (!_active) return;
    clearPendingDrops();
    _counts[_active] = 0;
    updateCounterUI();
    updateCompletionUI();
    resetDropVisual();
    hideResetConfirm();

    var hint = $('drop-tap-hint');
    if (hint) hint.style.opacity = '';
  }

  /* ── Mute toggle ────────────────────────────────────────────── */
  function toggleMute() {
    _muted = !_muted;
    var btn = $('tasbeeh-mute');
    if (btn) btn.classList.toggle('is-muted', _muted);
    if (btn) btn.setAttribute('aria-label', _muted ? 'Unmute sound' : 'Mute sound');
  }

  /* ── Init ───────────────────────────────────────────────────── */
  function init() {
    loadDhikrData();
    renderOptions();
    initAudio();

    var card = $('bonus-entry-card');
    if (card) {
      card.addEventListener('click', togglePanel);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePanel();
        }
      });
    }

    var startBtn = $('bonus-start-btn');
    if (startBtn) startBtn.addEventListener('click', startBonus);

    var back = $('tasbeeh-back');
    if (back) back.addEventListener('click', showBonusSelect);

    var area = $('tasbeeh-drop-area');
    if (area) {
      area.addEventListener('click', triggerDrop);
      area.addEventListener('keydown', function (e) {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); triggerDrop(); }
      });
      area.addEventListener('touchend', function (e) {
        e.preventDefault();
        triggerDrop();
      });
    }

    var muteBtn = $('tasbeeh-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleMute();
      });
    }

    var resetBtn = $('tasbeeh-reset');
    if (resetBtn) resetBtn.addEventListener('click', showResetConfirm);

    var yesBtn = $('tasbeeh-reset-yes');
    if (yesBtn) yesBtn.addEventListener('click', doReset);

    var noBtn = $('tasbeeh-reset-no');
    if (noBtn) noBtn.addEventListener('click', hideResetConfirm);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  root.NocturneTasbeeh = { reset: showBonusSelect };

})(typeof self !== 'undefined' ? self : this);
