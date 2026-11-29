'use strict';
// Usage:  node scripts/seed.js            -> makes sure the owner account exists (reads OWNER_* env)
//         node scripts/seed.js --demo     -> also adds fake subscribers (LOCAL TESTING ONLY, never on production)
const { createApp } = require('../src/server');
const U = require('../src/util');
(async () => {
  const { db, bootstrap } = await createApp();
  if (bootstrap) console.log('Owner created.' + (bootstrap.password ? ' One-time password: ' + bootstrap.password : ''));
  else console.log('Owner already exists.');
  if (process.argv.includes('--demo')) {
    const names = ['سارة علي', 'محمد حسن', 'منى إبراهيم', 'كريم عادل', 'هدى مصطفى', 'يوسف سمير', 'نور الدين', 'ريم خالد', 'عمر فتحي', 'ليلى أحمد', 'طارق نبيل', 'دينا سعيد'];
    const plans = ['free', 'free', 'pro_monthly', 'pro_yearly', 'free'];
    const vers = [['2.6.3', 18], ['2.6.2', 17], ['2.6.3', 18]];
    for (let i = 0; i < names.length; i++) {
      const created = new Date(Date.now() - Math.floor(Math.random() * 13) * 86400e3 - i * 3600e3).toISOString();
      const v = vers[i % 3], phone = '+2010' + String(20000000 + i * 1111111).slice(0, 8);
      if (await db.q.one('SELECT id FROM accounts WHERE phone=?', phone)) continue;
      await db.q.run("INSERT INTO accounts(id,name,phone,password_hash,role,status,plan_id,app_version,version_code,device_platform,created_at,updated_at,last_active_at) VALUES(?,?,?,?, 'user',?,?,?,?, 'android',?,?,?)",
        U.uid('acc'), names[i], phone, U.hashPassword('Demo12345'), i === 4 ? 'suspended' : 'active', plans[i % 5], v[0], v[1], created, created, new Date(Date.now() - i * 5 * 3600e3).toISOString());
    }
    console.log('Demo subscribers added.');
  }
  await db.close(); process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
