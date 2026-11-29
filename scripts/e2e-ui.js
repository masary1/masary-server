'use strict';
// Tests for the `ui` customization group, assets, and config.ui.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
process.env.REGISTER_LIMIT = '1000'; process.env.OWNER_NAME = 'Test Owner'; process.env.OWNER_PHONE = '+201000000001'; process.env.OWNER_PASSWORD = 'OwnerPass123';
const { createApp } = require('../src/server');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masary-ui-'));
  const { server } = await createApp({ dataDir: dir });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let passed = 0;
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => null) : Buffer.from(await r.arrayBuffer()), headers: r.headers };
  };
  const ok = (name, cond) => { assert.ok(cond, 'FAIL: ' + name); passed++; console.log('  ok  ' + name); };
  const cfg = async () => (await call('GET', '/api/v1/app/config')).body;
  const r0 = await call('POST', '/api/admin/login', { identifier: '+201000000001', password: 'OwnerPass123' }); const OT = r0.body.token;
  const O = (m, p, b) => call(m, '/api/admin' + p, b, OT);
  const put = (value) => O('PUT', '/settings/ui', { value });

  let c = await cfg();
  ok('config.ui defaults are empty with version 0', c.ui && c.ui.version === 0 && Object.keys(c.ui.colors).length === 0 && Object.keys(c.ui.strings).length === 0 && Object.keys(c.ui.icons).length === 0 && Object.keys(c.ui.nav).length === 0 && Object.keys(c.ui.assets).length === 0);
  let r = await put({ colors: { '--g': '#FF7A00' }, strings: { 'الرئيسية': 'البيت' }, nav: { home: { label: 'البيت', icon: 'nhome' }, wallets: { visible: false } }, icons: { tup: { use: 'plus' }, tdn: { d: 'M12 5v14M5 12h14' } } });
  ok('valid ui saved', r.status === 200);
  c = await cfg();
  ok('config.ui carries values and bumped version', c.ui.version === 1 && c.ui.colors['--g'] === '#FF7A00' && c.ui.strings['الرئيسية'] === 'البيت' && c.ui.nav.wallets.visible === false && c.ui.icons.tup.use === 'plus');
  r = await put({ colors: { '--g': '#FF7A00' }, strings: { a: 'b' } }); c = await cfg();
  ok('version increments on each save', c.ui.version === 2 && c.ui.strings.a === 'b');
  ok('other settings groups untouched by ui save', Array.isArray(c.plans) && c.plans.length > 0);
  ok('bad colour rejected', (await put({ colors: { '--g': 'red' } })).status === 400);
  ok('colour injection rejected', (await put({ colors: { '--g': '#fff;}body{display:none' } })).status === 400);
  ok('bad colour var name rejected', (await put({ colors: { 'color:red;--x': '#ffffff' } })).status === 400);
  ok('svg with script rejected', (await put({ icons: { x: { svg: '<script>alert(1)</script>' } } })).status === 400);
  ok('svg with onload rejected', (await put({ icons: { x: { svg: '<path onload="a()" d="M0 0"/>' } } })).status === 400);
  ok('bad path d rejected', (await put({ icons: { x: { d: '<b>' } } })).status === 400);
  ok('bad nav key rejected', (await put({ nav: { nope: { label: 'x' } } })).status === 400);
  ok('javascript asset url rejected', (await put({ assets: { lockup_h: 'javascript:alert(1)' } })).status === 400);
  ok('failed saves did not change config', (await cfg()).ui.version === 2);

  // assets
  ok('icon size 25 saved', (await put({ icons: { whatsapp: { size: 25 } } })).status === 200 && (await cfg()).ui.icons.whatsapp.size === 25);
  ok('icon size with use saved', (await put({ icons: { whatsapp: { use: 'plus', size: 30.4 } } })).status === 200 && (await cfg()).ui.icons.whatsapp.size === 30);
  ok('icon size 4 rejected', (await put({ icons: { whatsapp: { size: 4 } } })).status === 400);
  ok('icon size 200 rejected', (await put({ icons: { whatsapp: { size: 200 } } })).status === 400);
  ok('icon size non-number rejected', (await put({ icons: { whatsapp: { size: 'big' } } })).status === 400);
  ok('styles saved and served', (await put({ styles: { btnRadius: 8, space: 1.25, cardShadow: 'soft', btnWeight: 700, fontFamily: 'cairo', btnPrimaryBg: '#112233' } })).status === 200 && (c = await cfg()).ui.styles.btnRadius === 8 && c.ui.styles.space === 1.25 && c.ui.styles.btnWeight === 700 && c.ui.styles.cardShadow === 'soft');
  ok('styles default is empty', Object.keys((await put({ styles: {} }) && (await cfg()).ui.styles)).length === 0);
  ok('style out of range rejected', (await put({ styles: { btnRadius: 99 } })).status === 400 && (await put({ styles: { space: 3 } })).status === 400);
  ok('style bad enum/colour/unknown rejected', (await put({ styles: { cardShadow: 'huge' } })).status === 400 && (await put({ styles: { btnPrimaryBg: 'red' } })).status === 400 && (await put({ styles: { nope: 1 } })).status === 400);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  r = await O('POST', '/assets', { name: 'logo.png', mime: 'image/png', data: png.toString('base64') });
  ok('owner uploads asset', r.status === 200 || r.status === 201);
  const id = (r.body.asset || r.body).id; ok('asset has id', !!id);
  const f = await call('GET', '/api/v1/assets/' + id);
  ok('asset public fetch returns bytes with mime and cache', f.status === 200 && f.headers.get('content-type').startsWith('image/png') && /immutable/.test(f.headers.get('cache-control') || '') && Buffer.compare(f.body, png) === 0);
  ok('asset url accepted in ui.assets', (await put({ assets: { lockup_h: '/api/v1/assets/' + id } })).status === 200 && (await cfg()).ui.assets.lockup_h === '/api/v1/assets/' + id);
  ok('bad mime rejected', (await O('POST', '/assets', { name: 'x.exe', mime: 'application/x-msdownload', data: 'AAAA' })).status === 400);
  ok('list assets', (await O('GET', '/assets')).body.items.length === 1 || (await O('GET', '/assets')).body.assets.length === 1);
  ok('assets need auth', (await call('GET', '/api/admin/assets')).status === 401);
  r = await O('DELETE', '/assets/' + id); ok('delete asset', r.status === 200 && (await call('GET', '/api/v1/assets/' + id)).status === 404);
  ok('/api/admin does not allow CORS', !(await call('GET', '/api/admin/assets', null, OT)).headers.get('access-control-allow-origin'));
  console.log(passed + ' ui checks passed');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
