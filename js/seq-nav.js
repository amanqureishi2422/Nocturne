/**
 * NOCTURNE — Reusable Sequential Navigation Helper
 *
 * Provides consistent Previous / Next navigation and subtle position display
 * for any list-to-detail section (Supplications, Bonus Tasbeeh, future lists).
 */

(function (root) {
  'use strict';

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Scroll a detail container back to a clean starting position when switching items.
   */
  function scrollToDetailTop(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    var rect = el.getBoundingClientRect();
    // Scroll if the top of the detail view is above the sticky header or out of view
    if (rect.top < 80 || rect.top > window.innerHeight * 0.65) {
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }

  /**
   * Create a sequential navigator bound to Previous / Next buttons.
   *
   * @param {Object} opts
   * @param {HTMLElement} opts.prevBtn
   * @param {HTMLElement} opts.nextBtn
   * @param {HTMLElement} [opts.counterEl]
   * @param {Function} opts.getCount  - returns total items in current list
   * @param {Function} opts.getIndex  - returns current 0-based index (or -1)
   * @param {Function} opts.onSelect  - called with (nextIndex)
   * @returns {{ update: Function }}
   */
  function create(opts) {
    if (!opts) return { update: function () {} };

    var prevBtn = opts.prevBtn;
    var nextBtn = opts.nextBtn;
    var counterEl = opts.counterEl;
    var getCount = opts.getCount || function () { return 0; };
    var getIndex = opts.getIndex || function () { return -1; };
    var onSelect = opts.onSelect || function () {};

    function update() {
      var count = Number(getCount()) || 0;
      var idx = Number(getIndex());
      var valid = idx >= 0 && idx < count;

      var canPrev = valid && idx > 0;
      var canNext = valid && idx < count - 1;

      if (prevBtn) {
        prevBtn.disabled = !canPrev;
        prevBtn.setAttribute('aria-disabled', String(!canPrev));
      }
      if (nextBtn) {
        nextBtn.disabled = !canNext;
        nextBtn.setAttribute('aria-disabled', String(!canNext));
      }
      if (counterEl) {
        counterEl.textContent = valid ? (idx + 1) + ' / ' + count : '';
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        var idx = Number(getIndex());
        if (idx > 0) {
          onSelect(idx - 1);
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        var count = Number(getCount()) || 0;
        var idx = Number(getIndex());
        if (idx >= 0 && idx < count - 1) {
          onSelect(idx + 1);
        }
      });
    }

    update();
    return { update: update };
  }

  root.NocturneSeqNav = {
    create: create,
    scrollToDetailTop: scrollToDetailTop
  };

})(typeof self !== 'undefined' ? self : this);
