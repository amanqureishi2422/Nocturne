/**
 * NOCTURNE — Meditation Module
 *
 * A gentle 3-minute breathing experience.
 * Breath rhythm: 4 s inhale / 5.5 s exhale (no holds).
 * Progress arc driven by setInterval; breath phases by class-switching CSS transitions.
 */

(function (root) {
  'use strict';

  /* ── Constants ──────────────────────────────────────────────── */
  var TOTAL_MS  = 3 * 60 * 1000;   // 180 000 ms
  var INHALE_MS = 4000;
  var EXHALE_MS = 5500;

  /* ── State ──────────────────────────────────────────────────── */
  var _phase        = 'idle';   // idle | breathing | complete
  var _startTime    = null;
  var _sessionTimer = null;
  var _breathTimer  = null;
  var _progTimer    = null;
  var _circumference = 0;

  /* ── Helpers ────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }

  function showScreen(name) {
    ['med-intro', 'med-breathing', 'med-complete'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = (id !== name);
    });
  }

  /* ── Progress arc ───────────────────────────────────────────── */
  function initArc() {
    var arc = $('med-arc-fill');
    if (!arc) return;
    var r = parseFloat(arc.getAttribute('r') || 90);
    _circumference = 2 * Math.PI * r;
    arc.style.strokeDasharray  = _circumference;
    arc.style.strokeDashoffset = _circumference;  // starts empty
  }

  function setArcProgress(pct) {
    var arc = $('med-arc-fill');
    if (!arc || _circumference === 0) return;
    arc.style.strokeDashoffset = (_circumference * (1 - Math.min(pct, 1))).toFixed(2);
  }

  /* ── Breath cycle ───────────────────────────────────────────── */
  function beginInhale() {
    if (_phase !== 'breathing') return;
    var circle = $('med-circle');
    var label  = $('med-breath-label');
    if (label)  label.textContent = 'Breathe in';
    if (circle) { circle.classList.remove('exhale'); circle.classList.add('inhale'); }
    _breathTimer = setTimeout(beginExhale, INHALE_MS);
  }

  function beginExhale() {
    if (_phase !== 'breathing') return;
    var circle = $('med-circle');
    var label  = $('med-breath-label');
    if (label)  label.textContent = 'Breathe out';
    if (circle) { circle.classList.remove('inhale'); circle.classList.add('exhale'); }
    _breathTimer = setTimeout(beginInhale, EXHALE_MS);
  }

  /* ── Session lifecycle ──────────────────────────────────────── */
  function startSession() {
    _phase     = 'breathing';
    _startTime = Date.now();

    showScreen('med-breathing');

    // Update arc every 900 ms — subtle, not distracting
    _progTimer = setInterval(function () {
      setArcProgress((Date.now() - _startTime) / TOTAL_MS);
    }, 900);

    // End session after exactly 3 minutes
    _sessionTimer = setTimeout(endSession, TOTAL_MS);

    // Brief pause before first breath guide
    setTimeout(beginInhale, 350);
  }

  function endSession() {
    _phase = 'complete';
    clearTimers();
    setArcProgress(1);

    var circle = $('med-circle');
    if (circle) circle.classList.remove('inhale', 'exhale');

    showScreen('med-complete');
  }

  function resetSession() {
    _phase = 'idle';
    clearTimers();
    _startTime = null;

    var circle = $('med-circle');
    if (circle) circle.classList.remove('inhale', 'exhale');

    setArcProgress(0);
    showScreen('med-intro');
  }

  function clearTimers() {
    if (_sessionTimer) { clearTimeout(_sessionTimer);  _sessionTimer = null; }
    if (_breathTimer)  { clearTimeout(_breathTimer);   _breathTimer  = null; }
    if (_progTimer)    { clearInterval(_progTimer);     _progTimer    = null; }
  }

  /* ── Panel Toggle ───────────────────────────────────────────── */
  function togglePanel() {
    var panel = $('med-panel');
    var card  = $('med-entry-card');
    var label = $('med-card-link-text');
    if (!panel) return;

    var willOpen = panel.hidden;
    panel.hidden = !willOpen;

    if (card)  card.setAttribute('aria-expanded', String(willOpen));
    if (label) label.textContent = willOpen ? 'Close meditation' : 'Open meditation';

    if (willOpen) {
      resetSession();
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } else {
      resetSession();
    }
  }

  /* ── Init ───────────────────────────────────────────────────── */
  function init() {
    initArc();

    var card       = $('med-entry-card');
    var startBtn   = $('med-start-btn');
    var restartBtn = $('med-restart-btn');

    if (card) {
      card.addEventListener('click', togglePanel);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePanel();
        }
      });
    }

    if (startBtn)   startBtn.addEventListener('click',   startSession);
    if (restartBtn) restartBtn.addEventListener('click', resetSession);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  root.NocturneMeditation = { reset: resetSession, start: startSession };

})(typeof self !== 'undefined' ? self : this);
