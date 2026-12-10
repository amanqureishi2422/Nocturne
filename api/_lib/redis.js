/**
 * NOCTURNE — Upstash Redis REST Client (Zero-Dependency)
 *
 * Uses UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from environment variables.
 * Compatible with both local Node.js (server.js) and Vercel Serverless Functions.
 */

'use strict';

function getRedisConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) {
    throw new Error('Upstash Redis environment variables (UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN) are not configured.');
  }
  return { url, token };
}

async function cmd(args) {
  const { url, token } = getRedisConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args)
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Redis request failed (${res.status}): ${text.slice(0, 160)}`);
  }

  const data = await res.json();
  if (data && data.error) {
    throw new Error(`Redis error: ${data.error}`);
  }
  return data ? data.result : null;
}

async function getJson(key) {
  const raw = await cmd(['GET', key]);
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

async function setJson(key, value, ttlSeconds) {
  const serialized = JSON.stringify(value);
  if (ttlSeconds && ttlSeconds > 0) {
    return cmd(['SET', key, serialized, 'EX', String(Math.ceil(ttlSeconds))]);
  }
  return cmd(['SET', key, serialized]);
}

async function setNx(key, value, ttlSeconds) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  const args = ['SET', key, serialized];
  if (ttlSeconds && ttlSeconds > 0) {
    args.push('EX', String(Math.ceil(ttlSeconds)));
  }
  args.push('NX');
  const result = await cmd(args);
  return result === 'OK';
}

async function del(key) {
  return cmd(['DEL', key]);
}

async function incrWithExpiry(key, windowSeconds) {
  const count = await cmd(['INCR', key]);
  if (Number(count) === 1 && windowSeconds > 0) {
    await cmd(['EXPIRE', key, String(Math.ceil(windowSeconds))]);
  }
  return Number(count) || 0;
}

async function ttl(key) {
  const seconds = await cmd(['TTL', key]);
  return Number(seconds);
}

module.exports = {
  cmd,
  getJson,
  setJson,
  setNx,
  del,
  incrWithExpiry,
  ttl
};
