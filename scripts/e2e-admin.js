'use strict';
// Tests for the admin additions: payments ledger, bulk actions, audit filters + before/after, stats, backup, roles.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
process.env.REGISTER_LIMIT = '1000'; process.env.OWNER_NAME = 'Test Owner'; process.env.OWNER_PHONE = '+201000000001'; process.env.OWNER_PASSWORD = 'OwnerPass123';
const { createApp } = require('../src/server');
(async () => {
  const { server } = await createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'masary-adm-')) });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let passed = 0;
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => null) : await r.text(), headers: r.headers };
  };
  const ok = (name, cond) => { assert.ok(cond, 'FAIL: ' + name); passed++; console.log('  ok  ' + name); };
  const login = async (id, pw) => (await call('POST', '/api/admin/login', { identifier: id, password: pw })).body.token;
  const OT = await login('+201000000001', 'OwnerPass123');
  const O = (m, p, b) => call(m, '/api/admin' + p, b, OT);
  const users = [];
  for (let i = 0; i < 3; i++) users.push((await O('POST', '/accounts', { name: 'User ' + i, phone: '+201100000' + (100 + i), password: 'UserPass123' })).body.account);
  let r = await O('POST', '/accounts', { name: 'Helper Admin', phone: '+201100000900', password: 'AdminPass123', role: 'admin' }); ok('owner creates an admin', r.status === 201 && r.body.account.role === 'admin');
  const AT = await login('+201100000900', 'AdminPass123'); const AD = (m, p, b) => call(m, '/api/admin' + p, b, AT);

  // payments
  r = await AD('POST', '/payments', { accountId: users[0].id, amount: 100, method: 'cash', note: 'receipt 7' }); ok('admin records a payment', r.status === 201 && r.body.payment.amount === 100 && r.body.payment.createdBy === 'Helper Admin');
  const pid = r.body.payment.id;
  r = await O('GET', '/accounts/' + users[0].id); ok('recording a payment does not change plan or expiry', r.body.account.planId === 'free' && !r.body.account.expiresAt);
  await O('POST', '/payments', { accountId: users[1].id, amount: 250, method: 'transfer', date: '2026-01-15T10:00:00Z' });
  await O('POST', '/payments', { accountId: users[1].id, amount: -50, method: 'cash', note: 'refund' });
  ok('zero amount rejected', (await O('POST', '/payments', { accountId: users[1].id, amount: 0, method: 'cash' })).status === 400);
  ok('bad method rejected', (await O('POST', '/payments', { accountId: users[1].id, amount: 5, method: 'bitcoin' })).status === 400);
  ok('future date rejected', (await O('POST', '/payments', { accountId: users[1].id, amount: 5, method: 'cash', date: '2099-01-01' })).status === 400);
  ok('unknown account rejected', (await O('POST', '/payments', { accountId: 'acc_nope', amount: 5, method: 'cash' })).status === 404);
  r = await O('GET', '/payments'); ok('ledger totals add up (100+250-50)', r.body.count === 3 && r.body.totals.total === 300 && r.body.totals.byMethod.transfer === 250 && r.body.totals.months.length >= 1);
  r = await O('GET', '/payments?method=cash'); ok('filter by method', r.body.count === 2 && r.body.totals.total === 50);
  r = await O('GET', '/payments?from=2026-01-01&to=2026-01-31'); ok('filter by date range', r.body.count === 1 && r.body.items[0].amount === 250);
  r = await O('GET', '/payments?account=' + users[0].id); ok('filter by account', r.body.count === 1);
  r = await O('GET', '/payments/export.csv'); ok('payments csv', r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && r.body.includes('receipt 7'));
  ok('admin cannot delete a payment', (await AD('DELETE', '/payments/' + pid)).status === 403);
  ok('owner deletes a payment', (await O('DELETE', '/payments/' + pid)).status === 200 && (await O('GET', '/payments')).body.count === 2);

  // bulk
  const ids = users.map((u) => u.id).concat([(await O('GET', '/accounts?role=owner')).body.items[0].id]);
  r = await AD('POST', '/accounts/bulk', { ids, action: 'suspend' }); ok('bulk suspend skips the owner', r.status === 200 && r.body.done === 3 && r.body.skipped === 1);
  r = await O('GET', '/accounts?status=suspended'); ok('suspended accounts show up', r.body.total === 3);
  await AD('POST', '/accounts/bulk', { ids, action: 'unsuspend' });
  r = await AD('POST', '/accounts/bulk', { ids, action: 'extend', days: 10 }); ok('bulk extend', r.body.done === 3 && !!(await O('GET', '/accounts/' + users[0].id)).body.account.expiresAt);
  r = await AD('POST', '/accounts/bulk', { ids, action: 'tag', tag: 'vip' }); ok('bulk tag', (await O('GET', '/accounts/' + users[2].id)).body.account.tags.includes('vip'));
  r = await AD('POST', '/accounts/bulk', { ids, action: 'plan', planId: 'pro_monthly' }); ok('bulk plan', (await O('GET', '/accounts/' + users[2].id)).body.account.planId === 'pro_monthly');
  ok('bulk bad action rejected', (await AD('POST', '/accounts/bulk', { ids, action: 'delete' })).status === 400);
  ok('bulk with no ids rejected', (await AD('POST', '/accounts/bulk', { ids: [], action: 'suspend' })).status === 400);
  ok('bulk requires auth', (await call('POST', '/api/admin/accounts/bulk', { ids, action: 'suspend' })).status === 401);

  // audit before/after + filters
  await O('PATCH', '/plans/pro_monthly', { price: 79 });
  r = await O('GET', '/audit?action=plan.update&limit=5'); const e = r.body.items[0];
  ok('plan audit has before/after', e && e.detail.before.price === 49 && e.detail.after.price === 79);
  await O('PUT', '/settings/flags', { value: { enable_budgets: false } });
  r = await O('GET', '/audit?action=settings.flags'); ok('settings audit has before', r.body.items[0].detail.before.enable_budgets === true);
  await O('PATCH', '/accounts/' + users[0].id, { notes: 'hello' });
  r = await O('GET', '/audit?action=account.update'); ok('account audit has before', r.body.items[0].detail.before.notes === '');
  r = await O('GET', '/audit?action=payment'); ok('filter by action group', r.body.total >= 4 && r.body.items.every((x) => x.action.startsWith('payment')));
  r = await O('GET', '/audit?q=refund'); ok('free-text filter', r.body.total >= 1);
  r = await O('GET', '/audit'); const adminId = r.body.actors.find((a) => a.name === 'Helper Admin').id; ok('actors list', !!adminId);
  r = await O('GET', '/audit?actor=' + adminId); ok('filter by actor', r.body.total >= 1 && r.body.items.every((x) => x.actorId === adminId));
  ok('audit csv is owner-only', (await AD('GET', '/audit/export.csv')).status === 403 && (await O('GET', '/audit/export.csv')).status === 200);
  ok('bad audit date rejected', (await O('GET', '/audit?from=notadate')).status === 400);

  // stats, backup, roles
  r = await O('GET', '/stats'); const st = r.body;
  ok('stats carry revenue, mrr and activity series', st.revenueDaily.length === 30 && st.revenueMonthly.length === 6 && st.activeDaily.length === 14 && typeof st.mrr === 'number' && typeof st.conversionPct === 'number' && st.paidActive >= 1);
  ok('revenue series sums the ledger', st.revenueMonthly.reduce((x, m) => x + m.total, 0) === -50 && st.revenueDaily.reduce((x, d) => x + d.total, 0) === -50);
  ok('admin cannot change plans', (await AD('PATCH', '/plans/free', { price: 1 })).status === 403);
  ok('admin cannot create admins', (await AD('POST', '/accounts', { name: 'X Admin', phone: '+201100000901', password: 'AdminPass123', role: 'admin' })).status === 403);
  r = await AD('GET', '/backup.json'); ok('backup is owner-only', r.status === 403);
  r = await O('GET', '/backup.json'); const bk = r.body, raw = JSON.stringify(r.body);
  ok('backup has data and no password hashes', bk.accounts.length >= 5 && bk.plans.length >= 3 && bk.payments.length === 2 && !raw.includes('password_hash') && !raw.includes('passwordHash') && !raw.includes('$'));
  ok('owner demotes an admin', (await O('PATCH', '/accounts/' + (await O('GET', '/accounts?role=admin')).body.items[0].id, { role: 'user' })).status === 200 && (await call('GET', '/api/admin/me', null, AT)).status === 401);
  for (const pth of ['/terms', '/terms/', '/privacy', '/privacy/']) { r = await call('GET', pth); ok('public page ' + pth, r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && r.body.includes('dir="rtl"')); }
  ok('terms and privacy link to each other and name the operator', (await call('GET', '/terms')).body.includes('/privacy/') && (await call('GET', '/privacy')).body.includes('MAHMOUD ESMAIL') && !(await call('GET', '/terms')).body.includes('class="ph"'));
  ok('legal assets served', (await call('GET', '/legal.css')).status === 200 && (await call('GET', '/legal.js')).status === 200);
  // support contacts
  let cc = (await call('GET', '/api/v1/app/config')).body.content;
  ok('support_whatsapp/telegram default to empty strings', cc.support_whatsapp === '' && cc.support_telegram === '');
  const sc = (v) => O('PUT', '/settings/content', { value: v });
  r = await sc({ support_whatsapp: '01007114599', support_telegram: '@Masary_Support' }); cc = (await call('GET', '/api/v1/app/config')).body.content;
  ok('local Egyptian number normalised to wa.me', cc.support_whatsapp === 'https://wa.me/201007114599' && cc.support_telegram === 'https://t.me/Masary_Support');
  await sc({ support_whatsapp: '+20 100 711 4599', support_telegram: 'https://t.me/Masary_Support?start=1' }); cc = (await call('GET', '/api/v1/app/config')).body.content;
  ok('international format and t.me link normalised', cc.support_whatsapp === 'https://wa.me/201007114599' && cc.support_telegram === 'https://t.me/Masary_Support');
  await sc({ support_whatsapp: 'https://wa.me/201007114599?text=hi' }); cc = (await call('GET', '/api/v1/app/config')).body.content;
  ok('wa.me link keeps digits only', cc.support_whatsapp === 'https://wa.me/201007114599');
  ok('bad whatsapp rejected', (await sc({ support_whatsapp: 'call me' })).status === 400);
  ok('bad telegram rejected', (await sc({ support_telegram: 'a b' })).status === 400);
  ok('invalid values were not saved', (await call('GET', '/api/v1/app/config')).body.content.support_whatsapp === 'https://wa.me/201007114599');
  await sc({ support_whatsapp: '', support_telegram: '' }); cc = (await call('GET', '/api/v1/app/config')).body.content;
  ok('empty values mean no button', cc.support_whatsapp === '' && cc.support_telegram === '');
  console.log(passed + ' admin checks passed');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
