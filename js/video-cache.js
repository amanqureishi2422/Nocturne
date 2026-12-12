/**
 * NOCTURNE — Offline Video Cache & Verification Manager
 *
 * Manages explicit user-initiated video downloads using:
 * - Fetch API streaming for real-time bytes, percentage, and speed
 * - AbortController for cancellation
 * - Cache Storage (`nocturne-videos-v1`) for video files
 * - IndexedDB (`nocturne-media-db`) for download metadata & verification
 * - navigator.storage.persist() & estimate() where supported
 */

(function (root) {
  'use strict';

  var VIDEO_CACHE_NAME = 'nocturne-videos-v1';
  var DB_NAME = 'nocturne-media-db';
  var DB_VERSION = 1;
  var STORE_NAME = 'videos';

  var _dbPromise = null;
  var _activeDownloads = {};

  function normalizeUrl(videoPath) {
    if (!videoPath) return '';
    try {
      return new URL(encodeURI(videoPath), root.location.href).href;
    } catch (e) {
      return encodeURI(videoPath);
    }
  }

  function extractFileName(videoPath) {
    if (!videoPath) return 'video.mp4';
    var clean = String(videoPath).split('?')[0].split('#')[0];
    var parts = clean.split('/');
    var last = parts[parts.length - 1];
    try {
      return decodeURIComponent(last || 'video.mp4');
    } catch (e) {
      return last || 'video.mp4';
    }
  }

  function formatBytes(bytes) {
    var n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '0 MB';
    if (n < 1024 * 1024) {
      return Math.max(0, Math.round(n / 1024)) + ' KB';
    }
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function formatSpeed(bytesPerSec) {
    var n = Number(bytesPerSec);
    if (!Number.isFinite(n) || n <= 0) return '0.0 MB/s';
    if (n < 1024 * 1024) {
      return Math.round(n / 1024) + ' KB/s';
    }
    return (n / (1024 * 1024)).toFixed(1) + ' MB/s';
  }

  function isInsecureHttpContext() {
    if (typeof window === 'undefined') return false;
    if (window.isSecureContext === false) return true;
    var proto = window.location && window.location.protocol;
    var host = window.location && window.location.hostname;
    if (proto === 'http:' && host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') {
      return true;
    }
    return false;
  }

  function getSupportStatus() {
    var hasCacheStorage = typeof caches !== 'undefined';
    var hasIndexedDb = typeof indexedDB !== 'undefined';
    var hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    var hasFetch = typeof fetch === 'function';

    if (isInsecureHttpContext() && !hasCacheStorage) {
      return {
        supported: false,
        reason: 'insecure-context',
        hasCacheStorage: false,
        hasIndexedDb: hasIndexedDb,
        hasServiceWorker: hasServiceWorker,
        message: 'Offline video saving requires HTTPS (or localhost). You are viewing this site over an insecure HTTP connection, so the browser blocks Cache Storage.'
      };
    }

    if (!hasCacheStorage || !hasIndexedDb || !hasFetch) {
      return {
        supported: false,
        reason: 'unsupported-browser',
        hasCacheStorage: hasCacheStorage,
        hasIndexedDb: hasIndexedDb,
        hasServiceWorker: hasServiceWorker,
        message: 'Cache Storage or IndexedDB is unavailable in this browser.'
      };
    }

    return {
      supported: true,
      reason: 'ok',
      hasCacheStorage: true,
      hasIndexedDb: true,
      hasServiceWorker: hasServiceWorker,
      message: ''
    };
  }

  function isSupported() {
    return getSupportStatus().supported;
  }

  /* ── IndexedDB ──────────────────────────────────────────────────────── */
  function openDb() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not supported in this browser.'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = function (event) {
        resolve(event.target.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('Failed to open IndexedDB.'));
      };
    });
    return _dbPromise;
  }

  function getRecord(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, 'readonly');
        var store = tx.objectStore(STORE_NAME);
        var req = store.get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return null; });
  }

  function putRecord(record) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        var req = store.put(record);
        req.onsuccess = function () { resolve(record); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function deleteRecord(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        var req = store.delete(id);
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () {});
  }

  /* ── Storage Estimate & Persistence ─────────────────────────────────── */
  function getStorageEstimate() {
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') {
      return Promise.resolve({ supported: false, usage: 0, quota: 0, available: Infinity });
    }
    return navigator.storage.estimate().then(function (est) {
      var usage = Number(est.usage) || 0;
      var quota = Number(est.quota) || 0;
      return {
        supported: true,
        usage: usage,
        quota: quota,
        available: quota > 0 ? Math.max(0, quota - usage) : Infinity
      };
    }).catch(function () {
      return { supported: false, usage: 0, quota: 0, available: Infinity };
    });
  }

  function requestPersistence() {
    if (!navigator.storage || typeof navigator.storage.persist !== 'function') {
      return Promise.resolve({ supported: false, persisted: false });
    }
    return navigator.storage.persist().then(function (persisted) {
      var granted = Boolean(persisted);
      if (!granted) {
        console.warn('[Nocturne] Persistent storage permission was not granted; continuing with standard browser storage.');
      }
      return { supported: true, persisted: granted };
    }).catch(function (err) {
      console.warn('[Nocturne] Persistent storage request failed; continuing with standard browser storage:', err);
      return { supported: true, persisted: false };
    });
  }

  /* ── Verification (Cache Storage + IndexedDB) ───────────────────────── */
  function verifyVideo(id, videoPath) {
    var url = normalizeUrl(videoPath);
    var fileName = extractFileName(videoPath);

    if (!isSupported() || !url) {
      return Promise.resolve({ downloaded: false, reason: 'unsupported', url: url, fileName: fileName });
    }

    return Promise.all([
      caches.open(VIDEO_CACHE_NAME).then(function (cache) {
        return cache.match(url, { ignoreVary: true });
      }),
      getRecord(id)
    ]).then(function (results) {
      var cachedResponse = results[0];
      var record = results[1];

      if (!cachedResponse) {
        // Cache entry missing: clear stale IndexedDB flag if present
        if (record) {
          return deleteRecord(id).then(function () {
            return { downloaded: false, reason: 'missing-cache', url: url, fileName: fileName };
          });
        }
        return { downloaded: false, reason: 'not-downloaded', url: url, fileName: fileName };
      }

      return cachedResponse.blob().then(function (blob) {
        var actualSize = blob ? blob.size : 0;
        var expectedSize = record && record.expectedSize ? Number(record.expectedSize) : 0;

        if (!actualSize || (expectedSize > 0 && actualSize !== expectedSize)) {
          // Incomplete or corrupted cache entry: clean up and require fresh download
          return caches.open(VIDEO_CACHE_NAME).then(function (cache) {
            return cache.delete(url);
          }).then(function () {
            return deleteRecord(id);
          }).then(function () {
            return { downloaded: false, reason: 'corrupted', url: url, fileName: fileName };
          });
        }

        // Valid cache entry exists
        var verifiedRecord = record && record.verified ? record : {
          id: id,
          url: url,
          fileName: fileName,
          status: 'downloaded',
          expectedSize: actualSize,
          downloadedSize: actualSize,
          verified: true,
          verifiedAt: Date.now(),
          updatedAt: Date.now()
        };

        return (record && record.verified ? Promise.resolve(record) : putRecord(verifiedRecord))
          .then(function () {
            return {
              downloaded: true,
              size: actualSize,
              url: url,
              fileName: fileName,
              metadata: verifiedRecord
            };
          });
      });
    }).catch(function () {
      return { downloaded: false, reason: 'error', url: url, fileName: fileName };
    });
  }

  /* ── Streaming Download ─────────────────────────────────────────────── */
  function mapDownloadError(err) {
    if (!err) return 'Download failed. Please try again.';
    if (err.name === 'AbortError') return 'Download cancelled.';
    if (err.name === 'QuotaExceededError' || err.code === 'INSUFFICIENT_STORAGE') {
      return 'Not enough storage space on your device to save this video.';
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'You appear to be offline. Connect to the internet and try again.';
    }
    if (err.message && err.message.indexOf('Failed to fetch') !== -1) {
      return 'Connection lost while downloading. Check your internet and try again.';
    }
    return err.message || 'Download failed. Please try again.';
  }

  function downloadVideo(opts) {
    var id = opts.id;
    var videoPath = opts.videoPath;
    var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : function () {};

    if (_activeDownloads[id]) {
      _activeDownloads[id].listeners.push(onProgress);
      return _activeDownloads[id].promise;
    }

    var url = normalizeUrl(videoPath);
    var fileName = extractFileName(videoPath);

    if (!isSupported()) {
      var support = getSupportStatus();
      return Promise.reject(new Error(support.message || 'Offline storage is unavailable in this browser.'));
    }

    var controller = new AbortController();
    var entry = {
      id: id,
      controller: controller,
      listeners: [onProgress],
      lastState: {
        fileName: fileName,
        receivedBytes: 0,
        totalBytes: 0,
        percent: null,
        speedBytesPerSec: 0,
        indeterminate: true
      },
      promise: null
    };
    _activeDownloads[id] = entry;

    function emitProgress(state) {
      entry.lastState = state;
      entry.listeners.forEach(function (fn) {
        try { fn(state); } catch (e) {}
      });
    }

    entry.promise = getStorageEstimate().then(function (est) {
      return fetch(url, { signal: controller.signal, cache: 'no-store' }).then(function (response) {
        if (!response.ok) {
          throw new Error('Could not download video (server status ' + response.status + ').');
        }

        var contentLengthHeader = response.headers.get('Content-Length');
        var parsedLength = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;
        var totalBytes = Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : 0;
        var contentType = response.headers.get('Content-Type') || 'video/mp4';

        if (totalBytes > 0 && est.supported && est.available < totalBytes) {
          controller.abort();
          var quotaErr = new Error('Not enough storage space on your device to save this video.');
          quotaErr.code = 'INSUFFICIENT_STORAGE';
          throw quotaErr;
        }

        if (!response.body || typeof response.body.getReader !== 'function') {
          // Fallback if ReadableStream is unavailable
          return response.blob().then(function (blob) {
            if (totalBytes > 0 && blob.size !== totalBytes) {
              throw new Error('Download was incomplete. Please try again.');
            }
            emitProgress({
              fileName: fileName,
              receivedBytes: blob.size,
              totalBytes: totalBytes || blob.size,
              percent: 100,
              speedBytesPerSec: 0,
              indeterminate: false
            });
            return { blob: blob, totalBytes: totalBytes || blob.size, contentType: contentType };
          });
        }

        var reader = response.body.getReader();
        var chunks = [];
        var receivedBytes = 0;
        var startTime = performance.now();
        var windowStartTime = startTime;
        var windowBytes = 0;
        var lastEmitTime = 0;
        var currentSpeed = 0;

        emitProgress({
          fileName: fileName,
          receivedBytes: 0,
          totalBytes: totalBytes,
          percent: totalBytes > 0 ? 0 : null,
          speedBytesPerSec: 0,
          indeterminate: totalBytes <= 0
        });

        function pump() {
          return reader.read().then(function (result) {
            if (result.done) {
              if (totalBytes > 0 && receivedBytes !== totalBytes) {
                throw new Error('Download was interrupted before completing.');
              }
              var totalElapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
              emitProgress({
                fileName: fileName,
                receivedBytes: receivedBytes,
                totalBytes: totalBytes,
                percent: totalBytes > 0 ? 100 : null,
                speedBytesPerSec: currentSpeed || (receivedBytes / totalElapsedSec),
                indeterminate: totalBytes <= 0
              });
              var blob = new Blob(chunks, { type: contentType });
              chunks.length = 0;
              return { blob: blob, totalBytes: totalBytes || blob.size, contentType: contentType };
            }

            var value = result.value;
            if (value && value.byteLength) {
              chunks.push(value);
              receivedBytes += value.byteLength;
              windowBytes += value.byteLength;
            }

            var now = performance.now();
            var windowElapsed = (now - windowStartTime) / 1000;
            if (windowElapsed >= 0.45) {
              currentSpeed = windowBytes / windowElapsed;
              windowStartTime = now;
              windowBytes = 0;
            } else if (currentSpeed === 0) {
              var totalElapsed = Math.max(0.1, (now - startTime) / 1000);
              currentSpeed = receivedBytes / totalElapsed;
            }

            if (now - lastEmitTime >= 110) {
              lastEmitTime = now;
              emitProgress({
                fileName: fileName,
                receivedBytes: receivedBytes,
                totalBytes: totalBytes,
                percent: totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null,
                speedBytesPerSec: currentSpeed,
                indeterminate: totalBytes <= 0
              });
            }

            return pump();
          });
        }

        return pump();
      });
    }).then(function (result) {
      var blob = result.blob;
      var expectedSize = result.totalBytes || blob.size;
      var cacheResponse = new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': result.contentType,
          'Content-Length': String(blob.size)
        }
      });

      return caches.open(VIDEO_CACHE_NAME).then(function (cache) {
        return cache.put(url, cacheResponse);
      }).then(function () {
        var record = {
          id: id,
          url: url,
          fileName: fileName,
          status: 'downloaded',
          expectedSize: expectedSize,
          downloadedSize: blob.size,
          verified: true,
          verifiedAt: Date.now(),
          updatedAt: Date.now()
        };
        return putRecord(record);
      }).then(function () {
        return verifyVideo(id, videoPath);
      }).then(function (verified) {
        if (!verified.downloaded) {
          throw new Error('Saved video could not be verified. Please try downloading again.');
        }
        return requestPersistence().then(function (persistStatus) {
          verified.persisted = persistStatus.persisted;
          return verified;
        });
      });
    }).catch(function (err) {
      var wrapped = new Error(mapDownloadError(err));
      wrapped.isCancelled = Boolean(err && err.name === 'AbortError');
      wrapped.original = err;
      throw wrapped;
    }).finally(function () {
      delete _activeDownloads[id];
    });

    return entry.promise;
  }

  function cancelDownload(id) {
    var active = _activeDownloads[id];
    if (active && active.controller) {
      active.controller.abort();
      return true;
    }
    return false;
  }

  function getActiveDownload(id) {
    return _activeDownloads[id] || null;
  }

  function getPlayableUrl(id, videoPath) {
    return verifyVideo(id, videoPath).then(function (status) {
      if (!status.downloaded) {
        throw new Error('This video is not available offline yet.');
      }
      return caches.open(VIDEO_CACHE_NAME).then(function (cache) {
        return cache.match(status.url, { ignoreVary: true });
      }).then(function (cachedResponse) {
        if (!cachedResponse) {
          throw new Error('Cached video file is missing.');
        }
        return cachedResponse.blob();
      }).then(function (blob) {
        return {
          objectUrl: URL.createObjectURL(blob),
          size: blob.size,
          fileName: status.fileName
        };
      });
    });
  }

  function removeVideo(id, videoPath) {
    var url = normalizeUrl(videoPath);
    return Promise.all([
      caches.open(VIDEO_CACHE_NAME).then(function (cache) {
        return url ? cache.delete(url) : false;
      }),
      deleteRecord(id)
    ]);
  }

  function hasAnyActiveDownload() {
    return Object.keys(_activeDownloads).length > 0 || Boolean(_activeQueue && _activeQueue.running);
  }

  /* ── Central Video Catalog & Sequential Bulk Queue ──────────────────── */
  var _activeQueue = null;

  function getCatalog() {
    var cfg = root.NocturneConfig || {};
    var items = [];
    var seenIds = {};

    if (cfg.moods && typeof cfg.moods === 'object') {
      Object.keys(cfg.moods).forEach(function (key) {
        var m = cfg.moods[key];
        if (m && m.hasVideo && m.videoPath) {
          var id = m.id || key;
          if (!seenIds[id]) {
            seenIds[id] = true;
            items.push({
              id: id,
              moodId: m.id || key,
              title: m.surah || m.label || id,
              subtitle: m.ayat || m.label || '',
              videoPath: m.videoPath,
              fileName: extractFileName(m.videoPath),
              aspectRatio: m.aspectRatio || '16/9'
            });
          }
        }
      });
    }

    if (Array.isArray(cfg.videos)) {
      cfg.videos.forEach(function (v, idx) {
        if (!v || !v.videoPath) return;
        var id = v.id || ('video-' + (idx + 1));
        if (!seenIds[id]) {
          seenIds[id] = true;
          items.push({
            id: id,
            moodId: v.moodId || null,
            title: v.title || extractFileName(v.videoPath),
            subtitle: v.subtitle || '',
            videoPath: v.videoPath,
            fileName: extractFileName(v.videoPath),
            aspectRatio: v.aspectRatio || '16/9'
          });
        }
      });
    }

    return items;
  }

  function verifyCatalog() {
    var catalog = getCatalog();
    return Promise.all(
      catalog.map(function (item) {
        return verifyVideo(item.id, item.videoPath).then(function (status) {
          return { item: item, status: status };
        });
      })
    );
  }

  function startBulkDownload(items, callbacks) {
    callbacks = callbacks || {};
    var onQueueUpdate = typeof callbacks.onQueueUpdate === 'function' ? callbacks.onQueueUpdate : function () {};
    var onItemProgress = typeof callbacks.onItemProgress === 'function' ? callbacks.onItemProgress : function () {};

    if (_activeQueue && _activeQueue.running) {
      return _activeQueue.promise;
    }

    var list = Array.isArray(items) ? items.slice() : [];
    var queue = {
      running: true,
      cancelled: false,
      currentId: null,
      states: {},
      completed: 0,
      total: list.length,
      promise: null
    };

    list.forEach(function (it) {
      queue.states[it.id] = {
        status: 'pending',
        fileName: it.fileName || extractFileName(it.videoPath),
        error: '',
        size: 0
      };
    });

    _activeQueue = queue;

    function emitQueue() {
      onQueueUpdate({
        running: queue.running,
        cancelled: queue.cancelled,
        completed: queue.completed,
        total: queue.total,
        currentId: queue.currentId,
        states: Object.assign({}, queue.states)
      });
    }

    emitQueue();

    queue.promise = getStorageEstimate().then(function (est) {
      if (est.supported && est.available <= 1024 * 1024) {
        throw new Error('Device storage is nearly full. Free up space before downloading.');
      }

      var chain = Promise.resolve();
      list.forEach(function (item) {
        chain = chain.then(function () {
          if (queue.cancelled) {
            if (queue.states[item.id].status === 'pending') {
              queue.states[item.id].status = 'cancelled';
            }
            return;
          }

          return verifyVideo(item.id, item.videoPath).then(function (status) {
            if (queue.cancelled) {
              queue.states[item.id].status = 'cancelled';
              return;
            }
            if (status.downloaded) {
              queue.states[item.id] = {
                status: 'downloaded',
                fileName: status.fileName,
                error: '',
                size: status.size
              };
              queue.completed += 1;
              emitQueue();
              return;
            }

            queue.currentId = item.id;
            queue.states[item.id] = {
              status: 'downloading',
              fileName: item.fileName || extractFileName(item.videoPath),
              error: '',
              size: 0
            };
            emitQueue();

            return downloadVideo({
              id: item.id,
              videoPath: item.videoPath,
              onProgress: function (progress) {
                onItemProgress(item.id, progress, {
                  completed: queue.completed,
                  total: queue.total
                });
              }
            }).then(function (verified) {
              queue.states[item.id] = {
                status: 'downloaded',
                fileName: verified.fileName,
                error: '',
                size: verified.size
              };
              queue.completed += 1;
              emitQueue();
            }).catch(function (err) {
              if (err && err.isCancelled) {
                queue.cancelled = true;
                queue.states[item.id] = {
                  status: 'cancelled',
                  fileName: item.fileName,
                  error: 'Cancelled',
                  size: 0
                };
              } else {
                queue.states[item.id] = {
                  status: 'failed',
                  fileName: item.fileName,
                  error: (err && err.message) || 'Download failed.',
                  size: 0
                };
              }
              emitQueue();
            });
          });
        });
      });

      return chain;
    }).catch(function (err) {
      list.forEach(function (item) {
        if (queue.states[item.id].status === 'pending') {
          queue.states[item.id] = {
            status: 'failed',
            fileName: item.fileName,
            error: (err && err.message) || 'Download failed.',
            size: 0
          };
        }
      });
    }).finally(function () {
      queue.running = false;
      queue.currentId = null;
      emitQueue();
      if (_activeQueue === queue) {
        _activeQueue = null;
      }
    });

    return queue.promise;
  }

  function cancelBulkDownload() {
    if (!_activeQueue) return false;
    _activeQueue.cancelled = true;
    if (_activeQueue.currentId) {
      cancelDownload(_activeQueue.currentId);
    }
    return true;
  }

  function isBulkDownloading() {
    return Boolean(_activeQueue && _activeQueue.running);
  }

  root.NocturneVideoCache = {
    isSupported: isSupported,
    getSupportStatus: getSupportStatus,
    formatBytes: formatBytes,
    formatSpeed: formatSpeed,
    extractFileName: extractFileName,
    getStorageEstimate: getStorageEstimate,
    requestPersistence: requestPersistence,
    verifyVideo: verifyVideo,
    downloadVideo: downloadVideo,
    cancelDownload: cancelDownload,
    getActiveDownload: getActiveDownload,
    hasAnyActiveDownload: hasAnyActiveDownload,
    getCatalog: getCatalog,
    verifyCatalog: verifyCatalog,
    startBulkDownload: startBulkDownload,
    cancelBulkDownload: cancelBulkDownload,
    isBulkDownloading: isBulkDownloading,
    getPlayableUrl: getPlayableUrl,
    removeVideo: removeVideo
  };

})(typeof self !== 'undefined' ? self : this);
