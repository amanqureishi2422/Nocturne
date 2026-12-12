/**
 * NOCTURNE — Service Worker
 *
 * - Caches the lightweight app shell for offline PWA startup.
 * - Serves explicitly downloaded videos from `nocturne-videos-v1` (with HTTP Range support).
 * - Never auto-downloads or auto-caches videos or audio files.
 * - Never deletes `nocturne-videos-v1` during app updates.
 */

'use strict';

const SHELL_CACHE = 'nocturne-shell-v7';
const VIDEO_CACHE = 'nocturne-videos-v1';

const APP_SHELL_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/meditation.css',
  './css/tasbeeh.css',
  './css/supplications.css',
  './css/harf-e-dil.css',
  './js/config.js',
  './js/tracking.js',
  './js/auidox.js',
  './js/sleep-player.js',
  './js/meditation.js',
  './js/tasbeeh.js',
  './js/supplications.js',
  './js/harf-e-dil.js',
  './js/video-cache.js',
  './js/offline-auth.js',
  './js/pwa-manager.js',
  './js/main.js',
  './assets/images/favicon.svg',
  './assets/images/icon-192.png',
  './assets/images/icon-512.png',
  './assets/images/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => {
      return cache.addAll(APP_SHELL_URLS);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          // Preserve VIDEO_CACHE and any other user data; only prune older shell caches
          if (key.startsWith('nocturne-shell-') && key !== SHELL_CACHE) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isAudioRequest(pathname) {
  const lower = pathname.toLowerCase();
  return (
    lower.includes('/songs/') ||
    lower.includes('/no%20sleep/') ||
    lower.includes('/no sleep/') ||
    lower.includes('/sounds/') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.wav')
  );
}

function isVideoRequest(pathname) {
  const lower = pathname.toLowerCase();
  return (
    lower.includes('/quran%20videos/') ||
    lower.includes('/quran videos/') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm')
  );
}

async function buildRangeResponse(cachedResponse, rangeHeader) {
  const blob = await cachedResponse.blob();
  const totalSize = blob.size;
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
  if (!match) {
    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': cachedResponse.headers.get('Content-Type') || 'video/mp4',
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalSize}` }
    });
  }

  const sliced = blob.slice(start, end + 1);
  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cachedResponse.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': String(sliced.size),
      'Accept-Ranges': 'bytes'
    }
  });
}

async function handleVideoRequest(request) {
  const videoCache = await caches.open(VIDEO_CACHE);
  const cached = await videoCache.match(request.url, { ignoreVary: true });

  if (cached) {
    const rangeHeader = request.headers.get('Range');
    if (rangeHeader) {
      return buildRangeResponse(cached, rangeHeader);
    }
    return cached;
  }

  // Not downloaded yet: pass through to network without auto-caching
  return fetch(request);
}

async function handleAppShellRequest(request) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
      const cache = await caches.open(SHELL_CACHE);
      cache.put(request, networkResponse.clone()).catch(() => {});
    }
    return networkResponse;
  } catch (err) {
    const cache = await caches.open(SHELL_CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache or intercept authentication, OTP, session, or activity API calls
  if (url.pathname.startsWith('/api/')) return;

  // Audio remains completely untouched (direct play, never cached by SW)
  if (isAudioRequest(url.pathname)) return;

  if (isVideoRequest(url.pathname)) {
    event.respondWith(handleVideoRequest(request));
    return;
  }

  event.respondWith(handleAppShellRequest(request));
});
