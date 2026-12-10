/**
 * NOCTURNE — Zero-Dependency Local Dev Server
 * Built with Node.js core modules (no npm install required).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const DEFAULT_PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8080;
const ROOT_DIR = __dirname;

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const raw = fs.readFileSync(envPath, 'utf8');
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) return;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    });
  } catch (e) {
    console.warn('[Nocturne] Could not parse .env:', e.message);
  }
}

loadDotEnv();

const API_ROUTES = {
  '/api/session': () => require('./api/session'),
  '/api/otp/send': () => require('./api/otp/send'),
  '/api/otp/verify': () => require('./api/otp/verify'),
  '/api/auth/password': () => require('./api/auth/password'),
  '/api/activity': () => require('./api/activity')
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8'
};

function createServer(port) {
  const server = http.createServer((req, res) => {
    // Parse URL and sanitize path
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(parsedUrl.pathname);

    // Handle API routes locally using the same Vercel serverless handlers
    if (pathname.startsWith('/api/')) {
      const loader = API_ROUTES[pathname];
      if (!loader) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'API endpoint not found.' }));
        return;
      }
      Promise.resolve(loader()(req, res)).catch((err) => {
        console.error('[Nocturne API Error]', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      });
      return;
    }

    // Never serve .env or private files as static assets
    if (pathname.includes('/.env') || pathname.startsWith('/.git')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }

    // Default to index.html for root
    if (pathname === '/' || pathname === '') {
      pathname = '/index.html';
    }

    const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
    const filePath = path.join(ROOT_DIR, safePath);

    // Security: prevent directory traversal outside ROOT_DIR
    if (!filePath.startsWith(ROOT_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err) {
        if (err.code === 'ENOENT') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`404 Not Found: ${pathname}`);
        } else {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`500 Server Error: ${err.message}`);
        }
        return;
      }

      // If directory requested, look for index.html inside it
      if (stats.isDirectory()) {
        const dirIndex = path.join(filePath, 'index.html');
        fs.stat(dirIndex, (accessErr, indexStats) => {
          if (!accessErr && indexStats.isFile()) {
            serveFile(dirIndex, indexStats, req, res);
          } else {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 Not Found');
          }
        });
        return;
      }

      serveFile(filePath, stats, req, res);
    });
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const nextPort = port + 1;
      console.warn(`[Nocturne] Port ${port} is in use, trying http://localhost:${nextPort}/ ...`);
      createServer(nextPort);
    } else {
      console.error('[Nocturne] Server error:', err);
    }
  });

  server.listen(port, () => {
    console.log('\n✦ NOCTURNE — Local Development Server');
    console.log(`✦ Server running at: http://localhost:${port}/`);
    console.log('✦ Serving index.html and static assets without build dependencies.');
    console.log('✦ Press Ctrl+C to stop the server.\n');
  });
}

function parseByteRange(rangeHeader, fileSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) {
    return null;
  }

  const rangeSpec = rangeHeader.slice(6).split(',')[0].trim();
  const dashIndex = rangeSpec.indexOf('-');
  if (dashIndex === -1) {
    return { invalid: true };
  }

  const startPart = rangeSpec.slice(0, dashIndex).trim();
  const endPart = rangeSpec.slice(dashIndex + 1).trim();

  if (startPart === '' && endPart === '') {
    return { invalid: true };
  }

  let start;
  let end;

  if (startPart === '') {
    // Suffix byte range: bytes=-N (last N bytes)
    const suffixLength = Number(endPart);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) {
      return { invalid: true };
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(startPart);
    if (!Number.isInteger(start) || start < 0) {
      return { invalid: true };
    }
    if (endPart === '') {
      end = fileSize - 1;
    } else {
      end = Number(endPart);
      if (!Number.isInteger(end) || end < start) {
        return { invalid: true };
      }
      end = Math.min(end, fileSize - 1);
    }
  }

  if (fileSize === 0 || start >= fileSize || start > end) {
    return { invalid: true };
  }

  return { start, end };
}

function serveFile(filePath, stats, req, res) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const fileSize = stats.size;
  const isHead = req.method === 'HEAD';
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const parsedRange = parseByteRange(rangeHeader, fileSize);
    if (!parsedRange || parsedRange.invalid) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
        'Accept-Ranges': 'bytes'
      });
      res.end();
      return;
    }

    const { start, end } = parsedRange;
    const chunkSize = end - start + 1;
    const headers = {
      'Content-Type': contentType,
      'Content-Length': chunkSize,
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache'
    };

    if (isHead) {
      res.writeHead(206, headers);
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('open', () => {
      res.writeHead(206, headers);
    });
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`500 Read Error: ${err.message}`);
      } else {
        res.destroy(err);
      }
    });
    res.on('close', () => {
      stream.destroy();
    });
    stream.pipe(res);
    return;
  }

  const headers = {
    'Content-Type': contentType,
    'Content-Length': fileSize,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache'
  };

  if (isHead) {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('open', () => {
    res.writeHead(200, headers);
  });
  stream.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`500 Read Error: ${err.message}`);
    } else {
      res.destroy(err);
    }
  });
  res.on('close', () => {
    stream.destroy();
  });
  stream.pipe(res);
}

createServer(DEFAULT_PORT);
