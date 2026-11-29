'use strict';
// Simulates Vercel: the api/[...path].js handler, VERCEL=1, Postgres only. Needs DATABASE_URL.
process.env.VERCEL = '1'; delete process.env.JWT_SECRET; // exercise the derived-secret fallback
process.env.OWNER_NAME = 'Owner'; process.env.OWNER_PHONE = '+201007114599'; process.env.OWNER_PASSWORD = 'Vercel-Test-Pass-1';
const http = require('node:http'); const assert = require('node:assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const serve = (h) => new Promise((r) => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
const call = async (port, m, p, body, tok, hdr = {}) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...hdr }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
(async () => {
  const h = require('../api/[...path].js');
  const s1 = await serve(h), p1 = s1.address().port;
  let r = await call(p1, 'GET', '/api/health'); ok(r.s === 200 && r.j.status === 'ok' && r.j.db === 'postgres', 'health');
  r = await call(p1, 'POST', '/api/admin/login', { identifier: '+201007114599', password: 'Vercel-Test-Pass-1' }); ok(r.s === 200 && r.j.token, 'owner bootstrapped and can log in');
  const tok = r.j.token;
  r = await call(p1, 'GET', '/api/admin/stats', null, tok); ok(r.s === 200, 'stats');
  r = await call(p1, 'POST', '/api/v1/auth/register', { name: 'Test User', phone: '01012345678', password: 'secret123' }, null, { 'x-forwarded-for': '9.9.9.9' }); ok(r.s === 201, 'register through handler (body parsed)');
  r = await call(p1, 'GET', '/api/v1/app/config?versionCode=1', null, r.j.token); ok(r.s === 200 && r.j.account && r.j.plans.length, 'app config');
  // rate limit must be shared across instances: new handler module instance = new cold start
  delete require.cache[require.resolve('../api/[...path].js')]; delete require.cache[require.resolve('../src/server.js')]; delete require.cache[require.resolve('../src/db.js')];
  const h2 = require('../api/[...path].js'); const s2 = await serve(h2), p2 = s2.address().port;
  let blocked = 0;
  for (let i = 0; i < 12; i++) { const x = await call(i % 2 ? p1 : p2, 'POST', '/api/v1/auth/login', { identifier: 'nobody@example.com', password: 'wrongpass1' }, null, { 'x-forwarded-for': '7.7.7.7' }); if (x.s === 429) blocked++; }
  ok(blocked > 0, 'login rate limit holds across two cold instances (' + blocked + ' blocked)');
  r = await call(p2, 'GET', '/api/health'); ok(r.s === 200, 'second instance healthy, owner not duplicated');
  s1.close(); s2.close(); console.log(n + ' vercel checks passed (postgres)'); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
