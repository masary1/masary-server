'use strict';
// End-to-end test. Runs against SQLite in a temp dir, or Postgres when DATABASE_URL is set.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
process.env.OWNER_NAME = 'Test Owner'; process.env.OWNER_PHONE = '+201000000001'; process.env.OWNER_PASSWORD = 'OwnerPass123';
const { createApp } = require('../src/server');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masary-'));
  const { server, db } = await createApp({ dataDir: dir });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let passed = 0;
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const ok = (name, cond) => { assert.ok(cond, 'FAIL: ' + name); passed++; console.log('  ok  ' + name); };

  let r = await call('GET', '/api/health'); ok('health ' + r.body.db, r.status === 200 && r.body.status === 'ok');
  r = await call('POST', '/api/admin/login', { identifier: '+201000000001', password: 'bad-password' }); ok('wrong password rejected', r.status === 401);
  r = await call('POST', '/api/admin/login', { identifier: '+201000000001', password: 'OwnerPass123' }); ok('owner login', r.status === 200 && r.body.account.role === 'owner');
  const OT = r.body.token, OID = r.body.account.id;
  r = await call('POST', '/api/v1/auth/login', { identifier: '+201000000001', password: 'OwnerPass123' }); const OAT = r.body.token; ok('owner logs into the app too', r.status === 200);

  r = await call('POST', '/api/v1/auth/register', { name: 'Sara Ali', phone: '01012345678', password: 'short' }); ok('weak password rejected', r.status === 400);
  r = await call('POST', '/api/v1/auth/register', { name: 'Sara Ali', phone: '+201012345678', email: 'sara@example.com', password: 'SaraPass123', device: { appVersion: '2.6.3', versionCode: 18, platform: 'android' } });
  ok('user registers', r.status === 201 && r.body.account.role === 'user' && r.body.account.planId === 'free');
  const UT = r.body.token, UID = r.body.account.id;
  r = await call('POST', '/api/v1/auth/register', { name: 'Dup', phone: '+201012345678', password: 'SaraPass123' }); ok('duplicate phone 409', r.status === 409);

  r = await call('GET', '/api/v1/app/config?versionCode=1&versionName=0.1', null, UT);
  ok('app config has content/plans/theme/update', r.status === 200 && r.body.plans.length >= 3 && r.body.theme.primary === '#0B2D5B' && r.body.update.forceUpdate === false && r.body.update.updateAvailable === true && r.body.adminPanelUrl === null);
  r = await call('GET', '/api/admin/stats', null, UT); ok('user token cannot use admin API', r.status === 401);
  r = await call('GET', '/api/admin/stats', null, OT); ok('stats', r.status === 200 && r.body.total === 2 && r.body.signups.length === 14);
  r = await call('GET', '/api/admin/accounts?q=sara', null, OT); ok('search accounts', r.body.total === 1 && r.body.items[0].id === UID);
  r = await call('GET', '/api/admin/accounts?role=owner', null, OT); ok('filter by role', r.body.total === 1);

  r = await call('PATCH', '/api/admin/accounts/' + UID, { status: 'suspended' }, OT); ok('suspend', r.body.account.status === 'suspended');
  r = await call('GET', '/api/v1/me', null, UT); ok('suspended token rejected with account_suspended', r.status === 403 && r.body.error.code === 'account_suspended');
  r = await call('POST', '/api/v1/auth/login', { identifier: 'sara@example.com', password: 'SaraPass123' }); ok('suspended login blocked', r.status === 403);
  r = await call('GET', '/api/v1/app/config', null, UT); ok('config tells suspended app', r.status === 200 && r.body.suspended && r.body.account === null);
  r = await call('PATCH', '/api/admin/accounts/' + UID, { status: 'active', planId: 'pro_monthly', name: 'Sara A.' }, OT); ok('activate + plan + rename', r.body.account.status === 'active' && r.body.account.planId === 'pro_monthly');
  r = await call('POST', '/api/v1/auth/login', { identifier: 'sara@example.com', password: 'SaraPass123' }); ok('login after activate', r.status === 200);
  const UT2 = r.body.token;

  r = await call('PATCH', '/api/admin/accounts/' + OID, { role: 'user' }, OT); ok('owner cannot be demoted', r.status === 403);
  r = await call('PATCH', '/api/admin/accounts/' + OID, { status: 'suspended' }, OT); ok('owner cannot be suspended', r.status === 403);
  r = await call('DELETE', '/api/admin/accounts/' + OID, { confirmName: 'Test Owner' }, OT); ok('owner cannot be deleted', r.status === 403);
  r = await call('DELETE', '/api/v1/me', { password: 'OwnerPass123' }, OT); ok('owner token not valid for app delete', r.status === 401);

  r = await call('POST', '/api/admin/accounts', { name: 'Helper Admin', email: 'helper@example.com', role: 'admin' }, OT); ok('owner creates admin', r.status === 201 && r.body.temporaryPassword);
  const AID = r.body.account.id, apw = r.body.temporaryPassword;
  r = await call('POST', '/api/admin/login', { identifier: 'helper@example.com', password: apw }); ok('admin login', r.status === 200);
  const AT = r.body.token;
  r = await call('PATCH', '/api/admin/accounts/' + OID, { name: 'Hacked' }, AT); ok('admin cannot touch owner', r.status === 403);
  r = await call('PATCH', '/api/admin/accounts/' + UID, { role: 'admin' }, AT); ok('admin cannot change roles', r.status === 403);
  r = await call('PUT', '/api/admin/settings/flags', { value: { allow_registration: false } }, AT); ok('admin cannot edit settings', r.status === 403);
  r = await call('POST', '/api/admin/accounts', { name: 'Evil', email: 'e@x.com', role: 'admin' }, AT); ok('admin cannot create admin', r.status === 403);
  r = await call('POST', '/api/admin/accounts', { name: 'Walk In', phone: '+201199999999', password: 'WalkIn12345' }, AT); ok('admin creates user', r.status === 201);
  const WID = r.body.account.id;
  r = await call('POST', '/api/admin/accounts/' + UID + '/reset-password', {}, AT); ok('admin resets user password', r.status === 200 && r.body.temporaryPassword);
  r = await call('GET', '/api/v1/me', null, UT2); ok('reset revokes old sessions', r.status === 401);
  r = await call('DELETE', '/api/admin/accounts/' + WID, { confirmName: 'wrong' }, AT); ok('delete requires confirm name', r.status === 400);
  r = await call('DELETE', '/api/admin/accounts/' + WID, { confirmName: 'Walk In' }, AT); ok('delete with confirm name', r.status === 200);
  r = await call('PATCH', '/api/admin/accounts/' + AID, { role: 'user' }, OT); ok('owner demotes admin', r.body.account.role === 'user');
  r = await call('GET', '/api/admin/stats', null, AT); ok('demoted admin token revoked', r.status === 401);

  r = await call('POST', '/api/admin/plans', { id: 'team', name: 'Team', nameAr: 'فريق', price: 99.5, period: 'month', features: ['a', 'b'] }, OT); ok('create plan', r.status === 201 && r.body.plan.price === 99.5);
  r = await call('PATCH', '/api/admin/plans/team', { price: 120 }, OT); ok('update plan price', r.body.plan.price === 120);
  r = await call('GET', '/api/v1/app/config', null, OAT); ok('app sees new price', r.body.plans.find((p) => p.id === 'team').price === 120 && r.body.adminPanelUrl !== null);
  r = await call('DELETE', '/api/admin/plans/free', null, OT); ok('free plan protected', r.status === 403);
  r = await call('DELETE', '/api/admin/plans/pro_monthly', null, OT); ok('plan in use cannot be deleted', r.status === 409);
  r = await call('DELETE', '/api/admin/plans/team', null, OT); ok('delete unused plan', r.status === 200);

  r = await call('PUT', '/api/admin/settings/theme', { value: { accent: '#123456' } }, OT); ok('theme update', r.body.theme.accent === '#123456');
  r = await call('PUT', '/api/admin/settings/theme', { value: { accent: 'red' } }, OT); ok('bad colour rejected', r.status === 400);
  r = await call('PUT', '/api/admin/settings/flags', { value: { enable_budgets: false } }, OT); ok('flag update', r.body.flags.enable_budgets === false);
  r = await call('PUT', '/api/admin/settings/update', { value: { min_version_code: 50, latest_version_code: 20 } }, OT); ok('min>latest rejected', r.status === 400);
  r = await call('PUT', '/api/admin/settings/update', { value: { min_version_code: 19, latest_version_code: 20, update_url: 'https://example.com/masary.apk' } }, OT); ok('update settings', r.status === 200);
  r = await call('GET', '/api/v1/app/config?versionCode=18', null, OAT); ok('force update for old build', r.body.update.forceUpdate === true && r.body.flags.enable_budgets === false && r.body.theme.accent === '#123456');

  r = await call('POST', '/api/admin/notices', { title: 'مرحباً', body: 'رسالة تجريبية للجميع', level: 'info' }, AT); ok('demoted admin cannot broadcast', r.status === 401);
  r = await call('POST', '/api/admin/notices', { title: 'مرحباً', body: 'رسالة تجريبية للجميع', level: 'info' }, OT); ok('broadcast', r.status === 201);
  const NID = r.body.id;
  r = await call('GET', '/api/v1/app/config', null, OAT); ok('notice reaches app', r.body.notices.length === 1);
  r = await call('PATCH', '/api/admin/notices/' + NID, { active: false }, OT); r = await call('GET', '/api/v1/app/config'); ok('deactivated notice hidden (anonymous config works)', r.status === 200 && r.body.notices.length === 0);

  r = await call('GET', '/api/admin/audit', null, OT); ok('audit log records actions', r.body.total >= 15 && r.body.items.some((i) => i.action === 'account.suspended'));
  r = await call('GET', '/api/admin/accounts', null, 'garbage.token.here'); ok('garbage token rejected', r.status === 401);
  r = await call('POST', '/api/v1/auth/login', '{bad'); ok('bad json handled', r.status === 400 || r.status === 401);

  let limited = false; for (let i = 0; i < 8; i++) { r = await call('POST', '/api/admin/login', { identifier: 'nobody@example.com', password: 'whatever123' }); if (r.status === 429) limited = true; }
  ok('auth rate limiting kicks in', limited);

  const res = await fetch(base + '/'); ok('panel served', res.status === 200 && (await res.text()).includes('<html'));
  const tr = await fetch(base + '/..%2f..%2fetc/passwd'); ok('path traversal blocked', tr.status === 404);

  console.log(`\n${passed} checks passed (${db.dialect})`);
  server.close(); await db.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
