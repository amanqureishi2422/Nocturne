/**
 * NOCTURNE — Supplications Module
 *
 * Continuous list + detail view for supplications configured in NocturneConfig.supplications.
 * Keeps the supplications list accessible and scrollable while any item is open.
 */

(function (root) {
  'use strict';

  var _items = [];
  var _folder = 'supplications/';
  var _currentIndex = -1;
  var _hasStarted = false;

  function $(id) { return document.getElementById(id); }

  function getSupplicationsConfig() {
    var cfg = (root.NocturneConfig && root.NocturneConfig.supplications) || {};
    return {
      folder: cfg.folder || 'supplications/',
      items: Array.isArray(cfg.items) ? cfg.items : []
    };
  }

  function buildImagePath(folder, file) {
    var base = folder.endsWith('/') ? folder : folder + '/';
    return base + encodeURIComponent(file);
  }

  function updateActiveListItem() {
    var listEl = $('supplications-list');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.supplication-item');
    buttons.forEach(function (btn, idx) {
      var active = idx === _currentIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    });
  }

  function parkDetailView() {
    var panel = $('supplications-panel');
    var detailView = $('supplications-detail-view');
    if (detailView) {
      detailView.hidden = true;
      if (panel && detailView.parentNode !== panel) {
        panel.appendChild(detailView);
      }
    }
  }

  function restoreListButtons() {
    var listEl = $('supplications-list');
    if (!listEl) return;
    var buttons = listEl.querySelectorAll('.supplication-item');
    buttons.forEach(function (btn) {
      btn.hidden = false;
    });
  }

  function closeDetail() {
    var introView = $('supplications-intro');
    var listView = $('supplications-list-view');
    _currentIndex = -1;
    restoreListButtons();
    parkDetailView();
    if (introView) introView.hidden = _hasStarted;
    if (listView) listView.hidden = !_hasStarted;
    updateActiveListItem();
  }

  function startSupplications() {
    _hasStarted = true;
    var introView = $('supplications-intro');
    var listView = $('supplications-list-view');
    if (introView) introView.hidden = true;
    if (listView) listView.hidden = false;
    closeDetail();
  }

  function showDetail(item, folder, index) {
    var introView = $('supplications-intro');
    var listView = $('supplications-list-view');
    var listEl = $('supplications-list');
    var detailView = $('supplications-detail-view');
    var refEl = $('supplication-detail-ref');
    var titleEl = $('supplication-detail-title');
    var artworkWrap = $('supplication-artwork-wrap');
    var imgEl = $('supplication-detail-img');
    var textWrap = $('supplication-text-wrap');
    var translitEl = $('supplication-detail-transliteration');
    var transEl = $('supplication-detail-translation');
    var metaWrap = $('supplication-detail-meta');
    var sourceEl = $('supplication-detail-source');
    var noteEl = $('supplication-detail-note');

    if (!detailView || !item) return;

    _currentIndex = typeof index === 'number' ? index : _items.indexOf(item);
    var hasImage = Boolean(item.file);

    if (refEl) refEl.textContent = item.reference || item.subtitle || '';
    if (titleEl) titleEl.textContent = item.title || '';

    if (hasImage) {
      if (artworkWrap) artworkWrap.hidden = false;
      if (textWrap) textWrap.hidden = true;
      if (imgEl) {
        imgEl.src = buildImagePath(folder, item.file);
        imgEl.alt = (item.title || 'Supplication') + (item.reference ? ' (' + item.reference + ')' : '');
      }
      if (translitEl) translitEl.textContent = '';
    } else {
      if (artworkWrap) artworkWrap.hidden = true;
      if (imgEl) {
        imgEl.removeAttribute('src');
        imgEl.alt = '';
      }
      if (textWrap) textWrap.hidden = false;
      if (translitEl) translitEl.textContent = item.transliteration || '';
    }

    var meaningText = item.translation || item.meaning || '';
    if (transEl) {
      transEl.textContent = meaningText ? '\u201C' + meaningText + '\u201D' : '';
    }

    var hasSource = Boolean(item.source);
    var hasNote = Boolean(item.note);

    if (sourceEl) {
      sourceEl.hidden = !hasSource;
      sourceEl.textContent = hasSource ? 'Source: ' + item.source : '';
    }
    if (noteEl) {
      noteEl.hidden = !hasNote;
      noteEl.textContent = hasNote ? item.note : '';
    }
    if (metaWrap) {
      metaWrap.hidden = !(hasSource || hasNote);
    }

    _hasStarted = true;
    if (introView) introView.hidden = true;
    if (listView) listView.hidden = false;

    restoreListButtons();
    var entryEl = listEl
      ? listEl.querySelector('.supplication-entry[data-index="' + _currentIndex + '"]')
      : null;
    if (entryEl) {
      var itemBtn = entryEl.querySelector('.supplication-item');
      if (itemBtn) itemBtn.hidden = true;
      entryEl.appendChild(detailView);
    }

    detailView.hidden = false;
    updateActiveListItem();

    setTimeout(function () {
      var rect = detailView.getBoundingClientRect();
      if (rect.top < 84 || rect.top > window.innerHeight * 0.7) {
        detailView.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  }

  function renderList() {
    var listEl = $('supplications-list');
    if (!listEl) return;

    parkDetailView();
    var cfg = getSupplicationsConfig();
    _folder = cfg.folder;
    _items = cfg.items;
    listEl.innerHTML = '';

    cfg.items.forEach(function (item, idx) {
      var entry = document.createElement('div');
      entry.className = 'supplication-entry';
      entry.setAttribute('data-index', String(idx));

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'supplication-item' + (idx === _currentIndex ? ' is-active' : '');
      btn.setAttribute('aria-current', idx === _currentIndex ? 'true' : 'false');

      var num = document.createElement('span');
      num.className = 'supplication-item-index';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(idx + 1).padStart(2, '0');

      var meta = document.createElement('span');
      meta.className = 'supplication-item-meta';

      var title = document.createElement('span');
      title.className = 'supplication-item-title';
      title.textContent = item.title;

      var ref = document.createElement('span');
      ref.className = 'supplication-item-ref';
      ref.textContent = item.reference || item.subtitle || item.source || '';

      meta.appendChild(title);
      meta.appendChild(ref);

      var arrow = document.createElement('span');
      arrow.className = 'supplication-item-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2197';

      btn.appendChild(num);
      btn.appendChild(meta);
      btn.appendChild(arrow);

      btn.addEventListener('click', function () {
        showDetail(item, _folder, idx);
      });

      entry.appendChild(btn);
      listEl.appendChild(entry);
    });
  }

  function openPanel(shouldScroll) {
    var panel = $('supplications-panel');
    var card = $('supplications-entry-card');
    var label = $('supplications-card-link-text');
    if (!panel) return;

    panel.hidden = false;
    if (card) card.setAttribute('aria-expanded', 'true');
    if (label) label.textContent = 'Close supplications';

    closeDetail();

    if (shouldScroll) {
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  function togglePanel() {
    var panel = $('supplications-panel');
    var card = $('supplications-entry-card');
    var label = $('supplications-card-link-text');
    if (!panel) return;

    var willOpen = panel.hidden;
    panel.hidden = !willOpen;

    if (card) card.setAttribute('aria-expanded', String(willOpen));
    if (label) label.textContent = willOpen ? 'Close supplications' : 'Open supplications';

    if (willOpen) {
      closeDetail();
      setTimeout(function () {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }

  function init() {
    renderList();

    var card = $('supplications-entry-card');
    if (card) {
      card.addEventListener('click', togglePanel);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePanel();
        }
      });
    }

    var startBtn = $('supplications-start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', startSupplications);
    }

    var backBtn = $('supplication-back');
    if (backBtn) {
      backBtn.addEventListener('click', closeDetail);
    }

    // Clicking Supplications in desktop or mobile nav opens the list directly
    var navLinks = document.querySelectorAll('.nav a[href="#supplications"], .mobile-nav a[href="#supplications"]');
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

  root.NocturneSupplications = {
    open: openPanel,
    showList: closeDetail
  };

})(typeof self !== 'undefined' ? self : this);
