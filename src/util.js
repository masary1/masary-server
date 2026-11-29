'use strict';
const crypto = require('node:crypto');

// ---- password hashing (scrypt) ----
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const h = crypto.scryptSync(pw, salt, 32, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${h.toString('base64')}`;
}
function verifyPassword(pw, stored) {
  try {
    const [alg, N, r, p, s, h] = stored.split('$');
    if (alg !== 'scrypt') return false;
    const salt = Buffer.from(s, 'base64'), want = Buffer.from(h, 'base64');
    const got = crypto.scryptSync(pw, salt, want.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(got, want);
  } catch { return false; }
}

// ---- JWT HS256 ----
const b64u = (b) => Buffer.from(b).toString('base64url');
function signJwt(payload, secret, ttlSec) {
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSec };
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const data = head + '.' + b64u(JSON.stringify(body));
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return data + '.' + sig;
}
function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const sig = crypto.createHmac('sha256', secret).update(parts[0] + '.' + parts[1]).digest();
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== sig.length || !crypto.timingSafeEqual(given, sig)) return null;
  try {
    const body = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (!body.exp || body.exp < Math.floor(Date.now() / 1000)) return null;
    return body;
  } catch { return null; }
}

// ---- rate limiter (in memory, per key) ----
class RateLimiter {
  constructor() { this.hits = new Map(); }
  check(key, max, windowMs) {
    const now = Date.now();
    const arr = (this.hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) { this.hits.set(key, arr); return Math.ceil((windowMs - (now - arr[0])) / 1000); }
    arr.push(now); this.hits.set(key, arr); return 0;
  }
  reset(key) { this.hits.delete(key); }
  sweep() { const now = Date.now(); for (const [k, v] of this.hits) if (!v.length || now - v[v.length - 1] > 3600e3) this.hits.delete(k); }
}

// ---- validation ----
class HttpError extends Error { constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra; } }
const bad = (msg, field) => new HttpError(400, 'validation_error', msg, field ? { field } : undefined);

function str(v, { field, min = 0, max = 200, required = false, trim = true } = {}) {
  if (v === undefined || v === null || v === '') { if (required) throw bad(`${field} is required`, field); return undefined; }
  if (typeof v !== 'string') throw bad(`${field} must be a string`, field);
  const s = trim ? v.trim() : v;
  if (s.length < min || s.length > max) throw bad(`${field} must be ${min}-${max} characters`, field);
  return s;
}
function normPhone(v, field = 'phone') {
  const s = str(v, { field, max: 30 }); if (s === undefined) return undefined;
  let d = s.replace(/[\s\-()]/g, '');
  // Arabic-Indic digits to ascii
  d = d.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660));
  if (!/^\+?\d{7,15}$/.test(d)) throw bad('phone is not valid', field);
  return d;
}
function normEmail(v, field = 'email') {
  const s = str(v, { field, max: 120 }); if (s === undefined) return undefined;
  const e = s.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw bad('email is not valid', field);
  return e;
}
function password(v, field = 'password') {
  const s = str(v, { field, min: 8, max: 128, required: true, trim: false });
  return s;
}
function int(v, { field, min = -1e12, max = 1e12 } = {}) {
  if (v === undefined || v === null) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be an integer`, field);
  return n;
}
function num(v, { field, min = 0, max = 1e9 } = {}) {
  if (v === undefined || v === null) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${field} must be a number`, field);
  return n;
}
const uid = (p) => p + '_' + crypto.randomBytes(8).toString('hex');
const now = () => new Date().toISOString();

module.exports = { hashPassword, verifyPassword, signJwt, verifyJwt, RateLimiter, HttpError, bad, str, normPhone, normEmail, password, int, num, uid, now };
