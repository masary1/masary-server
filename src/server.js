'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const U = require('./util');
const { open } = require('./db');
const { HttpError, bad, str } = U;

const SERVERLESS = !!process.env.VERCEL;

async function createApp(opts = {}) {
  const dataDir = path.resolve(opts.dataDir || process.env.DATA_DIR || './data');
  const db = await open({ dataDir, databaseUrl: opts.databaseUrl ?? process.env.DATABASE_URL });
  const q = db.q;
  if (SERVERLESS && db.dialect !== 'postgres') throw new Error('DATABASE_URL is missing. Add the Neon connection string in Vercel > Settings > Environment Variables, then redeploy.');
  const trustProxy = SERVERLESS || (opts.trustProxy ?? process.env.TRUST_PROXY) == 1;
  const publicUrl = (opts.publicUrl || process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '') || '').replace(/\/+$/, '');

  let secret = opts.jwtSecret || process.env.JWT_SECRET;
  // Serverless has no writable disk for a saved secret. Without JWT_SECRET, derive a stable one from the database URL (a secret only the owner holds).
  if (!secret && SERVERLESS) secret = crypto.createHmac('sha256', String(opts.databaseUrl ?? process.env.DATABASE_URL ?? '')).update('masary-jwt-v1').digest('base64url');
  if (!secret) {
    const f = path.join(dataDir, '.jwt_secret');
    if (fs.existsSync(f)) secret = fs.readFileSync(f, 'utf8').trim();
    else { secret = crypto.randomBytes(48).toString('base64url'); fs.writeFileSync(f, secret, { mode: 0o600 }); }
  }
  // Rate limits: in memory for SQLite (single process); stored in Postgres otherwise, so they hold across serverless instances.
  const memLimiter = new U.RateLimiter();
  const limiter = db.dialect !== 'postgres' ? memLimiter : {
    async check(key, max, windowMs) {
      const now = Date.now(), old = now - windowMs;
      const r = await q.one('INSERT INTO rate_limits(key,window_start,n) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET n = CASE WHEN rate_limits.window_start < ? THEN 1 ELSE rate_limits.n + 1 END, window_start = CASE WHEN rate_limits.window_start < ? THEN ? ELSE rate_limits.window_start END RETURNING n, window_start', key, now, old, old, now);
      return r.n > max ? Math.ceil((Number(r.window_start) + windowMs - now) / 1000) : 0;
    },
    async reset(key) { await q.run('DELETE FROM rate_limits WHERE key=?', key); },
  };
  if (!SERVERLESS) setInterval(() => memLimiter.sweep(), 600e3).unref();

  // ---------- owner bootstrap ----------
  async function ensureOwner() {
    if ((await q.one("SELECT id FROM accounts WHERE role='owner'"))) return null;
    const name = process.env.OWNER_NAME || 'Owner';
    const phone = process.env.OWNER_PHONE ? U.normPhone(process.env.OWNER_PHONE) : undefined;
    const email = process.env.OWNER_EMAIL ? U.normEmail(process.env.OWNER_EMAIL) : undefined;
    if (!phone && !email) throw new Error('Set OWNER_PHONE or OWNER_EMAIL to create the owner account');
    let pw = process.env.OWNER_PASSWORD, generated = false;
    if (!pw) { pw = crypto.randomBytes(9).toString('base64url'); generated = true; }
    if (pw.length < 8) throw new Error('OWNER_PASSWORD must be at least 8 characters');
    const id = U.uid('acc'), t = U.now();
    (await q.run("INSERT INTO accounts(id,name,phone,email,password_hash,role,status,plan_id,created_at,updated_at) VALUES(?,?,?,?,?,'owner','active','pro_yearly',?,?)",
      id, name, phone || null, email || null, U.hashPassword(pw), t, t));
    (await db.audit({ id, name }, 'owner.create', id));
    return generated ? { id, password: pw } : { id };
  }
  if (process.env.RENDER && db.dialect !== 'postgres') console.warn('WARNING: running on Render without DATABASE_URL. The disk is wiped on every restart, so all data will be lost. Set DATABASE_URL to a Postgres database.');
  let bootstrap = null;
  try { bootstrap = await ensureOwner(); } catch (e) { if (!(await q.one("SELECT id FROM accounts WHERE role='owner'"))) throw e; } // lost a race with another cold start

  // ---------- helpers ----------
  const tokenFor = (acc, aud, ttl) => U.signJwt({ sub: acc.id, role: acc.role, tv: acc.token_version, aud }, secret, ttl);
  function clientIp(req) {
    if (trustProxy) { const x = req.headers['x-forwarded-for']; if (x) return String(x).split(',')[0].trim(); }
    return req.socket.remoteAddress || 'unknown';
  }
  const suspendedMessage = (acc, st) => acc.suspend_reason === 'expired' ? st.content.expired_message : st.content.suspended_message;
  async function authenticate(req, aud, { optional = false, allowSuspended = false } = {}) {
    const h = req.headers.authorization || '';
    const tok = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!tok) { if (optional) return null; throw new HttpError(401, 'unauthorized', 'Missing token'); }
    const p = U.verifyJwt(tok, secret);
    if (!p || p.aud !== aud) { if (optional) return null; throw new HttpError(401, 'unauthorized', 'Invalid or expired token'); }
    const acc = await q.one('SELECT * FROM accounts WHERE id=?', p.sub);
    if (!acc || acc.deleted_at || acc.token_version !== p.tv) { if (optional) return null; throw new HttpError(401, 'unauthorized', 'Session ended'); }
    if (acc.status === 'suspended' && !allowSuspended) {
      if (aud === 'admin') throw new HttpError(401, 'unauthorized', 'Account suspended');
      throw new HttpError(403, 'account_suspended', suspendedMessage(acc, await db.getSettings()), { reason: acc.suspend_reason || 'admin' });
    }
    if (aud === 'admin' && !['owner', 'admin'].includes(acc.role)) throw new HttpError(403, 'forbidden', 'Admin role required');
    return acc;
  }
  const ownerOnly = (a) => { if (a.role !== 'owner') throw new HttpError(403, 'forbidden', 'Owner only'); };
  const touch = async (id, extra = {}) => (await q.run('UPDATE accounts SET last_active_at=?, app_version=COALESCE(?,app_version), version_code=COALESCE(?,version_code), device_platform=COALESCE(?,device_platform) WHERE id=?',
    U.now(), extra.appVersion || null, extra.versionCode ?? null, extra.platform || null, id));
  const pub = (r) => db.toAccount(r);
  const findByIdentifier = async (idf) => idf.includes('@') ? (await q.one('SELECT * FROM accounts WHERE email=? AND deleted_at IS NULL', U.normEmail(idf))) : (await q.one('SELECT * FROM accounts WHERE phone=? AND deleted_at IS NULL', U.normPhone(idf, 'identifier')));
  const planExists = async (id) => { if (!(await q.one('SELECT id FROM plans WHERE id=?', id))) throw bad('unknown plan', 'planId'); };
  async function uniqueCheck(phone, email, exceptId) {
    if (phone && (await q.one('SELECT id FROM accounts WHERE phone=? AND id<>?', phone, exceptId || ''))) throw new HttpError(409, 'conflict', 'Phone already in use', { field: 'phone' });
    if (email && (await q.one('SELECT id FROM accounts WHERE email=? AND id<>?', email, exceptId || ''))) throw new HttpError(409, 'conflict', 'Email already in use', { field: 'email' });
  }
  async function loginFlow(req, body, aud) {
    const ip = clientIp(req);
    const wait = await limiter.check('login:ip:' + ip, 20, 15 * 60e3);
    if (wait) throw new HttpError(429, 'rate_limited', 'Too many attempts', { retryAfter: wait });
    const idf = str(body.identifier, { field: 'identifier', required: true, max: 120 });
    const pw = str(body.password, { field: 'password', required: true, max: 128, trim: false });
    const key = 'login:id:' + idf.toLowerCase();
    const w2 = await limiter.check(key, 6, 15 * 60e3);
    if (w2) throw new HttpError(429, 'rate_limited', 'Too many attempts for this account', { retryAfter: w2 });
    let acc; try { acc = (await findByIdentifier(idf)); } catch { acc = null; }
    const ok = acc ? U.verifyPassword(pw, acc.password_hash) : (U.verifyPassword(pw, 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='), false);
    if (!ok) { (await db.audit(null, 'login.fail', idf.slice(0, 60), { aud, ip })); throw new HttpError(401, 'invalid_credentials', 'Wrong phone/email or password'); }
    if (acc.status === 'suspended') throw new HttpError(403, 'account_suspended', suspendedMessage(acc, await db.getSettings()), { reason: acc.suspend_reason || 'admin' });
    if (aud === 'admin' && !['owner', 'admin'].includes(acc.role)) throw new HttpError(403, 'forbidden', 'Admin role required');
    if (aud === 'app' && (await db.getSettings()).flags.maintenance_mode && acc.role === 'user') throw new HttpError(503, 'maintenance', (await db.getSettings()).content.maintenance_message);
    await limiter.reset(key);
    const dev = body.device || {};
    (await touch(acc.id, { appVersion: dev.appVersion, versionCode: Number.isInteger(dev.versionCode) ? dev.versionCode : null, platform: dev.platform }));
    if (aud === 'admin') (await db.audit(acc, 'login', acc.id));
    const fresh = (await q.one('SELECT * FROM accounts WHERE id=?', acc.id));
    return { token: tokenFor(fresh, aud, aud === 'admin' ? 8 * 3600 : 30 * 86400), account: pub(fresh) };
  }

  // ---------- app customization (the `ui` settings group) ----------
  const isPlain = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const HEXA = /^#[0-9a-fA-F]{3,8}$/;
  const ASSET_URL = /^(\/api\/v1\/assets\/[A-Za-z0-9_-]{4,60}|https:\/\/[^\s"'<>]{4,400})$/;
  const SAFE_D = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]{1,1200}$/;
  // ui.styles: every key optional; engine turns them into CSS overrides
  const STYLE_NUM = { btnRadius: [0, 40], btnHeight: [32, 72], btnFont: [10, 22], fabRadius: [0, 40], cardRadius: [0, 40], cardBorder: [0, 3], balRadius: [0, 40], tileRadius: [0, 30], space: [0.6, 1.6], inputRadius: [0, 30], inputHeight: [36, 64], sheetRadius: [0, 40], iconCircle: [28, 72], supportCircle: [32, 80], socCircle: [36, 80], avatarSize: [28, 64], chipRadius: [0, 30], navHeight: [48, 90], fontSize: [11, 18], titleSize: [14, 28] };
  const STYLE_ENUM = { btnWeight: ['400', '500', '600', '700', '800'], cardShadow: ['none', 'soft', 'medium', 'strong'], fontFamily: ['cairo', 'tajawal', 'almarai', 'rubik', 'kufi', 'messiri', 'changa', 'amiri', 'readex'] };
  const STYLE_COLOR = ['btnPrimaryBg', 'btnPrimaryText', 'btnSecondaryBg', 'btnSecondaryText', 'btnSecondaryBorder'];
  function validateUi(key, v) {
    if (key === 'version') return U.int(v, { field: key, min: 0, max: 1e9 });
    if (!isPlain(v)) throw bad(key + ' must be an object', key);
    const ents = Object.entries(v), out = {};
    if (ents.length > 2000) throw bad(key + ' has too many entries', key);
    for (const [k, x] of ents) {
      if (k.length > 220) throw bad('key too long in ' + key, key);
      if (key === 'colors' || key === 'colorsDark') {
        if (!/^--[a-z0-9]{1,12}$/.test(k) || typeof x !== 'string' || !HEXA.test(x)) throw bad('bad colour ' + k, key);
        out[k] = x;
      } else if (key === 'strings') {
        if (typeof x !== 'string' || x.length > 400) throw bad('text up to 400 chars', key);
        if (x !== '') out[k] = x;                      // empty means "reset to the app's own text"
      } else if (key === 'assets') {
        if (!/^[a-z][a-z0-9_]{1,40}$/.test(k) || typeof x !== 'string' || !ASSET_URL.test(x)) throw bad('bad asset ' + k, key);
        out[k] = x;
      } else if (key === 'icons') {
        if (!/^[A-Za-z][A-Za-z0-9_:]{0,40}$/.test(k) || !isPlain(x)) throw bad('bad icon ' + k, key);
        const o = {};
        if (x.use !== undefined) { if (typeof x.use !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(x.use)) throw bad('bad icon.use', key); o.use = x.use; }
        if (x.d !== undefined) { if (typeof x.d !== 'string' || !SAFE_D.test(x.d)) throw bad('icon.d must be an SVG path (24x24)', key); o.d = x.d; }
        if (x.url !== undefined) { if (typeof x.url !== 'string' || !ASSET_URL.test(x.url)) throw bad('bad icon.url', key); o.url = x.url; }
        if (x.svg !== undefined) { if (typeof x.svg !== 'string' || x.svg.length > 4000 || /<\s*(script|foreignObject|iframe|image|use)|on[a-z]+\s*=|javascript:|href\s*=/i.test(x.svg)) throw bad('icon.svg has disallowed markup', key); o.svg = x.svg; }
        if (x.size !== undefined) { if (typeof x.size !== 'number' || !Number.isFinite(x.size) || x.size < 8 || x.size > 96) throw bad('icon.size must be a number of px between 8 and 96', key); o.size = Math.round(x.size); }
        if (Object.keys(o).length) out[k] = o;
      } else if (key === 'styles') {
        if (x === '' || x === null) continue;                    // empty = back to the app's own look
        if (STYLE_NUM[k]) { const [lo, hi] = STYLE_NUM[k]; if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) throw bad(k + ' must be a number between ' + lo + ' and ' + hi, key); out[k] = k === 'space' ? Math.round(x * 100) / 100 : Math.round(x); }
        else if (STYLE_ENUM[k]) { const sv = String(x); if (!STYLE_ENUM[k].includes(sv)) throw bad(k + ' must be one of ' + STYLE_ENUM[k].join('/'), key); out[k] = k === 'btnWeight' ? Number(sv) : sv; }
        else if (STYLE_COLOR.includes(k)) { if (typeof x !== 'string' || !HEX.test(x)) throw bad(k + ' must be #RRGGBB', key); out[k] = x; }
        else throw bad('unknown style ' + k, key);
      } else if (key === 'nav') {
        if (!['wallets', 'add', 'home', 'reports', 'settings'].includes(k) || !isPlain(x)) throw bad('bad nav item ' + k, key);
        const o = {};
        if (x.label !== undefined) { if (typeof x.label !== 'string' || x.label.length > 30) throw bad('nav label up to 30 chars', key); if (x.label) o.label = x.label; }
        if (x.icon !== undefined) { if (typeof x.icon !== 'string' || !/^[A-Za-z][A-Za-z0-9_:]{0,40}$/.test(x.icon)) throw bad('bad nav icon', key); if (x.icon) o.icon = x.icon; }
        if (x.visible !== undefined) { if (typeof x.visible !== 'boolean') throw bad('visible must be true/false', key); if (x.visible === false) o.visible = false; }
        if (Object.keys(o).length) out[k] = o;
      } else throw bad('unknown ui key ' + key, key);
    }
    return out;
  }

  // ---------- settings validation ----------
  const HEX = /^#[0-9a-fA-F]{6}$/;
  // support contact links: stored and served as full https links, '' means "no button"
  function waLink(v) {
    v = String(v || '').trim(); if (!v) return '';
    let d = ''; const m = v.match(/(?:wa\.me\/|[?&]phone=)\+?(\d+)/i);
    d = m ? m[1] : v.replace(/[\s\-().+]/g, '');
    if (!/^\d+$/.test(d)) return null;
    if (d.startsWith('00')) d = d.slice(2); else if (/^01\d{9}$/.test(d)) d = '20' + d.slice(1);
    return d.length >= 10 && d.length <= 15 ? 'https://wa.me/' + d : null;
  }
  function tgLink(v) {
    v = String(v || '').trim(); if (!v) return '';
    const u = v.replace(/^https?:\/\//i, '').replace(/^(www\.)?(t|telegram)\.me\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
    return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) ? 'https://t.me/' + u : null;
  }
  function validateGroup(group, val) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) throw bad('value must be an object', group);
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{1,40}$/.test(k)) throw bad('bad key ' + k, k);
      if (group === 'content') {
        if (typeof v !== 'string' || v.length > 1000) throw bad(k + ' must be text up to 1000 chars', k);
        if (k === 'support_whatsapp') { const l = waLink(v); if (l === null) throw bad('support_whatsapp must be a phone number or a wa.me link', k); out[k] = l; }
        else if (k === 'support_telegram') { const l = tgLink(v); if (l === null) throw bad('support_telegram must be a username (5-32 letters, digits, _) or a t.me link', k); out[k] = l; }
        else out[k] = v;
      }
      else if (group === 'ui') { out[k] = validateUi(k, v); }
      else if (group === 'flags') { if (typeof v !== 'boolean') throw bad(k + ' must be true/false', k); out[k] = v; }
      else if (group === 'theme') { if (typeof v !== 'string' || !HEX.test(v)) throw bad(k + ' must be a #RRGGBB colour', k); out[k] = v; }
      else if (group === 'billing') {
        if (['grace_days', 'expiry_warning_days'].includes(k)) out[k] = U.int(v, { field: k, min: 0, max: 90 });
        else if (k === 'trial_days') out[k] = U.int(v, { field: k, min: 1, max: 365 });
        else if (k === 'trial_enabled') { if (typeof v !== 'boolean') throw bad(k + ' must be true/false', k); out[k] = v; }
        else if (k === 'trial_plan_id') { if (typeof v !== 'string' || v.length > 60) throw bad(k, k); out[k] = v; }
        else throw bad('unknown key ' + k, k);
      } else if (group === 'announcement') {
        if (k === 'enabled') { if (typeof v !== 'boolean') throw bad('enabled must be true/false', k); out[k] = v; }
        else if (k === 'text') { if (typeof v !== 'string' || v.length > 200) throw bad('text up to 200 chars', k); out[k] = v.trim(); }
        else if (k === 'link') { if (typeof v !== 'string' || v.length > 300 || (v && !/^https?:\/\//.test(v))) throw bad('link must start with http(s)://', k); out[k] = v; }
        else if (k === 'style') { if (!['info', 'success', 'warning'].includes(v)) throw bad('bad style', k); out[k] = v; }
        else throw bad('unknown key ' + k, k);
      } else if (group === 'update') {
        if (['latest_version_code', 'min_version_code'].includes(k)) out[k] = U.int(v, { field: k, min: 0, max: 1e7 });
        else if (['update_url', 'update_message'].includes(k)) { if (typeof v !== 'string' || v.length > 500) throw bad(k, k); if (k === 'update_url' && v && !/^https?:\/\//.test(v)) throw bad('update_url must start with http(s)://', k); out[k] = v; }
        else throw bad('unknown key ' + k, k);
      } else throw new HttpError(404, 'not_found', 'Unknown settings group');
    }
    return out;
  }

  async function plansList(onlyActive) {
    return (await q.all('SELECT * FROM plans ' + (onlyActive ? 'WHERE active=1 ' : '') + 'ORDER BY sort,created_at')).map(db.toPlan);
  }
  async function noticesFor(acc) {
    const t = U.now();
    const rows = await q.all('SELECT * FROM notices WHERE active=1 AND (expires_at IS NULL OR expires_at>?) AND (send_at IS NULL OR send_at<=?) ORDER BY COALESCE(send_at, created_at) DESC LIMIT 60', t, t);
    const reads = acc ? new Set((await q.all('SELECT notice_id FROM notice_reads WHERE account_id=?', acc.id)).map((r) => r.notice_id)) : new Set();
    const match = (n) => n.target_type === 'all' || (acc && ((n.target_type === 'account' && acc.id === n.target_value) || (n.target_type === 'plan' && acc.plan_id === n.target_value) || (n.target_type === 'suspended' && acc.status === 'suspended')));
    return rows.filter(match).slice(0, 20).map((n) => ({ id: n.id, title: n.title, body: n.body, level: n.level, createdAt: n.send_at || n.created_at, expiresAt: n.expires_at, read: reads.has(n.id) }));
  }
  const round2 = (x) => Math.round(x * 100) / 100;
  async function quoteCode(rawCode, plan, accountId) {
    const code = String(rawCode || '').trim().toUpperCase();
    const c = code && await q.one('SELECT * FROM discount_codes WHERE code=?', code);
    const fail = (m) => new HttpError(400, 'invalid_code', m, { field: 'discountCode' });
    if (!c || !c.active) throw fail('كود الخصم غير صحيح');
    if (c.expires_at && c.expires_at < U.now()) throw fail('كود الخصم منتهي');
    if (c.max_uses !== null && c.max_uses !== undefined && c.used_count >= c.max_uses) throw fail('كود الخصم استُخدم بالكامل');
    if (await q.one('SELECT id FROM redemptions WHERE code_id=? AND account_id=?', c.id, accountId)) throw fail('استخدمت الكود ده قبل كده');
    const discount = round2(c.type === 'percent' ? plan.price * c.value / 100 : Math.min(c.value, plan.price));
    return { codeId: c.id, code: c.code, type: c.type, value: c.value, original: plan.price, discount, final: round2(Math.max(0, plan.price - discount)), currency: plan.currency };
  }
  async function sweep() {
    const st = await db.getSettings(), t = U.now(), out = { trialsEnded: 0, expired: 0, purged: 0 };
    for (const a of await q.all('SELECT id,name FROM accounts WHERE is_trial=1 AND expires_at IS NOT NULL AND expires_at<? AND deleted_at IS NULL', t)) {
      await q.run("UPDATE accounts SET plan_id='free', is_trial=0, expires_at=NULL, updated_at=? WHERE id=?", t, a.id); await db.audit(null, 'trial.ended', a.id, { name: a.name }); out.trialsEnded++;
    }
    const cutoff = new Date(Date.now() - st.billing.grace_days * 86400e3).toISOString();
    for (const a of await q.all("SELECT id,name FROM accounts WHERE role='user' AND status='active' AND is_trial=0 AND expires_at IS NOT NULL AND expires_at<? AND deleted_at IS NULL", cutoff)) {
      await q.run("UPDATE accounts SET status='suspended', suspend_reason='expired', updated_at=? WHERE id=?", t, a.id); await db.audit(null, 'account.expired_suspend', a.id, { name: a.name }); out.expired++;
    }
    const purgeBefore = new Date(Date.now() - 30 * 86400e3).toISOString();
    for (const a of await q.all('SELECT id,name FROM accounts WHERE deleted_at IS NOT NULL AND deleted_at<?', purgeBefore)) {
      await q.run('DELETE FROM notice_reads WHERE account_id=?', a.id); await q.run('DELETE FROM accounts WHERE id=?', a.id); await db.audit(null, 'account.purged', a.id, { name: a.name }); out.purged++;
    }
    if (db.dialect === 'postgres') await q.run('DELETE FROM rate_limits WHERE window_start < ?', Date.now() - 3600e3);
    return out;
  }
  // Long-running server: sweep on a timer. Serverless: sweep lazily (see maybeSweep), since nothing runs between requests.
  let lastSweep = 0;
  async function maybeSweep() {
    if (Date.now() - lastSweep < 5 * 60e3) return;
    lastSweep = Date.now();
    try { await sweep(); } catch (e) { console.error('sweep failed', e.message); }
  }
  if (!SERVERLESS) {
    const sweepTimer = setInterval(() => maybeSweep(), 10 * 60e3); sweepTimer.unref();
    maybeSweep();
  }

  // ---------- routes ----------
  const routes = [];
  const route = (method, pattern, handler) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    routes.push({ method, re, keys, handler });
  };

  route('GET', '/api/health', async () => ({ status: 'ok', service: 'masary-server', version: '1.0.0', time: U.now(), db: (await q.one('SELECT 1 AS ok')).ok == 1 ? db.dialect : 'down', persistent: db.dialect === 'postgres' || !process.env.RENDER }));

  // ----- app (end users) -----
  route('POST', '/api/v1/auth/register', async ({ req, body }) => {
    const ip = clientIp(req);
    const w = await limiter.check('reg:' + ip, Number(process.env.REGISTER_LIMIT) || 8, 3600e3);
    if (w) throw new HttpError(429, 'rate_limited', 'Too many sign-ups', { retryAfter: w });
    const s = (await db.getSettings());
    if (!s.flags.allow_registration) throw new HttpError(403, 'registration_closed', 'Registration is closed');
    if (s.flags.maintenance_mode) throw new HttpError(503, 'maintenance', s.content.maintenance_message);
    const name = str(body.name, { field: 'name', required: true, min: 2, max: 80 });
    const phone = U.normPhone(body.phone), email = U.normEmail(body.email);
    if (!phone && !email) throw bad('phone or email is required', 'phone');
    const pw = U.password(body.password);
    (await uniqueCheck(phone, email));
    const id = U.uid('acc'), t = U.now();
    let regPlan = 'free', regExp = null, regTrial = 0;
    if (s.billing.trial_enabled && (await q.one('SELECT id FROM plans WHERE id=? AND active=1', s.billing.trial_plan_id))) { regPlan = s.billing.trial_plan_id; regExp = new Date(Date.now() + s.billing.trial_days * 86400e3).toISOString(); regTrial = 1; }
    await q.run("INSERT INTO accounts(id,name,phone,email,password_hash,role,status,plan_id,expires_at,is_trial,created_at,updated_at,last_active_at) VALUES(?,?,?,?,?,'user','active',?,?,?,?,?,?)",
      id, name, phone || null, email || null, U.hashPassword(pw), regPlan, regExp, regTrial, t, t, t);
    const acc = (await q.one('SELECT * FROM accounts WHERE id=?', id));
    const dev = body.device || {};
    (await touch(id, { appVersion: dev.appVersion, versionCode: Number.isInteger(dev.versionCode) ? dev.versionCode : null, platform: dev.platform }));
    (await db.audit(acc, 'account.register', id));
    return { status: 201, body: { token: tokenFor(acc, 'app', 30 * 86400), account: pub(acc) } };
  });
  route('POST', '/api/v1/auth/login', async ({ req, body }) => (await loginFlow(req, body, 'app')));
  route('GET', '/api/v1/me', async ({ req }) => { const a = (await authenticate(req, 'app')); (await touch(a.id)); return { account: pub((await q.one('SELECT * FROM accounts WHERE id=?', a.id))) }; });
  route('PATCH', '/api/v1/me', async ({ req, body }) => {
    const a = (await authenticate(req, 'app'));
    const name = str(body.name, { field: 'name', min: 2, max: 80 });
    const phone = U.normPhone(body.phone), email = U.normEmail(body.email);
    (await uniqueCheck(phone, email, a.id));
    (await q.run('UPDATE accounts SET name=COALESCE(?,name), phone=COALESCE(?,phone), email=COALESCE(?,email), updated_at=? WHERE id=?', name || null, phone || null, email || null, U.now(), a.id));
    return { account: pub((await q.one('SELECT * FROM accounts WHERE id=?', a.id))) };
  });
  route('POST', '/api/v1/me/password', async ({ req, body }) => {
    const a = (await authenticate(req, 'app'));
    if (!U.verifyPassword(str(body.currentPassword, { field: 'currentPassword', required: true, trim: false, max: 128 }), a.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Current password is wrong');
    (await q.run('UPDATE accounts SET password_hash=?, token_version=token_version+1, updated_at=? WHERE id=?', U.hashPassword(U.password(body.newPassword, 'newPassword')), U.now(), a.id));
    const fresh = (await q.one('SELECT * FROM accounts WHERE id=?', a.id));
    return { token: tokenFor(fresh, 'app', 30 * 86400) };
  });
  route('POST', '/api/v1/codes/validate', async ({ req, body }) => {
    const a = await authenticate(req, 'app');
    const p = await q.one('SELECT * FROM plans WHERE id=? AND active=1', str(body.planId, { field: 'planId', required: true, max: 60 }));
    if (!p) throw bad('unknown or inactive plan', 'planId');
    const c = await quoteCode(body.code, db.toPlan(p), a.id);
    return { valid: true, code: c.code, type: c.type, value: c.value, planId: p.id, currency: c.currency, originalPrice: c.original, discount: c.discount, finalPrice: c.final };
  });
  route('POST', '/api/v1/me/plan', async ({ req, body }) => {
    const a = await authenticate(req, 'app');
    const st = await db.getSettings();
    const row = await q.one('SELECT * FROM plans WHERE id=? AND active=1', str(body.planId, { field: 'planId', required: true, max: 60 }));
    if (!row) throw bad('unknown or inactive plan', 'planId');
    const plan = db.toPlan(row), codeIn = body.discountCode ?? body.code;
    const quote = codeIn ? await quoteCode(codeIn, plan, a.id) : null;
    const finalPrice = quote ? quote.final : plan.price;
    if (finalPrice > 0 && !st.flags.allow_self_upgrade) throw new HttpError(402, 'payment_required', 'الباقات المدفوعة بتتفعل من الإدارة بعد الدفع', { price: finalPrice, currency: plan.currency });
    if (quote) {
      const r = await q.run('UPDATE discount_codes SET used_count=used_count+1 WHERE id=? AND active=1 AND (max_uses IS NULL OR used_count<max_uses)', quote.codeId);
      if (!r.changes) throw new HttpError(400, 'invalid_code', 'كود الخصم استُخدم بالكامل', { field: 'discountCode' });
      await q.run('INSERT INTO redemptions(id,code_id,code,account_id,plan_id,original_price,discount,final_price,created_at) VALUES(?,?,?,?,?,?,?,?,?)', U.uid('red'), quote.codeId, quote.code, a.id, plan.id, quote.original, quote.discount, quote.final, U.now());
    }
    const exp = plan.price > 0 ? new Date(Date.now() + plan.durationDays * 86400e3).toISOString() : null;
    await q.run('UPDATE accounts SET plan_id=?, expires_at=?, is_trial=0, updated_at=? WHERE id=?', plan.id, exp, U.now(), a.id);
    await db.audit(a, 'plan.self_select', a.id, { planId: plan.id, ...(quote ? { code: quote.code, final: quote.final } : {}) });
    return { account: pub(await q.one('SELECT * FROM accounts WHERE id=?', a.id)) };
  });
  route('POST', '/api/v1/notices/:id/read', async ({ req, params }) => {
    const a = await authenticate(req, 'app');
    if (!(await q.one('SELECT id FROM notices WHERE id=?', params.id))) throw new HttpError(404, 'not_found', 'Notice not found');
    await q.run('INSERT INTO notice_reads(notice_id,account_id,read_at) VALUES(?,?,?) ON CONFLICT(notice_id,account_id) DO NOTHING', params.id, a.id, U.now());
    return { ok: true };
  });
  route('DELETE', '/api/v1/me', async ({ req, body }) => {
    const a = await authenticate(req, 'app');
    if (a.role === 'owner') throw new HttpError(403, 'forbidden', 'The owner account cannot be deleted');
    if (!U.verifyPassword(str(body.password, { field: 'password', required: true, trim: false, max: 128 }), a.password_hash)) throw new HttpError(401, 'invalid_credentials', 'Wrong password');
    await q.run('UPDATE accounts SET deleted_at=?, token_version=token_version+1 WHERE id=?', U.now(), a.id); await db.audit(a, 'account.self_delete', a.id);
    return { deleted: true };
  });
  const subOf = (a, plan, st) => {
    const exp = a.expires_at, daysLeft = exp ? Math.ceil((new Date(exp) - Date.now()) / 86400e3) : null;
    return { planId: a.plan_id, isTrial: !!a.is_trial, expiresAt: exp, daysLeft, expiringSoon: daysLeft !== null && daysLeft >= 0 && daysLeft <= st.billing.expiry_warning_days,
      inGrace: !!exp && !a.is_trial && new Date(exp) < new Date() && a.status === 'active', graceDays: st.billing.grace_days,
      limits: plan ? plan.limits : { maxWallets: null, maxTxPerMonth: null, maxMembers: null } };
  };
  // One call the app makes on launch: settings, content, plans, notices, update + heartbeat.
  route('GET', '/api/v1/app/config', async ({ req, url }) => {
    const acc = await authenticate(req, 'app', { optional: true, allowSuspended: true });
    const s = await db.getSettings(), vc = Number(url.searchParams.get('versionCode')) || 0;
    const isSusp = !!acc && acc.status === 'suspended';
    if (acc && !isSusp) await touch(acc.id, { appVersion: url.searchParams.get('versionName') || null, versionCode: vc || null, platform: url.searchParams.get('platform') || null });
    const fresh = acc && !isSusp ? await q.one('SELECT * FROM accounts WHERE id=?', acc.id) : null;
    const plans = await plansList(true);
    const myPlan = fresh ? (await plansList(false)).find((p) => p.id === fresh.plan_id) : null;
    const an = s.announcement;
    return {
      serverTime: U.now(),
      content: { ...s.content, support_whatsapp: waLink(s.content.support_whatsapp) || '', support_telegram: tgLink(s.content.support_telegram) || '' }, flags: s.flags, theme: s.theme,
      announcement: an.enabled && an.text ? { text: an.text, link: an.link || '', style: an.style } : null,
      maintenance: s.flags.maintenance_mode ? { message: s.content.maintenance_message } : null,
      update: { latestVersionCode: s.update.latest_version_code, minVersionCode: s.update.min_version_code,
        forceUpdate: vc > 0 && vc < s.update.min_version_code, updateAvailable: vc > 0 && vc < s.update.latest_version_code,
        url: s.update.update_url, message: s.update.update_message },
      trial: { enabled: s.billing.trial_enabled, days: s.billing.trial_days, planId: s.billing.trial_plan_id },
      ui: s.ui,
      plans, notices: await noticesFor(acc),
      account: fresh ? pub(fresh) : null,
      subscription: fresh ? subOf(fresh, myPlan, s) : null,
      suspended: isSusp ? { message: suspendedMessage(acc, s), reason: acc.suspend_reason || 'admin' } : null,
      adminPanelUrl: fresh && ['owner', 'admin'].includes(fresh.role) ? (publicUrl || '') + '/' : null,
    };
  });

  // ----- admin -----
  route('POST', '/api/admin/login', async ({ req, body }) => (await loginFlow(req, body, 'admin')));
  route('GET', '/api/admin/me', async ({ req }) => ({ account: pub((await authenticate(req, 'admin'))) }));
  route('GET', '/api/admin/stats', async ({ req }) => {
    await authenticate(req, 'admin');
    const c = async (w = '1=1', ...a) => (await q.one(`SELECT COUNT(*) n FROM accounts WHERE deleted_at IS NULL AND ${w}`, ...a)).n;
    const day = (n) => new Date(Date.now() - n * 86400e3).toISOString();
    const signups = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10);
      signups.push({ date: d, count: await c('substr(created_at,1,10)=?', d) });
    }
    const soon = new Date(Date.now() + 7 * 86400e3).toISOString();
    const pays = await q.all('SELECT amount, created_at FROM payments WHERE created_at>?', new Date(Date.now() - 180 * 86400e3).toISOString());
    const revenueDaily = [], revenueMonthly = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10); revenueDaily.push({ date: d, total: pays.filter((p) => (p.created_at || '').slice(0, 10) === d).reduce((x, p) => x + Number(p.amount), 0) }); }
    for (let i = 5; i >= 0; i--) { const dt = new Date(); dt.setUTCDate(1); dt.setUTCMonth(dt.getUTCMonth() - i); const m = dt.toISOString().slice(0, 7); revenueMonthly.push({ month: m, total: pays.filter((p) => (p.created_at || '').slice(0, 7) === m).reduce((x, p) => x + Number(p.amount), 0) }); }
    const activeDaily = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10); activeDaily.push({ date: d, count: await c('substr(last_active_at,1,10)=?', d) }); }
    const planRows = await q.all("SELECT a.is_trial, a.expires_at, p.price, p.duration_days FROM accounts a JOIN plans p ON p.id=a.plan_id WHERE a.deleted_at IS NULL AND a.role='user' AND a.status='active' AND p.price>0 AND a.is_trial=0 AND (a.expires_at IS NULL OR a.expires_at>?)", U.now());
    const mrr = planRows.reduce((x, r) => x + Number(r.price) * 30 / (Number(r.duration_days) || 30), 0);
    const payers = (await q.one("SELECT COUNT(DISTINCT account_id) n FROM payments WHERE amount>0")).n;
    const users = await c("role='user'");
    return {
      revenueDaily, revenueMonthly, activeDaily, paidActive: planRows.length, mrr: Math.round(mrr), payers, conversionPct: users ? Math.round((payers / users) * 1000) / 10 : 0,
      total: await c(), active: await c("status='active'"), suspended: await c("status='suspended'"),
      admins: await c("role IN ('owner','admin')"), newLast7: await c('created_at>?', day(7)), activeLast7: await c('last_active_at>?', day(7)),
      trials: await c('is_trial=1'), expiringSoon: await c("role='user' AND is_trial=0 AND expires_at IS NOT NULL AND expires_at>? AND expires_at<?", U.now(), soon),
      expired: await c("suspend_reason='expired' AND status='suspended'"),
      deleted: (await q.one('SELECT COUNT(*) n FROM accounts WHERE deleted_at IS NOT NULL')).n,
      revenue30: (await q.one('SELECT COALESCE(SUM(amount),0) s FROM payments WHERE created_at>?', day(30))).s,
      byPlan: await q.all("SELECT COALESCE(p.name_ar,'بدون باقة') AS name, COUNT(*) AS count FROM accounts a LEFT JOIN plans p ON p.id=a.plan_id WHERE a.deleted_at IS NULL GROUP BY a.plan_id, p.name_ar ORDER BY count DESC"),
      byVersion: await q.all("SELECT COALESCE(app_version,'غير معروف') AS version, COUNT(*) AS count FROM accounts WHERE deleted_at IS NULL GROUP BY app_version ORDER BY count DESC LIMIT 8"),
      signups, activeNotices: (await q.one('SELECT COUNT(*) n FROM notices WHERE active=1')).n,
    };
  });

  function accountFilter(sp) {
    const where = [sp.get('deleted') === '1' ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'], args = [];
    const text = (sp.get('q') || '').trim().slice(0, 60);
    if (text) { where.push("(LOWER(name) LIKE ? OR LOWER(COALESCE(phone,'')) LIKE ? OR LOWER(COALESCE(email,'')) LIKE ?)"); const l = `%${text.toLowerCase().replace(/[%_]/g, '')}%`; args.push(l, l, l); }
    for (const [k, allowed] of [['status', ['active', 'suspended']], ['role', ['owner', 'admin', 'user']]])
      if (sp.get(k)) { if (!allowed.includes(sp.get(k))) throw bad('bad ' + k, k); where.push(`${k}=?`); args.push(sp.get(k)); }
    if (sp.get('plan')) { where.push('plan_id=?'); args.push(sp.get('plan')); }
    if (sp.get('tag')) { where.push('tags LIKE ?'); args.push(`%${JSON.stringify(sp.get('tag').slice(0, 24)).slice(1, -1).replace(/[%_]/g, '')}%`); }
    if (sp.get('expiring') === '1') { where.push("expires_at IS NOT NULL AND expires_at<?"); args.push(new Date(Date.now() + 7 * 86400e3).toISOString()); }
    if (sp.get('trial') === '1') where.push('is_trial=1');
    const sortMap = { created: 'created_at', active: 'last_active_at', name: 'name', expires: 'expires_at' };
    return { W: 'WHERE ' + where.join(' AND '), args, sort: sortMap[sp.get('sort')] || 'created_at', dir: sp.get('dir') === 'asc' ? 'ASC' : 'DESC' };
  }
  route('GET', '/api/admin/accounts', async ({ req, url }) => {
    await authenticate(req, 'admin');
    const sp = url.searchParams, f = accountFilter(sp);
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit')) || 25)), page = Math.max(1, Number(sp.get('page')) || 1);
    const total = (await q.one(`SELECT COUNT(*) n FROM accounts ${f.W}`, ...f.args)).n;
    const items = (await q.all(`SELECT * FROM accounts ${f.W} ORDER BY ${f.sort} ${f.dir} LIMIT ? OFFSET ?`, ...f.args, limit, (page - 1) * limit)).map(pub);
    return { items, total, page, limit };
  });
  const csvCell = (v) => { let t = v === null || v === undefined ? '' : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  route('GET', '/api/admin/accounts/export.csv', async ({ req, url }) => {
    const actor = await authenticate(req, 'admin');
    const f = accountFilter(url.searchParams);
    const rows = (await q.all(`SELECT * FROM accounts ${f.W} ORDER BY ${f.sort} ${f.dir} LIMIT 20000`, ...f.args)).map(pub);
    const plans = new Map((await plansList(false)).map((p) => [p.id, p.nameAr]));
    const head = ['id', 'name', 'phone', 'email', 'role', 'status', 'plan', 'trial', 'expires_at', 'tags', 'created_at', 'last_active_at'];
    const lines = [head.join(',')].concat(rows.map((a) => [a.id, a.name, a.phone, a.email, a.role, a.status, plans.get(a.planId) || a.planId, a.isTrial ? 'yes' : 'no', a.expiresAt, a.tags.join(' | '), a.createdAt, a.lastActiveAt].map(csvCell).join(',')));
    await db.audit(actor, 'accounts.export', null, { rows: rows.length });
    return { raw: true, status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="masary-subscribers.csv"', 'Cache-Control': 'no-store' }, body: '\ufeff' + lines.join('\r\n') };
  });
  route('POST', '/api/admin/accounts', async ({ req, body }) => {
    const actor = (await authenticate(req, 'admin'));
    const name = str(body.name, { field: 'name', required: true, min: 2, max: 80 });
    const phone = U.normPhone(body.phone), email = U.normEmail(body.email);
    if (!phone && !email) throw bad('phone or email is required', 'phone');
    const role = body.role || 'user';
    if (!['admin', 'user'].includes(role)) throw bad('role must be admin or user', 'role');
    if (role === 'admin') ownerOnly(actor);
    const planId = body.planId || 'free'; (await planExists(planId));
    const pw = body.password ? U.password(body.password) : crypto.randomBytes(7).toString('base64url');
    (await uniqueCheck(phone, email));
    const id = U.uid('acc'), t = U.now();
    (await q.run("INSERT INTO accounts(id,name,phone,email,password_hash,role,status,plan_id,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,'active',?,?,?,?)",
      id, name, phone || null, email || null, U.hashPassword(pw), role, planId, str(body.notes, { field: 'notes', max: 500 }) || '', t, t));
    (await db.audit(actor, 'account.create', id, { name, role, planId }));
    return { status: 201, body: { account: pub((await q.one('SELECT * FROM accounts WHERE id=?', id))), ...(body.password ? {} : { temporaryPassword: pw }) } };
  });
  async function target(actor, id) {
    const t = (await q.one('SELECT * FROM accounts WHERE id=?', id));
    if (!t) throw new HttpError(404, 'not_found', 'Account not found');
    if (actor.role === 'admin' && t.role !== 'user' && t.id !== actor.id) throw new HttpError(403, 'forbidden', 'Admins can only manage regular users');
    return t;
  }
  route('GET', '/api/admin/accounts/:id', async ({ req, params }) => { const a = (await authenticate(req, 'admin')); return { account: pub((await target(a, params.id))) }; });
  const parseTags = (v) => {
    if (!Array.isArray(v) || v.length > 10) throw bad('tags must be a list of up to 10', 'tags');
    return [...new Set(v.map((x) => { if (typeof x !== 'string' || !x.trim() || x.trim().length > 24) throw bad('each tag must be 1-24 characters', 'tags'); return x.trim(); }))];
  };
  const parseDate = (v, field) => { if (v === null || v === '') return null; const d = new Date(v); if (isNaN(d)) throw bad(field + ' is not a valid date', field); return d.toISOString(); };
  route('PATCH', '/api/admin/accounts/:id', async ({ req, params, body }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    if (t.deleted_at) throw new HttpError(409, 'deleted', 'Restore the account before editing it');
    const sets = [], args = [], changes = {};
    const set = (col, v, key) => { sets.push(`${col}=?`); args.push(v); changes[key || col] = v; };
    if (body.name !== undefined) set('name', str(body.name, { field: 'name', required: true, min: 2, max: 80 }));
    if (body.phone !== undefined) { const v = body.phone === null || body.phone === '' ? null : U.normPhone(body.phone); if (!v && !t.email && !(body.email)) throw bad('account needs phone or email', 'phone'); await uniqueCheck(v, undefined, t.id); set('phone', v); }
    if (body.email !== undefined) { const v = body.email === null || body.email === '' ? null : U.normEmail(body.email); if (!v && !t.phone && !(body.phone)) throw bad('account needs phone or email', 'email'); await uniqueCheck(undefined, v, t.id); set('email', v); }
    if (body.notes !== undefined) set('notes', str(body.notes, { field: 'notes', max: 500 }) || '');
    if (body.tags !== undefined) set('tags', JSON.stringify(parseTags(body.tags)), 'tags');
    if (body.expiresAt !== undefined) { if (t.role !== 'user') throw bad('only regular users have an expiry', 'expiresAt'); set('expires_at', parseDate(body.expiresAt, 'expiresAt'), 'expiresAt'); if (t.is_trial) { sets.push('is_trial=0'); } }
    if (body.planId !== undefined) { await planExists(body.planId); set('plan_id', body.planId, 'planId'); }
    if (body.role !== undefined && body.role !== t.role) {
      ownerOnly(actor);
      if (t.role === 'owner') throw new HttpError(403, 'owner_protected', 'The owner role cannot be changed');
      if (!['admin', 'user'].includes(body.role)) throw bad('role must be admin or user', 'role');
      set('role', body.role); sets.push('token_version=token_version+1');
      if (body.role === 'admin') { sets.push('expires_at=NULL', 'is_trial=0'); }
    }
    if (body.status !== undefined && body.status !== t.status) {
      if (!['active', 'suspended'].includes(body.status)) throw bad('status must be active or suspended', 'status');
      if (t.role === 'owner') throw new HttpError(403, 'owner_protected', 'The owner cannot be suspended');
      if (t.id === actor.id) throw new HttpError(403, 'forbidden', 'You cannot suspend yourself');
      set('status', body.status); sets.push('suspend_reason=?'); args.push(body.status === 'suspended' ? 'admin' : null);
    }
    if (!sets.length) return { account: pub(t) };
    sets.push('updated_at=?'); args.push(U.now());
    await q.run(`UPDATE accounts SET ${sets.join(',')} WHERE id=?`, ...args, t.id);
    const colMap = { expiresAt: 'expires_at', planId: 'plan_id' }, before = {}; for (const k of Object.keys(changes)) before[k] = t[colMap[k] || k] ?? null;
    await db.audit(actor, changes.status ? 'account.' + changes.status : 'account.update', t.id, { name: t.name, ...changes, before });
    return { account: pub(await q.one('SELECT * FROM accounts WHERE id=?', t.id)) };
  });
  route('POST', '/api/admin/accounts/:id/reset-password', async ({ req, params, body }) => {
    const actor = (await authenticate(req, 'admin')), t = (await target(actor, params.id));
    if (t.role === 'owner' && actor.id !== t.id) throw new HttpError(403, 'owner_protected', 'Only the owner can change the owner password');
    const generated = !body.password;
    const pw = generated ? crypto.randomBytes(7).toString('base64url') : U.password(body.password);
    (await q.run('UPDATE accounts SET password_hash=?, token_version=token_version+1, updated_at=? WHERE id=?', U.hashPassword(pw), U.now(), t.id));
    (await db.audit(actor, 'account.reset_password', t.id, { name: t.name }));
    return generated ? { temporaryPassword: pw } : { ok: true };
  });
  route('DELETE', '/api/admin/accounts/:id', async ({ req, params, body, url }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    if (t.role === 'owner') throw new HttpError(403, 'owner_protected', 'The owner account cannot be deleted');
    if (t.id === actor.id) throw new HttpError(403, 'forbidden', 'You cannot delete yourself');
    if (str(body.confirmName, { field: 'confirmName' }) !== t.name) throw bad('confirmName must match the account name', 'confirmName');
    if (url.searchParams.get('permanent') === '1') {
      ownerOnly(actor);
      if (!t.deleted_at) throw new HttpError(409, 'not_deleted', 'Move the account to the trash first');
      await q.run('DELETE FROM notice_reads WHERE account_id=?', t.id); await q.run('DELETE FROM accounts WHERE id=?', t.id);
      await db.audit(actor, 'account.purge', t.id, { name: t.name }); return { deleted: true, permanent: true };
    }
    if (t.deleted_at) throw new HttpError(409, 'deleted', 'Already in the trash');
    await q.run('UPDATE accounts SET deleted_at=?, token_version=token_version+1, updated_at=? WHERE id=?', U.now(), U.now(), t.id);
    await db.audit(actor, 'account.delete', t.id, { name: t.name });
    return { deleted: true, restorableUntil: new Date(Date.now() + 30 * 86400e3).toISOString() };
  });
  route('POST', '/api/admin/accounts/:id/restore', async ({ req, params }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    if (!t.deleted_at) throw new HttpError(409, 'not_deleted', 'Account is not deleted');
    if (new Date(t.deleted_at) < new Date(Date.now() - 30 * 86400e3)) throw new HttpError(410, 'expired', 'Restore window (30 days) has passed');
    await q.run('UPDATE accounts SET deleted_at=NULL, updated_at=? WHERE id=?', U.now(), t.id);
    await db.audit(actor, 'account.restore', t.id, { name: t.name });
    return { account: pub(await q.one('SELECT * FROM accounts WHERE id=?', t.id)) };
  });
  async function applyRenewal(t, planRow, days, from) {
    const base = Math.max(Date.now(), t.expires_at && !from ? new Date(t.expires_at).getTime() : 0);
    return new Date(base + days * 86400e3).toISOString();
  }
  route('POST', '/api/admin/accounts/:id/extend', async ({ req, params, body }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    if (t.deleted_at) throw new HttpError(409, 'deleted', 'Restore the account first');
    if (t.role !== 'user') throw bad('only regular users have an expiry');
    const plan = await q.one('SELECT * FROM plans WHERE id=?', t.plan_id);
    const days = U.int(body.days, { field: 'days', min: 1, max: 3650 }) ?? (plan?.duration_days || 30);
    const exp = await applyRenewal(t, plan, days);
    const reactivate = t.status === 'suspended' && t.suspend_reason === 'expired';
    await q.run(`UPDATE accounts SET expires_at=?, ${reactivate ? "status='active', suspend_reason=NULL," : ''} updated_at=? WHERE id=?`, exp, U.now(), t.id);
    await db.audit(actor, 'account.extend', t.id, { name: t.name, days, expiresAt: exp, reactivated: reactivate });
    return { account: pub(await q.one('SELECT * FROM accounts WHERE id=?', t.id)) };
  });
  route('POST', '/api/admin/accounts/:id/activate', async ({ req, params, body }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    if (t.deleted_at) throw new HttpError(409, 'deleted', 'Restore the account first');
    if (t.role !== 'user') throw bad('only regular users can be activated with a payment');
    const planId = str(body.planId, { field: 'planId', required: true, max: 60 });
    const plan = await q.one('SELECT * FROM plans WHERE id=?', planId); if (!plan) throw bad('unknown plan', 'planId');
    const method = body.method; if (!['cash', 'transfer', 'receipt', 'other'].includes(method)) throw bad('method must be cash, transfer, receipt or other', 'method');
    const amount = U.num(body.amount, { field: 'amount', max: 1e8 }); if (amount === undefined) throw bad('amount is required', 'amount');
    const note = str(body.note, { field: 'note', max: 300 }) || '';
    const days = U.int(body.days, { field: 'days', min: 1, max: 3650 }) ?? plan.duration_days;
    const exp = await applyRenewal(t, plan, days, t.plan_id !== planId);
    await q.run("UPDATE accounts SET plan_id=?, expires_at=?, is_trial=0, status='active', suspend_reason=NULL, updated_at=? WHERE id=?", planId, exp, U.now(), t.id);
    const pid = U.uid('pay');
    await q.run('INSERT INTO payments(id,account_id,account_name,plan_id,amount,currency,method,note,period_days,expires_after,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', pid, t.id, t.name, planId, amount, plan.currency, method, note, days, exp, U.now(), actor.name);
    await db.audit(actor, 'account.activate', t.id, { name: t.name, planId, amount, method, expiresAt: exp });
    return { account: pub(await q.one('SELECT * FROM accounts WHERE id=?', t.id)), paymentId: pid };
  });
  const toPayment = (r) => ({ id: r.id, accountId: r.account_id, accountName: r.account_name, planId: r.plan_id, amount: Number(r.amount), currency: r.currency, method: r.method, note: r.note, periodDays: r.period_days, expiresAfter: r.expires_after, createdAt: r.created_at, createdBy: r.created_by });
  route('GET', '/api/admin/accounts/:id/history', async ({ req, params }) => {
    const actor = await authenticate(req, 'admin'), t = await target(actor, params.id);
    return {
      payments: (await q.all('SELECT * FROM payments WHERE account_id=? ORDER BY created_at DESC LIMIT 100', t.id)).map(toPayment),
      redemptions: (await q.all('SELECT * FROM redemptions WHERE account_id=? ORDER BY created_at DESC LIMIT 100', t.id)).map((r) => ({ id: r.id, code: r.code, planId: r.plan_id, originalPrice: Number(r.original_price), discount: Number(r.discount), finalPrice: Number(r.final_price), createdAt: r.created_at })),
    };
  });

  // discount codes (owner writes)
  const toCode = (c) => ({ id: c.id, code: c.code, type: c.type, value: Number(c.value), maxUses: c.max_uses, usedCount: c.used_count, expiresAt: c.expires_at, active: !!c.active, note: c.note, createdAt: c.created_at, createdBy: c.created_by });
  route('GET', '/api/admin/codes', async ({ req }) => { await authenticate(req, 'admin'); return { items: (await q.all('SELECT * FROM discount_codes ORDER BY created_at DESC LIMIT 200')).map(toCode) }; });
  route('POST', '/api/admin/codes', async ({ req, body }) => {
    const a = await authenticate(req, 'admin'); ownerOnly(a);
    const code = str(body.code, { field: 'code', required: true, min: 3, max: 30 }).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(code)) throw bad('code may only contain letters, digits, - and _', 'code');
    if (!['percent', 'fixed'].includes(body.type)) throw bad('type must be percent or fixed', 'type');
    const value = U.num(body.value, { field: 'value', min: 0.01, max: body.type === 'percent' ? 100 : 1e7 }); if (value === undefined) throw bad('value is required', 'value');
    const maxUses = U.int(body.maxUses, { field: 'maxUses', min: 1, max: 1e7 });
    if (await q.one('SELECT id FROM discount_codes WHERE code=?', code)) throw new HttpError(409, 'conflict', 'Code already exists', { field: 'code' });
    const id = U.uid('cod');
    await q.run('INSERT INTO discount_codes(id,code,type,value,max_uses,used_count,expires_at,active,note,created_at,created_by) VALUES(?,?,?,?,?,0,?,1,?,?,?)', id, code, body.type, value, maxUses ?? null, parseDate(body.expiresAt ?? null, 'expiresAt'), str(body.note, { field: 'note', max: 200 }) || '', U.now(), a.name);
    await db.audit(a, 'code.create', id, { code, type: body.type, value });
    return { status: 201, body: { code: toCode(await q.one('SELECT * FROM discount_codes WHERE id=?', id)) } };
  });
  route('PATCH', '/api/admin/codes/:id', async ({ req, params, body }) => {
    const a = await authenticate(req, 'admin'); ownerOnly(a);
    const c = await q.one('SELECT * FROM discount_codes WHERE id=?', params.id); if (!c) throw new HttpError(404, 'not_found', 'Code not found');
    const sets = [], args = [];
    if (body.active !== undefined) { sets.push('active=?'); args.push(body.active ? 1 : 0); }
    if (body.maxUses !== undefined) { sets.push('max_uses=?'); args.push(body.maxUses === null ? null : U.int(body.maxUses, { field: 'maxUses', min: 1, max: 1e7 })); }
    if (body.expiresAt !== undefined) { sets.push('expires_at=?'); args.push(parseDate(body.expiresAt, 'expiresAt')); }
    if (body.note !== undefined) { sets.push('note=?'); args.push(str(body.note, { field: 'note', max: 200 }) || ''); }
    if (sets.length) await q.run(`UPDATE discount_codes SET ${sets.join(',')} WHERE id=?`, ...args, c.id);
    await db.audit(a, 'code.update', c.id, { code: c.code });
    return { code: toCode(await q.one('SELECT * FROM discount_codes WHERE id=?', c.id)) };
  });
  route('DELETE', '/api/admin/codes/:id', async ({ req, params }) => { const a = await authenticate(req, 'admin'); ownerOnly(a); await q.run('DELETE FROM discount_codes WHERE id=?', params.id); await db.audit(a, 'code.delete', params.id); return { deleted: true }; });
  route('GET', '/api/admin/codes/:id/redemptions', async ({ req, params }) => {
    await authenticate(req, 'admin');
    return { items: (await q.all('SELECT r.*, a.name AS account_name FROM redemptions r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.code_id=? ORDER BY r.created_at DESC LIMIT 200', params.id)).map((r) => ({ id: r.id, accountId: r.account_id, accountName: r.account_name, planId: r.plan_id, originalPrice: Number(r.original_price), discount: Number(r.discount), finalPrice: Number(r.final_price), createdAt: r.created_at })) };
  });

  // plans (owner writes)
  route('GET', '/api/admin/plans', async ({ req }) => { (await authenticate(req, 'admin')); return { items: (await plansList(false)) }; });
  function planFields(body, partial) {
    const f = {};
    const pick = (k, v) => { if (v !== undefined) f[k] = v; };
    pick('name', str(body.name, { field: 'name', required: !partial, max: 60 }));
    pick('name_ar', str(body.nameAr, { field: 'nameAr', required: !partial, max: 60 }));
    pick('price', U.num(body.price, { field: 'price', max: 1e7 }));
    pick('currency', str(body.currency, { field: 'currency', max: 5 }));
    if (body.period !== undefined) { if (!['month', 'year', 'once'].includes(body.period)) throw bad('period must be month, year or once', 'period'); f.period = body.period; }
    if (body.features !== undefined) { if (!Array.isArray(body.features) || body.features.length > 20 || body.features.some((x) => typeof x !== 'string' || x.length > 120)) throw bad('features must be up to 20 short texts', 'features'); f.features = JSON.stringify(body.features); }
    if (body.active !== undefined) f.active = body.active ? 1 : 0;
    pick('sort', U.int(body.sort, { field: 'sort', min: 0, max: 999 }));
    for (const [bk, col] of [['maxWallets', 'max_wallets'], ['maxTxPerMonth', 'max_transactions'], ['maxMembers', 'max_members']])
      if (body.limits && body.limits[bk] !== undefined) f[col] = body.limits[bk] === null || body.limits[bk] === '' ? null : U.int(body.limits[bk], { field: bk, min: 0, max: 1e9 });
    if (body.durationDays !== undefined) f.duration_days = U.int(body.durationDays, { field: 'durationDays', min: 1, max: 3650 });
    return f;
  }
  route('POST', '/api/admin/plans', async ({ req, body }) => {
    const a = (await authenticate(req, 'admin')); ownerOnly(a);
    const id = str(body.id, { field: 'id', required: true, max: 40 });
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(id)) throw bad('id must be lowercase letters, digits, underscore', 'id');
    if ((await q.one('SELECT id FROM plans WHERE id=?', id))) throw new HttpError(409, 'conflict', 'Plan id exists', { field: 'id' });
    const f = planFields(body, false);
    (await q.run('INSERT INTO plans(id,name,name_ar,price,currency,period,features,active,sort,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, f.name, f.name_ar, f.price ?? 0, f.currency || 'EGP', f.period || 'month', f.features || '[]', f.active ?? 1, f.sort ?? 0, U.now()));
    for (const col of ['max_wallets', 'max_transactions', 'max_members', 'duration_days']) if (f[col] !== undefined) await q.run(`UPDATE plans SET ${col}=? WHERE id=?`, f[col], id);
    (await db.audit(a, 'plan.create', id, { price: f.price }));
    return { status: 201, body: { plan: db.toPlan((await q.one('SELECT * FROM plans WHERE id=?', id))) } };
  });
  route('PATCH', '/api/admin/plans/:id', async ({ req, params, body }) => {
    const a = (await authenticate(req, 'admin')); ownerOnly(a);
    if (!(await q.one('SELECT id FROM plans WHERE id=?', params.id))) throw new HttpError(404, 'not_found', 'Plan not found');
    const f = planFields(body, true), cols = Object.keys(f);
    const planBefore = db.toPlan(await q.one('SELECT * FROM plans WHERE id=?', params.id));
    if (cols.length) (await q.run(`UPDATE plans SET ${cols.map((c) => c + '=?').join(',')} WHERE id=?`, ...cols.map((c) => f[c]), params.id));
    const planAfter = db.toPlan(await q.one('SELECT * FROM plans WHERE id=?', params.id));
    const pb = {}, pa = {}; for (const k of Object.keys(planAfter)) if (JSON.stringify(planAfter[k]) !== JSON.stringify(planBefore[k])) { pb[k] = planBefore[k]; pa[k] = planAfter[k]; }
    (await db.audit(a, 'plan.update', params.id, { ...f, before: pb, after: pa }));
    return { plan: db.toPlan((await q.one('SELECT * FROM plans WHERE id=?', params.id))) };
  });
  route('DELETE', '/api/admin/plans/:id', async ({ req, params }) => {
    const a = (await authenticate(req, 'admin')); ownerOnly(a);
    if (params.id === 'free') throw new HttpError(403, 'forbidden', 'The free plan cannot be deleted');
    const used = (await q.one('SELECT COUNT(*) n FROM accounts WHERE plan_id=?', params.id)).n;
    if (used) throw new HttpError(409, 'in_use', `${used} account(s) use this plan. Deactivate it instead.`);
    (await q.run('DELETE FROM plans WHERE id=?', params.id)); (await db.audit(a, 'plan.delete', params.id));
    return { deleted: true };
  });

  // settings (owner writes)
  route('GET', '/api/admin/settings', async ({ req }) => { (await authenticate(req, 'admin')); return (await db.getSettings()); });
  route('PUT', '/api/admin/settings/:group', async ({ req, params, body }) => {
    const a = (await authenticate(req, 'admin')); ownerOnly(a);
    const clean = validateGroup(params.group, body.value);
    if (clean.trial_plan_id) await planExists(clean.trial_plan_id);
    const prev = (await db.getSettings())[params.group];
    const merged = { ...prev, ...clean };
    if (params.group === 'ui') merged.version = (Number(prev.version) || 0) + 1;
    if (params.group === 'update' && merged.min_version_code > merged.latest_version_code) throw bad('min_version_code cannot exceed latest_version_code', 'min_version_code');
    (await db.setSettingGroup(params.group, merged));
    const sb = {}; if (params.group !== 'ui') for (const k of Object.keys(clean)) sb[k] = prev[k] ?? null;
    (await db.audit(a, 'settings.' + params.group, params.group, params.group === 'ui' ? { version: merged.version, strings: Object.keys(merged.strings || {}).length, icons: Object.keys(merged.icons || {}).length, colors: Object.keys(merged.colors || {}).length } : { ...clean, before: sb }));
    return { [params.group]: merged };
  });

  // uploaded images (logo, hero art, custom icons). Stored in the database because serverless has no disk.
  const ASSET_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
  route('GET', '/api/admin/assets', async ({ req }) => {
    await authenticate(req, 'admin');
    return { items: (await q.all('SELECT id,name,mime,size,created_at FROM assets ORDER BY created_at DESC LIMIT 200')).map((r) => ({ id: r.id, name: r.name, mime: r.mime, size: r.size, createdAt: r.created_at, url: '/api/v1/assets/' + r.id })) };
  });
  route('POST', '/api/admin/assets', async ({ req, body }) => {
    const a = await authenticate(req, 'admin'); ownerOnly(a);
    const mime = String(body.mime || '');
    if (!ASSET_MIME[mime]) throw bad('Only PNG, JPEG, WebP or SVG images', 'mime');
    const data = String(body.data || '').replace(/^data:[^,]*,/, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(data) || !data) throw bad('data must be base64', 'data');
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length > 700e3) throw bad('Image is larger than 700 KB', 'data');
    if (mime === 'svg' || mime === 'image/svg+xml') { const t = bytes.toString('utf8'); if (/<\s*(script|foreignObject|iframe)|on[a-z]+\s*=|javascript:/i.test(t)) throw bad('SVG contains disallowed markup', 'data'); }
    const id = U.uid('img').replace(/[^A-Za-z0-9_-]/g, '');
    await q.run('INSERT INTO assets(id,name,mime,size,data,created_at) VALUES(?,?,?,?,?,?)', id, str(body.name, { field: 'name', max: 80 }) || 'image', mime, bytes.length, bytes.toString('base64'), U.now());
    await db.audit(a, 'asset.upload', id, { mime, size: bytes.length });
    return { status: 201, body: { asset: { id, name: body.name || 'image', mime, size: bytes.length, url: '/api/v1/assets/' + id } } };
  });
  route('DELETE', '/api/admin/assets/:id', async ({ req, params }) => {
    const a = await authenticate(req, 'admin'); ownerOnly(a);
    const r = await q.run('DELETE FROM assets WHERE id=?', params.id);
    if (!r.changes) throw new HttpError(404, 'not_found', 'Asset not found');
    await db.audit(a, 'asset.delete', params.id);
    return { deleted: true };
  });
  route('GET', '/api/v1/assets/:id', async ({ params }) => {   // public, unguessable id, immutable
    const r = await q.one('SELECT mime,data FROM assets WHERE id=?', params.id);
    if (!r) throw new HttpError(404, 'not_found', 'Asset not found');
    return { raw: true, status: 200, headers: { 'Content-Type': r.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }, body: Buffer.from(r.data, 'base64') };
  });

  // notices / broadcast (targeted, schedulable, with read state)
  async function recipientCount(n) {
    if (n.target_type === 'all') return (await q.one('SELECT COUNT(*) n FROM accounts WHERE deleted_at IS NULL')).n;
    if (n.target_type === 'plan') return (await q.one('SELECT COUNT(*) n FROM accounts WHERE deleted_at IS NULL AND plan_id=?', n.target_value)).n;
    if (n.target_type === 'suspended') return (await q.one("SELECT COUNT(*) n FROM accounts WHERE deleted_at IS NULL AND status='suspended'")).n;
    return 1;
  }
  route('GET', '/api/admin/notices', async ({ req }) => {
    await authenticate(req, 'admin');
    const rows = await q.all('SELECT n.*, (SELECT COUNT(*) FROM notice_reads r WHERE r.notice_id=n.id) AS read_count FROM notices n ORDER BY n.created_at DESC LIMIT 100');
    const items = [];
    for (const n of rows) {
      let targetLabel = null;
      if (n.target_type === 'account') targetLabel = (await q.one('SELECT name FROM accounts WHERE id=?', n.target_value))?.name || n.target_value;
      if (n.target_type === 'plan') targetLabel = (await q.one('SELECT name_ar FROM plans WHERE id=?', n.target_value))?.name_ar || n.target_value;
      items.push({ id: n.id, title: n.title, body: n.body, level: n.level, active: !!n.active, createdAt: n.created_at, expiresAt: n.expires_at, sendAt: n.send_at, createdBy: n.created_by,
        targetType: n.target_type, targetValue: n.target_value, targetLabel, readCount: n.read_count, recipients: await recipientCount(n), scheduled: !!n.send_at && n.send_at > U.now() });
    }
    return { items };
  });
  route('POST', '/api/admin/notices', async ({ req, body }) => {
    const a = await authenticate(req, 'admin');
    const title = str(body.title, { field: 'title', required: true, max: 80 }), text = str(body.body, { field: 'body', required: true, max: 600 });
    const level = body.level || 'info'; if (!['info', 'warning', 'success'].includes(level)) throw bad('bad level', 'level');
    const tt = body.targetType || 'all'; if (!['all', 'account', 'plan', 'suspended'].includes(tt)) throw bad('targetType must be all, account, plan or suspended', 'targetType');
    let tv = null;
    if (tt === 'account') { tv = str(body.targetValue, { field: 'targetValue', required: true, max: 60 }); if (!(await q.one('SELECT id FROM accounts WHERE id=? AND deleted_at IS NULL', tv))) throw bad('unknown account', 'targetValue'); }
    if (tt === 'plan') { tv = str(body.targetValue, { field: 'targetValue', required: true, max: 60 }); await planExists(tv); }
    const id = U.uid('ntc');
    await q.run('INSERT INTO notices(id,title,body,level,active,created_at,expires_at,created_by,target_type,target_value,send_at) VALUES(?,?,?,?,1,?,?,?,?,?,?)', id, title, text, level, U.now(), parseDate(body.expiresAt ?? null, 'expiresAt'), a.name, tt, tv, parseDate(body.sendAt ?? null, 'sendAt'));
    await db.audit(a, 'notice.create', id, { title, target: tt + (tv ? ':' + tv : ''), scheduled: body.sendAt || null });
    return { status: 201, body: { id } };
  });
  route('GET', '/api/admin/notices/:id/reads', async ({ req, params }) => {
    await authenticate(req, 'admin');
    return { items: (await q.all('SELECT r.account_id, r.read_at, a.name FROM notice_reads r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.notice_id=? ORDER BY r.read_at DESC LIMIT 500', params.id)).map((r) => ({ accountId: r.account_id, name: r.name, readAt: r.read_at })) };
  });
  route('PATCH', '/api/admin/notices/:id', async ({ req, params, body }) => {
    const a = await authenticate(req, 'admin');
    if (!(await q.one('SELECT id FROM notices WHERE id=?', params.id))) throw new HttpError(404, 'not_found', 'Notice not found');
    await q.run('UPDATE notices SET active=? WHERE id=?', body.active ? 1 : 0, params.id);
    await db.audit(a, body.active ? 'notice.activate' : 'notice.deactivate', params.id); return { ok: true };
  });
  route('DELETE', '/api/admin/notices/:id', async ({ req, params }) => { const a = await authenticate(req, 'admin'); await q.run('DELETE FROM notice_reads WHERE notice_id=?', params.id); await q.run('DELETE FROM notices WHERE id=?', params.id); await db.audit(a, 'notice.delete', params.id); return { deleted: true }; });

  const auditFilter = (sp) => {
    const where = ['1=1'], args = [];
    if (sp.get('action')) { where.push('action LIKE ?'); args.push(sp.get('action').replace(/[%_]/g, '').slice(0, 40) + '%'); }
    if (sp.get('actor')) { where.push('actor_id=?'); args.push(sp.get('actor').slice(0, 60)); }
    const t = (sp.get('q') || '').trim().replace(/[%_]/g, '').slice(0, 60);
    if (t) { where.push("(LOWER(COALESCE(target,'')) LIKE ? OR LOWER(COALESCE(detail,'')) LIKE ? OR LOWER(COALESCE(actor_name,'')) LIKE ?)"); const l = `%${t.toLowerCase()}%`; args.push(l, l, l); }
    for (const [k, op] of [['from', '>='], ['to', '<=']]) if (sp.get(k)) { const d = new Date(sp.get(k)); if (isNaN(d)) throw bad(k + ' is not a valid date', k); where.push('ts' + op + '?'); args.push(k === 'to' && sp.get(k).length <= 10 ? new Date(d.getTime() + 86400e3 - 1).toISOString() : d.toISOString()); }
    return { W: 'WHERE ' + where.join(' AND '), args };
  };
  const toAudit = (r) => ({ id: r.id, ts: r.ts, actorId: r.actor_id, actorName: r.actor_name, action: r.action, target: r.target, detail: r.detail ? JSON.parse(r.detail) : null });
  route('GET', '/api/admin/audit', async ({ req, url }) => {
    (await authenticate(req, 'admin'));
    const sp = url.searchParams, f = auditFilter(sp);
    const limit = Math.min(200, Number(sp.get('limit')) || 50), page = Math.max(1, Number(sp.get('page')) || 1);
    const total = (await q.one(`SELECT COUNT(*) n FROM audit ${f.W}`, ...f.args)).n;
    const items = (await q.all(`SELECT * FROM audit ${f.W} ORDER BY id DESC LIMIT ? OFFSET ?`, ...f.args, limit, (page - 1) * limit)).map(toAudit);
    const actors = (await q.all('SELECT actor_id, MAX(actor_name) AS name FROM audit WHERE actor_id IS NOT NULL GROUP BY actor_id')).map((r) => ({ id: r.actor_id, name: r.name }));
    return { items, total, page, limit, actors };
  });
  route('GET', '/api/admin/audit/export.csv', async ({ req, url }) => {
    const actor = await authenticate(req, 'admin'); ownerOnly(actor);
    const f = auditFilter(url.searchParams);
    const rows = (await q.all(`SELECT * FROM audit ${f.W} ORDER BY id DESC LIMIT 20000`, ...f.args)).map(toAudit);
    const lines = [['time', 'actor', 'action', 'target', 'detail'].join(',')].concat(rows.map((r) => [r.ts, r.actorName, r.action, r.target, r.detail ? JSON.stringify(r.detail) : ''].map(csvCell).join(',')));
    await db.audit(actor, 'audit.export', null, { rows: rows.length });
    return { raw: true, status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="masary-audit.csv"', 'Cache-Control': 'no-store' }, body: '\ufeff' + lines.join('\r\n') };
  });

  // ---------- bulk actions on subscribers ----------
  route('POST', '/api/admin/accounts/bulk', async ({ req, body }) => {
    const actor = await authenticate(req, 'admin');
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((x) => typeof x === 'string'))] : [];
    if (!ids.length || ids.length > 200) throw bad('ids must be 1-200 account ids', 'ids');
    const action = body.action;
    if (!['suspend', 'unsuspend', 'extend', 'tag', 'plan'].includes(action)) throw bad('action must be suspend, unsuspend, extend, tag or plan', 'action');
    let days, tag, plan;
    if (action === 'extend') days = U.int(body.days, { field: 'days', min: 1, max: 3650, required: true });
    if (action === 'tag') { tag = str(body.tag, { field: 'tag', required: true, max: 24 }); }
    if (action === 'plan') { plan = await q.one('SELECT * FROM plans WHERE id=?', str(body.planId, { field: 'planId', required: true, max: 60 })); if (!plan) throw bad('unknown plan', 'planId'); }
    let done = 0; const skipped = [];
    for (const id of ids) {
      const t = await q.one('SELECT * FROM accounts WHERE id=?', id);
      if (!t || t.deleted_at || t.role !== 'user') { skipped.push(id); continue; }
      const now = U.now();
      if (action === 'suspend') await q.run("UPDATE accounts SET status='suspended', suspend_reason='admin', updated_at=? WHERE id=?", now, id);
      else if (action === 'unsuspend') await q.run("UPDATE accounts SET status='active', suspend_reason=NULL, updated_at=? WHERE id=?", now, id);
      else if (action === 'extend') { const p = await q.one('SELECT * FROM plans WHERE id=?', t.plan_id); const exp = await applyRenewal(t, p, days); await q.run("UPDATE accounts SET expires_at=?, updated_at=? WHERE id=?", exp, now, id); }
      else if (action === 'plan') await q.run('UPDATE accounts SET plan_id=?, updated_at=? WHERE id=?', plan.id, now, id);
      else if (action === 'tag') { let tags = []; try { tags = JSON.parse(t.tags || '[]'); } catch {} if (!tags.includes(tag) && tags.length < 10) tags.push(tag); await q.run('UPDATE accounts SET tags=?, updated_at=? WHERE id=?', JSON.stringify(tags), now, id); }
      done++;
    }
    await db.audit(actor, 'account.bulk', null, { action, count: done, skipped: skipped.length, days, tag, planId: plan && plan.id });
    return { done, skipped: skipped.length };
  });

  // ---------- payments ledger ----------
  const PAY_METHODS = ['cash', 'transfer', 'receipt', 'other'];
  const payFilter = (sp) => {
    const where = ['1=1'], args = [];
    if (sp.get('account')) { where.push('account_id=?'); args.push(sp.get('account').slice(0, 60)); }
    if (sp.get('method')) { if (!PAY_METHODS.includes(sp.get('method'))) throw bad('bad method', 'method'); where.push('method=?'); args.push(sp.get('method')); }
    if (sp.get('plan')) { where.push('plan_id=?'); args.push(sp.get('plan').slice(0, 60)); }
    const t = (sp.get('q') || '').trim().replace(/[%_]/g, '').slice(0, 60);
    if (t) { where.push("(LOWER(COALESCE(account_name,'')) LIKE ? OR LOWER(note) LIKE ?)"); args.push(`%${t.toLowerCase()}%`, `%${t.toLowerCase()}%`); }
    for (const [k, op] of [['from', '>='], ['to', '<=']]) if (sp.get(k)) { const d = new Date(sp.get(k)); if (isNaN(d)) throw bad(k + ' is not a valid date', k); where.push('created_at' + op + '?'); args.push(k === 'to' && sp.get(k).length <= 10 ? new Date(d.getTime() + 86400e3 - 1).toISOString() : d.toISOString()); }
    return { W: 'WHERE ' + where.join(' AND '), args };
  };
  route('GET', '/api/admin/payments', async ({ req, url }) => {
    await authenticate(req, 'admin');
    const f = payFilter(url.searchParams);
    const all = (await q.all(`SELECT * FROM payments ${f.W} ORDER BY created_at DESC LIMIT 5000`, ...f.args)).map(toPayment);
    const byMethod = {}, byMonth = {}; let total = 0;
    for (const p of all) { total += p.amount; byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; const m = (p.createdAt || '').slice(0, 7); byMonth[m] = (byMonth[m] || 0) + p.amount; }
    const months = Object.keys(byMonth).sort().slice(-12).map((m) => ({ month: m, total: byMonth[m] }));
    return { items: all.slice(0, 200), count: all.length, totals: { total, average: all.length ? total / all.length : 0, byMethod, months } };
  });
  route('GET', '/api/admin/payments/export.csv', async ({ req, url }) => {
    const actor = await authenticate(req, 'admin');
    const f = payFilter(url.searchParams);
    const rows = (await q.all(`SELECT * FROM payments ${f.W} ORDER BY created_at DESC LIMIT 20000`, ...f.args)).map(toPayment);
    const lines = [['date', 'subscriber', 'plan', 'amount', 'currency', 'method', 'note', 'recorded_by'].join(',')].concat(rows.map((p) => [p.createdAt, p.accountName, p.planId, p.amount, p.currency, p.method, p.note, p.createdBy].map(csvCell).join(',')));
    await db.audit(actor, 'payments.export', null, { rows: rows.length });
    return { raw: true, status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="masary-payments.csv"', 'Cache-Control': 'no-store' }, body: '\ufeff' + lines.join('\r\n') };
  });
  // record a payment on its own (no plan change), e.g. a top-up, a refund (negative), or an old payment
  route('POST', '/api/admin/payments', async ({ req, body }) => {
    const actor = await authenticate(req, 'admin');
    const t = await target(actor, str(body.accountId, { field: 'accountId', required: true, max: 60 }));
    const method = body.method; if (!PAY_METHODS.includes(method)) throw bad('method must be cash, transfer, receipt or other', 'method');
    const amount = U.num(body.amount, { field: 'amount', min: -1e8, max: 1e8 }); if (amount === undefined || amount === 0) throw bad('amount is required and cannot be 0', 'amount');
    const note = str(body.note, { field: 'note', max: 300 }) || '';
    const when = body.date ? parseDate(body.date, 'date') : U.now();
    if (new Date(when) > new Date(Date.now() + 86400e3)) throw bad('date cannot be in the future', 'date');
    let planId = body.planId || t.plan_id || null; if (planId) await planExists(planId);
    const pid = U.uid('pay');
    await q.run('INSERT INTO payments(id,account_id,account_name,plan_id,amount,currency,method,note,period_days,expires_after,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', pid, t.id, t.name, planId, amount, 'EGP', method, note, null, null, when, actor.name);
    await db.audit(actor, 'payment.record', t.id, { name: t.name, amount, method, note, date: when });
    return { status: 201, body: { payment: toPayment(await q.one('SELECT * FROM payments WHERE id=?', pid)) } };
  });
  route('DELETE', '/api/admin/payments/:id', async ({ req, params }) => {
    const actor = await authenticate(req, 'admin'); ownerOnly(actor);
    const p = await q.one('SELECT * FROM payments WHERE id=?', params.id); if (!p) throw new HttpError(404, 'not_found', 'Payment not found');
    await q.run('DELETE FROM payments WHERE id=?', params.id);
    await db.audit(actor, 'payment.delete', p.account_id, { name: p.account_name, amount: Number(p.amount), method: p.method, note: p.note, date: p.created_at });
    return { deleted: true };
  });

  // ---------- full backup (owner) ----------
  route('GET', '/api/admin/backup.json', async ({ req }) => {
    const actor = await authenticate(req, 'admin'); ownerOnly(actor);
    const data = {
      exportedAt: U.now(),
      accounts: (await q.all('SELECT * FROM accounts')).map(pub),
      plans: await plansList(false), settings: await db.getSettings(),
      codes: (await q.all('SELECT * FROM discount_codes')).map(toCode),
      payments: (await q.all('SELECT * FROM payments ORDER BY created_at')).map(toPayment),
      notices: await q.all('SELECT * FROM notices'),
    };
    await db.audit(actor, 'backup.export', null, { accounts: data.accounts.length, payments: data.payments.length });
    return { raw: true, status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="masary-backup.json"', 'Cache-Control': 'no-store' }, body: JSON.stringify(data, null, 1) };
  });

  // ---------- http plumbing ----------
  const PUB = path.join(__dirname, '..', 'public');
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
  const secHeaders = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
  };
  const PREVIEW_HEADERS = { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'none'; frame-ancestors 'self'" };
  function send(res, status, obj, extra = {}) {
    const b = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...secHeaders, ...extra });
    res.end(b);
  }
  function readBody(req, limit = 100e3) {
    return new Promise((resolve, reject) => {
      if (req.body !== undefined && req.body !== null && !req.readable) { // some hosts pre-parse the body
        let b = req.body; if (Buffer.isBuffer(b)) b = b.toString(); if (typeof b === 'string') { if (!b) return resolve({}); try { b = JSON.parse(b); } catch { return reject(bad('Body must be a JSON object')); } }
        return b && typeof b === 'object' && !Array.isArray(b) ? resolve(b) : reject(bad('Body must be a JSON object'));
      }
      let n = 0; const chunks = [];
      req.on('data', (c) => { n += c.length; if (n > limit) { reject(new HttpError(413, 'too_large', 'Body too large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => {
        if (!chunks.length) return resolve({});
        try { const o = JSON.parse(Buffer.concat(chunks).toString()); resolve(o && typeof o === 'object' && !Array.isArray(o) ? o : (() => { throw 0; })()); }
        catch { reject(bad('Body must be a JSON object')); }
      });
      req.on('error', reject);
    });
  }
  function serveStatic(req, res, pathname) {
    let rel = pathname === '/' || pathname === '/admin' ? '/index.html' : pathname;
    if (/^\/(terms|privacy)\/?$/.test(pathname)) rel = '/' + pathname.replace(/\//g, '') + '/index.html';
    const file = path.normalize(path.join(PUB, rel));
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, secHeaders); return res.end('Not found'); }
    const hdr = rel.startsWith('/preview/') ? { ...secHeaders, ...PREVIEW_HEADERS } : secHeaders;   // the panel frames its own preview page
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...hdr });
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      // CORS for the app's WebView (its page origin is file:// or similar, so every call is cross-origin).
      // Only the app API and health are opened; /api/admin stays same-origin. Auth is a Bearer token, never cookies, so '*' is safe.
      const appApi = url.pathname === '/api/health' || url.pathname.startsWith('/api/v1/');
      if (appApi) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Max-Age', '86400');
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) { res.writeHead(204, { ...secHeaders, 'Content-Length': '0' }); return res.end(); }
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, secHeaders); return res.end(); }
        return serveStatic(req, res, decodeURIComponent(url.pathname));
      }
      let matched = null, params = {}, pathOk = false;
      for (const r of routes) {
        const m = r.re.exec(url.pathname); if (!m) continue; pathOk = true;
        if (r.method !== req.method) continue;
        matched = r; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); break;
      }
      if (!matched) throw pathOk ? new HttpError(405, 'method_not_allowed', 'Method not allowed') : new HttpError(404, 'not_found', 'No such endpoint');
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req, url.pathname === '/api/admin/assets' ? 1.1e6 : 100e3) : {};
      const out = await matched.handler({ req, res, url, params, body });
      if (out && out.raw) { res.writeHead(out.status || 200, { ...out.headers, ...secHeaders }); res.end(out.body); }
      else if (out && out.status && out.body) send(res, out.status, out.body); else send(res, 200, out);
    } catch (e) {
      if (e instanceof HttpError) send(res, e.status, { error: { code: e.code, message: e.message, ...(e.extra || {}) } }, e.extra?.retryAfter ? { 'Retry-After': e.extra.retryAfter } : {});
      else { console.error(e); send(res, 500, { error: { code: 'internal', message: 'Internal error' } }); }
    }
  });
  server.requestTimeout = 15000; server.headersTimeout = 10000;
  return { server, db, bootstrap, sweep, maybeSweep };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  createApp().then(({ server, bootstrap }) => {
  server.listen(port, '0.0.0.0', () => {
    console.log(`Masary server listening on :${port}  (panel: /  health: /api/health)`);
    if (bootstrap?.password) console.log(`\n*** Owner account created. One-time password: ${bootstrap.password}\n*** Save it now; it is not shown again.\n`);
  });
  const stop = () => server.close(() => process.exit(0)); process.on('SIGTERM', stop); process.on('SIGINT', stop);
  }).catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
}
module.exports = { createApp };
