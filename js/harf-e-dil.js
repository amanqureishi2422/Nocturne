/**
 * NOCTURNE — Harf-e-Dil (حرفِ دل) Module
 *
 * Dedicated Urdu poetry & shayari space.
 * Reads entries from NocturneConfig.harfEDil.items; keeps the poetry list
 * accessible below while any entry's reading view is open.
 */

(function (root) {
  'use strict';

  var _items = [];
  var _currentIndex = -1;

  function $(id) { return document.getElementById(id); }

  function getConfig() {
    var cfg = (root.NocturneConfig && root.NocturneConfig.harfEDil) || {};
    return {
      items: Array.isArray(cfg.items) ? cfg.items : []
    };
  }

  function updateActiveItem() {
    var listEl = $('harf-list');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.harf-item');
    buttons.forEach(function (btn, idx) {
      var active = idx === _currentIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    });
  }

  function parkDetailView() {
    var panel = $('harf-panel');
    var detailView = $('harf-detail-view');
    if (detailView) {
      detailView.hidden = true;
      if (panel && detailView.parentNode !== panel) {
        panel.appendChild(detailView);
      }
    }
  }

  function restoreListButtons() {
    var listEl = $('harf-list');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.harf-item');
    buttons.forEach(function (btn) {
      btn.hidden = false;
    });
  }

  function closeDetail() {
    var listView = $('harf-list-view');
    _currentIndex = -1;
    restoreListButtons();
    parkDetailView();
    if (listView) listView.hidden = false;
    updateActiveItem();
  }

  function showDetail(item, index) {
    var detailView = $('harf-detail-view');
    var listView = $('harf-list-view');
    var listEl = $('harf-list');
    var titleEl = $('harf-detail-title');
    var poetryEl = $('harf-detail-poetry');
    var poetEl = $('harf-detail-poet');
    var dividerEl = $('harf-detail-divider');

    if (!detailView || !item) return;

    _currentIndex = typeof index === 'number' ? index : _items.indexOf(item);

    if (titleEl) {
      titleEl.textContent = item.title || '';
      titleEl.hidden = !item.title;
    }

    if (poetryEl) {
      var rawLines = String(item.lines || item.text || '').split(/\r?\n/);
      poetryEl.innerHTML = '';
      rawLines.forEach(function (lineText) {
        if (lineText === '') {
          var gap = document.createElement('div');
          gap.className = 'harf-stanza-gap';
          gap.setAttribute('aria-hidden', 'true');
          poetryEl.appendChild(gap);
          return;
        }
        var p = document.createElement('p');
        p.className = 'harf-verse-line';
        p.setAttribute('dir', 'auto');
        p.textContent = lineText;
        poetryEl.appendChild(p);
      });
    }

    var poetText = item.poet || item.attribution || '';
    if (poetEl) {
      poetEl.hidden = !poetText;
      poetEl.textContent = poetText;
    }
    if (dividerEl) {
      dividerEl.hidden = !poetText;
    }

    if (listView) listView.hidden = false;

    restoreListButtons();
    var entryEl = listEl
      ? listEl.querySelector('.harf-entry[data-index="' + _currentIndex + '"]')
      : null;
    if (entryEl) {
      var itemBtn = entryEl.querySelector('.harf-item');
      if (itemBtn) itemBtn.hidden = true;
      entryEl.appendChild(detailView);
    }

    detailView.hidden = false;
    updateActiveItem();

    setTimeout(function () {
      var rect = detailView.getBoundingClientRect();
      if (rect.top < 84 || rect.top > window.innerHeight * 0.7) {
        detailView.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  }

  function renderList() {
    var listEl = $('harf-list');
    var hintEl = $('harf-list-hint');
    if (!listEl) return;

    parkDetailView();
    var cfg = getConfig();
    _items = cfg.items;
    listEl.innerHTML = '';

    if (!_items.length) {
      if (hintEl) hintEl.hidden = true;
      var empty = document.createElement('p');
      empty.className = 'harf-empty-note';
      empty.textContent = 'Poetry entries will rest here once added.';
      listEl.appendChild(empty);
      return;
    }

    if (hintEl) hintEl.hidden = false;

    _items.forEach(function (item, idx) {
      var entry = document.createElement('div');
      entry.className = 'harf-entry';
      entry.setAttribute('data-index', String(idx));

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'harf-item' + (idx === _currentIndex ? ' is-active' : '');
      btn.setAttribute('aria-current', idx === _currentIndex ? 'true' : 'false');

      var num = document.createElement('span');
      num.className = 'harf-item-index';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(idx + 1).padStart(2, '0');

      var meta = document.createElement('span');
      meta.className = 'harf-item-meta';

      var title = document.createElement('span');
      title.className = 'harf-item-title';
      title.setAttribute('dir', 'auto');
      title.textContent = item.title || ('Entry ' + (idx + 1));

      meta.appendChild(title);

      if (item.poet || item.subtitle) {
        var sub = document.createElement('span');
        sub.className = 'harf-item-sub';
        sub.setAttribute('dir', 'auto');
        sub.textContent = item.poet || item.subtitle;
        meta.appendChild(sub);
      }

      var arrow = document.createElement('span');
      arrow.className = 'harf-item-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2197';

      btn.appendChild(num);
      btn.appendChild(meta);
      btn.appendChild(arrow);

      btn.addEventListener('click', function () {
        showDetail(item, idx);
      });

      entry.appendChild(btn);
      listEl.appendChild(entry);
    });
  }

  function openPanel(shouldScroll) {
    var panel = $('harf-panel');
    var card = $('harf-entry-card');
    var label = $('harf-card-link-text');
    if (!panel) return;

    panel.hidden = false;
    if (card) card.setAttribute('aria-expanded', 'true');
    if (label) label.textContent = 'Close Harf-e-Dil';

    closeDetail();

    if (root.NocturneTracking && typeof root.NocturneTracking.trackHarfEDilOpen === 'function') {
      root.NocturneTracking.trackHarfEDilOpen();
    }

    if (shouldScroll) {
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  function togglePanel() {
    var panel = $('harf-panel');
    var card = $('harf-entry-card');
    var label = $('harf-card-link-text');
    if (!panel) return;

    var willOpen = panel.hidden;
    panel.hidden = !willOpen;

    if (card) card.setAttribute('aria-expanded', String(willOpen));
    if (label) label.textContent = willOpen ? 'Close Harf-e-Dil' : 'Open Harf-e-Dil';

    if (willOpen) {
      closeDetail();
      if (root.NocturneTracking && typeof root.NocturneTracking.trackHarfEDilOpen === 'function') {
        root.NocturneTracking.trackHarfEDilOpen();
      }
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  function init() {
    renderList();

    var card = $('harf-entry-card');
    if (card) {
      card.addEventListener('click', togglePanel);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePanel();
        }
      });
    }

    var backBtn = $('harf-back');
    if (backBtn) {
      backBtn.addEventListener('click', closeDetail);
    }

    var navLinks = document.querySelectorAll('.nav a[href="#harf-e-dil"], .mobile-nav a[href="#harf-e-dil"]');
    navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        openPanel(false);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  root.NocturneHarfEDil = {
    open: openPanel,
    showList: closeDetail,
    refresh: renderList
  };

})(typeof self !== 'undefined' ? self : this);
