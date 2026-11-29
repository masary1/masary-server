'use strict';
// Tests for plan limits, expiry/grace, trials, discount codes, targeted notices, announcement bar, tags, payments, soft delete, CSV.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
process.env.REGISTER_LIMIT = '1000'; process.env.OWNER_NAME = 'Test Owner'; process.env.OWNER_PHONE = '+201000000001'; process.env.OWNER_PASSWORD = 'OwnerPass123';
const { createApp } = require('../src/server');
const DAY = 86400e3;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masary-f-'));
  const { server, db, sweep } = await createApp({ dataDir: dir });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let passed = 0;
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => null) : await r.text(), headers: r.headers };
  };
  const ok = (name, cond) => { assert.ok(cond, 'FAIL: ' + name); passed++; console.log('  ok  ' + name); };
  let n = 0;
  const mkUser = async (name) => { n++; const phone = '+2011000000' + String(10 + n); const r = await call('POST', '/api/v1/auth/register', { name, phone, password: 'UserPass123' }); return { id: r.body.account.id, token: r.body.token, phone, name }; };
  const cfg = async (t, qs = '') => (await call('GET', '/api/v1/app/config' + qs, null, t)).body;

  let r = await call('POST', '/api/admin/login', { identifier: '+201000000001', password: 'OwnerPass123' }); const OT = r.body.token;
  r = await call('POST', '/api/v1/auth/login', { identifier: '+201000000001', password: 'OwnerPass123' }); const OAT = r.body.token;
  const O = (m, p, b) => call(m, '/api/admin' + p, b, OT);

  // ---- plan limits
  r = await call('GET', '/api/v1/app/config'); const free = r.body.plans.find((p) => p.id === 'free'), pro = r.body.plans.find((p) => p.id === 'pro_monthly');
  ok('plans carry limits (free capped, pro unlimited)', free.limits.maxWallets === 2 && free.limits.maxTxPerMonth === 100 && free.limits.maxMembers === 1 && pro.limits.maxWallets === null && pro.durationDays === 30);
  r = await O('PATCH', '/plans/free', { limits: { maxWallets: 3, maxTxPerMonth: null }, durationDays: 30 }); ok('owner edits limits', r.body.plan.limits.maxWallets === 3 && r.body.plan.limits.maxTxPerMonth === null);
  r = await O('POST', '/plans', { id: 'lite', name: 'Lite', nameAr: 'لايت', price: 20, limits: { maxWallets: 5, maxTxPerMonth: 500, maxMembers: 2 }, durationDays: 30 }); ok('new plan with limits', r.status === 201 && r.body.plan.limits.maxTxPerMonth === 500);
  r = await O('PATCH', '/plans/lite', { limits: { maxWallets: -1 } }); ok('negative limit rejected', r.status === 400);

  // ---- announcement bar
  r = await cfg(); ok('announcement off by default', r.announcement === null);
  r = await O('PUT', '/settings/announcement', { value: { enabled: true, text: 'خصم ٢٠٪ على الباقة السنوية', link: 'https://example.com/offer', style: 'success' } }); ok('set announcement', r.status === 200);
  r = await cfg(); ok('announcement served in config', r.announcement.text.includes('خصم') && r.announcement.style === 'success' && r.announcement.link === 'https://example.com/offer');
  r = await O('PUT', '/settings/announcement', { value: { link: 'javascript:alert(1)' } }); ok('unsafe announcement link rejected', r.status === 400);
  r = await O('PUT', '/settings/announcement', { value: { enabled: false } }); r = await cfg(); ok('announcement switch off', r.announcement === null);

  // ---- trial
  r = await O('PUT', '/settings/billing', { value: { trial_enabled: true, trial_days: 14, trial_plan_id: 'nope' } }); ok('trial plan must exist', r.status === 400);
  r = await O('PUT', '/settings/billing', { value: { trial_enabled: true, trial_days: 14, trial_plan_id: 'pro_monthly', grace_days: 3 } }); ok('trial configured', r.status === 200);
  r = await cfg(); ok('trial in app config', r.trial.enabled && r.trial.days === 14 && r.trial.planId === 'pro_monthly');
  const t1 = await mkUser('Trial User');
  r = await cfg(t1.token); ok('new account gets trial', r.account.isTrial && r.account.planId === 'pro_monthly' && r.account.trialEndsAt && r.account.planExpiresAt === null && r.subscription.daysLeft >= 13 && r.subscription.limits.maxWallets === null);
  await db.q.run('UPDATE accounts SET expires_at=? WHERE id=?', new Date(Date.now() - 1000).toISOString(), t1.id);
  let sw = await sweep(); r = await cfg(t1.token);
  ok('ended trial drops to free without suspending', sw.trialsEnded === 1 && r.account.planId === 'free' && r.account.isTrial === false && r.account.status === 'active');
  await O('PUT', '/settings/billing', { value: { trial_enabled: false } });

  // ---- expiry, grace, manual activation with payment, extend
  const u = await mkUser('Paying User');
  r = await O('POST', `/accounts/${u.id}/activate`, { planId: 'pro_monthly', amount: 49, method: 'cash', note: 'receipt #12' });
  ok('manual activation', r.status === 200 && r.body.account.planId === 'pro_monthly' && r.body.account.planExpiresAt && !r.body.account.isTrial);
  const days = Math.round((new Date(r.body.account.expiresAt) - Date.now()) / DAY); ok('expiry = plan duration (30d)', days === 30);
  r = await O('GET', `/accounts/${u.id}/history`); ok('payment logged with method and note', r.body.payments.length === 1 && r.body.payments[0].method === 'cash' && r.body.payments[0].amount === 49 && r.body.payments[0].note === 'receipt #12');
  r = await O('POST', `/accounts/${u.id}/activate`, { planId: 'pro_monthly', amount: 49, method: 'barter' }); ok('bad payment method rejected', r.status === 400);
  r = await O('GET', '/payments'); ok('global payments log', r.body.items.length === 1);
  await db.q.run('UPDATE accounts SET expires_at=? WHERE id=?', new Date(Date.now() - 1 * DAY).toISOString(), u.id);
  sw = await sweep(); r = await cfg(u.token); ok('inside grace period: still active and flagged inGrace', sw.expired === 0 && r.account.status === 'active' && r.subscription.inGrace === true);
  await db.q.run('UPDATE accounts SET expires_at=? WHERE id=?', new Date(Date.now() - 5 * DAY).toISOString(), u.id);
  sw = await sweep(); r = await cfg(u.token);
  ok('past grace: suspended as expired', sw.expired === 1 && r.account === null && r.suspended.reason === 'expired' && r.suspended.message.includes('انتهى'));
  r = await call('POST', '/api/v1/auth/login', { identifier: u.phone, password: 'UserPass123' }); ok('expired login blocked with reason', r.status === 403 && r.body.error.reason === 'expired');
  r = await O('POST', `/accounts/${u.id}/extend`, {}); ok('one-click extend reactivates', r.status === 200 && r.body.account.status === 'active' && new Date(r.body.account.expiresAt) > Date.now() + 29 * DAY);
  r = await cfg(u.token); ok('app sees account again after renew', r.account && r.suspended === null);
  r = await O('POST', `/accounts/${u.id}/extend`, { days: 10 }); ok('extend adds to remaining time', Math.round((new Date(r.body.account.expiresAt) - Date.now()) / DAY) === 40);
  r = await O('PATCH', `/accounts/${u.id}`, { expiresAt: new Date(Date.now() + 5 * DAY).toISOString() }); ok('set expiry date manually', Math.round((new Date(r.body.account.expiresAt) - Date.now()) / DAY) === 5);
  r = await O('PATCH', `/accounts/${u.id}`, { status: 'suspended' }); r = await cfg(u.token); ok('admin suspension reason is admin', r.suspended.reason === 'admin' && r.suspended.message.includes('إيقاف'));
  await O('PATCH', `/accounts/${u.id}`, { status: 'active' });

  // ---- discount codes
  const du = await mkUser('Discount User'), du2 = await mkUser('Discount User 2');
  r = await O('POST', '/codes', { code: 'half50', type: 'percent', value: 50, maxUses: 1, note: 'launch' }); ok('create percent code (uppercased)', r.status === 201 && r.body.code.code === 'HALF50');
  const HALF = r.body.code.id;
  r = await O('POST', '/codes', { code: 'HALF50', type: 'percent', value: 10 }); ok('duplicate code 409', r.status === 409);
  r = await O('POST', '/codes', { code: 'BIG', type: 'percent', value: 150 }); ok('percent over 100 rejected', r.status === 400);
  r = await O('POST', '/codes', { code: 'FREEPRO', type: 'fixed', value: 49 }); const FREEPRO = r.body.code.id;
  r = await O('POST', '/codes', { code: 'OLD', type: 'fixed', value: 5, expiresAt: new Date(Date.now() - DAY).toISOString() });
  r = await call('POST', '/api/v1/codes/validate', { code: 'half50', planId: 'pro_monthly' }, du.token); ok('validate quote', r.status === 200 && r.body.finalPrice === 24.5 && r.body.discount === 24.5 && r.body.originalPrice === 49);
  r = await call('POST', '/api/v1/codes/validate', { code: 'OLD', planId: 'pro_monthly' }, du.token); ok('expired code rejected', r.status === 400 && r.body.error.code === 'invalid_code');
  r = await call('POST', '/api/v1/codes/validate', { code: 'NOPE', planId: 'pro_monthly' }, du.token); ok('unknown code rejected', r.status === 400);
  r = await call('POST', '/api/v1/me/plan', { planId: 'pro_monthly' }, du.token); ok('paid plan needs the owner (402)', r.status === 402 && r.body.error.code === 'payment_required' && r.body.error.price === 49);
  r = await call('POST', '/api/v1/me/plan', { planId: 'pro_monthly', discountCode: 'half50' }, du.token); ok('discounted but still paid -> 402 with discounted price', r.status === 402 && r.body.error.price === 24.5);
  r = await call('POST', '/api/v1/me/plan', { planId: 'pro_monthly', discountCode: 'freepro' }, du.token); ok('100% code switches plan', r.status === 200 && r.body.account.planId === 'pro_monthly' && r.body.account.planExpiresAt);
  r = await call('POST', '/api/v1/codes/validate', { code: 'FREEPRO', planId: 'pro_monthly' }, du.token); ok('same account cannot reuse a code', r.status === 400);
  r = await O('GET', `/accounts/${du.id}/history`); ok('redemption recorded on account', r.body.redemptions.length === 1 && r.body.redemptions[0].code === 'FREEPRO' && r.body.redemptions[0].finalPrice === 0);
  r = await O('GET', '/codes'); ok('used_count incremented', r.body.items.find((c) => c.code === 'FREEPRO').usedCount === 1);
  r = await O('GET', `/codes/${FREEPRO}/redemptions`); ok('code redemption list', r.body.items.length === 1 && r.body.items[0].accountName === 'Discount User');
  await db.q.run('UPDATE discount_codes SET used_count=1 WHERE id=?', HALF);
  r = await call('POST', '/api/v1/codes/validate', { code: 'HALF50', planId: 'pro_monthly' }, du2.token); ok('usage cap enforced', r.status === 400);
  r = await O('PATCH', `/codes/${HALF}`, { maxUses: 5 }); r = await call('POST', '/api/v1/codes/validate', { code: 'HALF50', planId: 'pro_monthly' }, du2.token); ok('raising the cap re-enables the code', r.status === 200);
  r = await O('PATCH', `/codes/${HALF}`, { active: false }); r = await call('POST', '/api/v1/codes/validate', { code: 'HALF50', planId: 'pro_monthly' }, du2.token); ok('disabled code rejected', r.status === 400);
  await O('PUT', '/settings/flags', { value: { allow_self_upgrade: true } });
  r = await call('POST', '/api/v1/me/plan', { planId: 'pro_yearly' }, du2.token); ok('owner can enable self-upgrade (365d expiry)', r.status === 200 && Math.round((new Date(r.body.account.expiresAt) - Date.now()) / DAY) === 365);
  await O('PUT', '/settings/flags', { value: { allow_self_upgrade: false } });
  // admin permissions
  r = await O('POST', '/accounts', { name: 'Support Admin', email: 'sup@example.com', role: 'admin' }); const sup = r.body; 
  r = await call('POST', '/api/admin/login', { identifier: 'sup@example.com', password: sup.temporaryPassword }); const ST = r.body.token;
  r = await call('POST', '/api/admin/codes', { code: 'EVIL', type: 'fixed', value: 1 }, ST); ok('admin cannot create codes', r.status === 403);
  r = await call('GET', '/api/admin/codes', null, ST); ok('admin can read codes', r.status === 200);

  // ---- targeted + scheduled notices with read state
  const na = await mkUser('Notice A'), nb = await mkUser('Notice B');
  await O('PATCH', `/accounts/${nb.id}`, { planId: 'pro_yearly' });
  const mk = async (b) => (await O('POST', '/notices', { title: 'T', body: 'B', ...b })).body.id;
  const nAll = await mk({ title: 'all' }), nOne = await mk({ title: 'one', targetType: 'account', targetValue: na.id }), nPlan = await mk({ title: 'plan', targetType: 'plan', targetValue: 'pro_yearly' });
  const nSusp = await mk({ title: 'susp', targetType: 'suspended' }), nSoon = await mk({ title: 'later', sendAt: new Date(Date.now() + DAY).toISOString() });
  const nPast = await mk({ title: 'sched-past', sendAt: new Date(Date.now() - 1000).toISOString(), targetType: 'plan', targetValue: 'free' });
  const titles = (c) => c.notices.map((x) => x.title).sort().join(',');
  r = await cfg(na.token); ok('account A sees all + own + scheduled-past(free plan)', titles(r) === 'all,one,sched-past');
  r = await cfg(nb.token); ok('account B (pro_yearly) sees all + plan', titles(r) === 'all,plan');
  r = await cfg(); ok('anonymous only sees notices for everyone', titles(r) === 'all');
  ok('future-scheduled notice hidden', !titles(await cfg(na.token)).includes('later'));
  r = await O('POST', '/notices', { title: 'x', body: 'y', targetType: 'account', targetValue: 'acc_missing' }); ok('unknown target account rejected', r.status === 400);
  r = await O('POST', '/notices', { title: 'x', body: 'y', targetType: 'plan', targetValue: 'ghost' }); ok('unknown target plan rejected', r.status === 400);
  await O('PATCH', `/accounts/${nb.id}`, { status: 'suspended' });
  r = await cfg(nb.token); ok('suspended account gets suspended-only notices', r.suspended && r.notices.some((x) => x.title === 'susp') && r.notices.some((x) => x.title === 'all'));
  await O('PATCH', `/accounts/${nb.id}`, { status: 'active' });
  r = await call('POST', `/api/v1/notices/${nAll}/read`, null, na.token); ok('mark read', r.status === 200);
  await call('POST', `/api/v1/notices/${nAll}/read`, null, na.token);
  r = await cfg(na.token); ok('read flag per account', r.notices.find((x) => x.id === nAll).read === true && r.notices.find((x) => x.id === nOne).read === false);
  r = await cfg(nb.token); ok('read state not shared between accounts', r.notices.find((x) => x.id === nAll).read === false);
  r = await O('GET', '/notices'); const hist = r.body.items.find((x) => x.id === nAll);
  ok('history shows read count and recipients', hist.readCount === 1 && hist.recipients >= 6 && r.body.items.find((x) => x.id === nSoon).scheduled === true && r.body.items.find((x) => x.id === nPlan).targetLabel === 'برو سنوي');
  r = await O('GET', `/notices/${nAll}/reads`); ok('who read it', r.body.items.length === 1 && r.body.items[0].name === 'Notice A');

  // ---- tags, notes, filter
  const tg = await mkUser('Tagged User');
  r = await O('PATCH', `/accounts/${tg.id}`, { tags: ['vip', 'cairo', 'vip'], notes: 'يدفع كاش' }); ok('tags deduped and saved', r.body.account.tags.join() === 'vip,cairo' && r.body.account.notes === 'يدفع كاش');
  r = await O('PATCH', `/accounts/${tg.id}`, { tags: new Array(11).fill('a').map((x, i) => x + i) }); ok('more than 10 tags rejected', r.status === 400);
  r = await O('GET', '/accounts?tag=vip'); ok('filter by tag', r.body.total === 1 && r.body.items[0].id === tg.id);
  r = await O('GET', '/accounts?expiring=1'); ok('filter expiring soon', r.body.items.every((a) => a.expiresAt));

  // ---- soft delete / restore / purge
  const sd = await mkUser('Soft Delete');
  r = await O('DELETE', `/accounts/${sd.id}`, { confirmName: 'Soft Delete' }); ok('delete moves to trash', r.status === 200 && r.body.restorableUntil);
  r = await O('GET', '/accounts?q=soft'); ok('deleted hidden from normal list', r.body.total === 0);
  r = await O('GET', '/accounts?deleted=1'); ok('trash list shows it', r.body.total === 1 && r.body.items[0].deletedAt);
  r = await call('POST', '/api/v1/auth/login', { identifier: sd.phone, password: 'UserPass123' }); ok('deleted account cannot sign in', r.status === 401);
  r = await call('GET', '/api/v1/me', null, sd.token); ok('deleted account token dead', r.status === 401);
  r = await call('POST', '/api/v1/auth/register', { name: 'Again', phone: sd.phone, password: 'UserPass123' }); ok('phone stays reserved while in trash', r.status === 409);
  r = await O('PATCH', `/accounts/${sd.id}`, { name: 'Edited' }); ok('cannot edit while in trash', r.status === 409);
  r = await O('DELETE', `/accounts/${sd.id}?permanent=1`, { confirmName: 'Soft Delete' }); ok('permanent delete from trash (owner)', r.status === 200 && r.body.permanent);
  const sd2 = await mkUser('Restore Me');
  await O('DELETE', `/accounts/${sd2.id}`, { confirmName: 'Restore Me' });
  r = await O('POST', `/accounts/${sd2.id}/restore`); ok('restore', r.status === 200 && r.body.account.deletedAt === null);
  r = await call('POST', '/api/v1/auth/login', { identifier: sd2.phone, password: 'UserPass123' }); ok('restored account signs in', r.status === 200);
  r = await O('POST', `/accounts/${sd2.id}/restore`); ok('restore non-deleted rejected', r.status === 409);
  const sd3 = await mkUser('Old Trash');
  await O('DELETE', `/accounts/${sd3.id}`, { confirmName: 'Old Trash' });
  await db.q.run('UPDATE accounts SET deleted_at=? WHERE id=?', new Date(Date.now() - 31 * DAY).toISOString(), sd3.id);
  r = await O('POST', `/accounts/${sd3.id}/restore`); ok('restore after 30 days refused', r.status === 410);
  sw = await sweep(); ok('purge after 30 days', sw.purged === 1 && !(await db.q.one('SELECT id FROM accounts WHERE id=?', sd3.id)));
  r = await O('GET', '/stats'); ok('stats: trials/expiring/deleted/revenue present, deleted excluded', typeof r.body.revenue30 === 'number' && r.body.revenue30 === 49 && typeof r.body.deleted === 'number' && typeof r.body.expiringSoon === 'number');

  // ---- CSV export
  r = await O('PATCH', `/accounts/${tg.id}`, { name: '=HYPERLINK("http://x")' });
  r = await fetch(base + '/api/admin/accounts/export.csv?q=hyperlink', { headers: { Authorization: 'Bearer ' + OT } }); const csv = await r.text();
  ok('csv export with filter', r.status === 200 && r.headers.get('content-type').includes('text/csv') && csv.includes('id,name,phone') && csv.split('\r\n').length === 2);
  ok('csv neutralises formula injection', csv.includes('"\'=HYPERLINK'));
  r = await fetch(base + '/api/admin/accounts/export.csv', { headers: { Authorization: 'Bearer ' + OT } }); const buf = Buffer.from(await r.arrayBuffer()); ok('csv full export has UTF-8 BOM + rows', buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf && buf.toString().split('\r\n').length > 8);
  r = await fetch(base + '/api/admin/accounts/export.csv'); ok('csv needs auth', r.status === 401);
  r = await O('GET', '/audit?limit=200'); const acts = new Set(r.body.items.map((i) => i.action));
  ok('audit covers new actions', ['account.activate', 'account.extend', 'code.create', 'account.delete', 'account.restore', 'accounts.export', 'trial.ended', 'account.expired_suspend', 'account.purged', 'notice.create', 'settings.billing'].every((a) => acts.has(a)));

  console.log(`\n${passed} feature checks passed (${db.dialect})`);
  server.close(); await db.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
