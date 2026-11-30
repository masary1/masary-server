'use strict';
// Data layer. All SQL lives here. SQLite (node:sqlite) for local/VPS, Postgres (pg) when DATABASE_URL is set.
// The rest of the app only uses the async helpers q.one / q.all / q.run with `?` placeholders.
const path = require('node:path');
const fs = require('node:fs');
const { now } = require('./util');

const DEFAULT_SETTINGS = {
  content: {
    app_name: 'مصاري', app_name_en: 'MASARY',
    welcome_title: 'أهلاً بيك في مصاري', welcome_subtitle: 'سجّل مصاريفك وتحكم في فلوسك',
    about: 'مصاري تطبيق لتتبع المصروفات والميزانيات.',
    support_phone: '', support_email: '', support_whatsapp: '', support_telegram: '', terms_url: '', privacy_url: '',
    suspended_message: 'تم إيقاف حسابك. تواصل مع الدعم.',
    maintenance_message: 'التطبيق تحت الصيانة حالياً، حاول بعد شوية.',
    expired_message: 'انتهى اشتراكك. جدّد للاستمرار.'
  },
  flags: {
    allow_registration: true, maintenance_mode: false,
    enable_budgets: true, enable_reports: true, enable_export: true, enable_wallets: true, enable_dark_mode: true, allow_self_upgrade: false
  },
  theme: { primary: '#0B2D5B', accent: '#00C896', accent2: '#7ED957', background: '#F8FAFC', muted: '#64748B' },
  billing: { grace_days: 3, trial_enabled: false, trial_days: 14, trial_plan_id: 'pro_monthly', expiry_warning_days: 7 },
  announcement: { enabled: false, text: '', link: '', style: 'info' },
  ui: { version: 0, colors: {}, colorsDark: {}, strings: {}, icons: {}, nav: {}, assets: {}, styles: {} },
  update: { latest_version_code: 18, min_version_code: 1, update_url: '', update_message: 'يوجد إصدار جديد من التطبيق.' }
};

const schema = (pg) => `
  CREATE TABLE IF NOT EXISTS plans(
    id TEXT PRIMARY KEY, name TEXT NOT NULL, name_ar TEXT NOT NULL, price ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'EGP', period TEXT NOT NULL DEFAULT 'month',
    features TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS accounts(
    id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT UNIQUE, email TEXT UNIQUE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('owner','admin','user')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
    plan_id TEXT REFERENCES plans(id), token_version INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '', device_platform TEXT, app_version TEXT, version_code INTEGER,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_active_at TEXT);
  CREATE INDEX IF NOT EXISTS idx_accounts_role ON accounts(role);
  CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS notices(
    id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'info',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, expires_at TEXT, created_by TEXT);
  CREATE TABLE IF NOT EXISTS discount_codes(
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, type TEXT NOT NULL CHECK(type IN ('percent','fixed')), value ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL,
    max_uses INTEGER, used_count INTEGER NOT NULL DEFAULT 0, expires_at TEXT, active INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, created_by TEXT);
  CREATE TABLE IF NOT EXISTS redemptions(
    id TEXT PRIMARY KEY, code_id TEXT NOT NULL, code TEXT NOT NULL, account_id TEXT NOT NULL, plan_id TEXT NOT NULL,
    original_price ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL, discount ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL, final_price ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS payments(
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, account_name TEXT, plan_id TEXT, amount ${pg ? 'DOUBLE PRECISION' : 'REAL'} NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'EGP',
    method TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', period_days INTEGER, expires_after TEXT, created_at TEXT NOT NULL, created_by TEXT);
  CREATE INDEX IF NOT EXISTS idx_payments_account ON payments(account_id);
  CREATE TABLE IF NOT EXISTS notice_reads(notice_id TEXT NOT NULL, account_id TEXT NOT NULL, read_at TEXT NOT NULL, PRIMARY KEY(notice_id, account_id));
  CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY, window_start BIGINT NOT NULL, n INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS audit(
    id ${pg ? 'BIGSERIAL' : 'INTEGER'} PRIMARY KEY ${pg ? '' : 'AUTOINCREMENT'}, ts TEXT NOT NULL, actor_id TEXT, actor_name TEXT,
    action TEXT NOT NULL, target TEXT, detail TEXT);
`;

async function open({ dataDir, databaseUrl }) {
  let q, close, dialect;
  if (databaseUrl) {
    const { Pool, types } = require('pg');
    types.setTypeParser(20, (v) => Number(v)); // bigint -> number
    const local = /localhost|127\.0\.0\.1/.test(databaseUrl);
    const pool = new Pool({ connectionString: databaseUrl, max: process.env.VERCEL ? 1 : 5, ssl: local || /sslmode=disable/.test(databaseUrl) ? false : { rejectUnauthorized: false } });
    const conv = (sql) => { let i = 0; return sql.replace(/\?/g, () => '$' + ++i); };
    q = {
      one: async (sql, ...a) => (await pool.query(conv(sql), a)).rows[0],
      all: async (sql, ...a) => (await pool.query(conv(sql), a)).rows,
      run: async (sql, ...a) => ({ changes: (await pool.query(conv(sql), a)).rowCount }),
    };
    try { await pool.query(schema(true)); } catch (e) { await new Promise((r) => setTimeout(r, 700)); await pool.query(schema(true)); } // retry once: two cold starts can race on CREATE TABLE
    close = () => pool.end(); dialect = 'postgres';
  } else {
    const { DatabaseSync } = require('node:sqlite');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new DatabaseSync(path.join(dataDir, 'masary.db'));
    db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    db.exec(schema(false));
    q = {
      one: async (sql, ...a) => db.prepare(sql).get(...a),
      all: async (sql, ...a) => db.prepare(sql).all(...a),
      run: async (sql, ...a) => db.prepare(sql).run(...a),
    };
    close = () => db.close(); dialect = 'sqlite';
  }

  const addColumn = async (table, col, def) => {
    if (dialect === 'postgres') await q.run(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${def}`);
    else if (!(await q.all(`PRAGMA table_info(${table})`)).some((c) => c.name === col)) await q.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  };
  for (const [t, c, d] of [
    ['plans', 'max_wallets', 'INTEGER'], ['plans', 'max_transactions', 'INTEGER'], ['plans', 'max_members', 'INTEGER'], ['plans', 'duration_days', 'INTEGER NOT NULL DEFAULT 30'],
    ['accounts', 'expires_at', 'TEXT'], ['accounts', 'is_trial', 'INTEGER NOT NULL DEFAULT 0'], ['accounts', 'tags', "TEXT NOT NULL DEFAULT '[]'"], ['accounts', 'deleted_at', 'TEXT'], ['accounts', 'suspend_reason', 'TEXT'],
    ['notices', 'target_type', "TEXT NOT NULL DEFAULT 'all'"], ['notices', 'target_value', 'TEXT'], ['notices', 'send_at', 'TEXT'],
  ]) await addColumn(t, c, d);

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS))
    if (!(await q.one('SELECT key FROM settings WHERE key=?', k)))
      await q.run('INSERT INTO settings(key,value,updated_at) VALUES(?,?,?)', k, JSON.stringify(v), now());

  // One-off repair: the first setup stored the wrong Telegram support username. The real account is @masary_app.
  {
    const row = await q.one("SELECT value FROM settings WHERE key='content'");
    const c = row && JSON.parse(row.value);
    if (c && /^(https:\/\/t\.me\/)?@?masaryapp$/i.test(c.support_telegram || '')) {
      c.support_telegram = 'https://t.me/masary_app';
      await q.run("UPDATE settings SET value=?, updated_at=? WHERE key='content'", JSON.stringify(c), now());
    }
  }
  if (!(await q.one('SELECT id FROM plans LIMIT 1'))) {
    const P = [
      ['free', 'Free', 'مجانية', 0, 'month', ['تسجيل غير محدود للمصاريف', 'ميزانية واحدة'], 0, 2, 100, 1, 30],
      ['pro_monthly', 'Pro Monthly', 'برو شهري', 49, 'month', ['كل المميزات', 'تقارير متقدمة', 'تصدير البيانات'], 1, null, null, 5, 30],
      ['pro_yearly', 'Pro Yearly', 'برو سنوي', 449, 'year', ['كل مميزات برو', 'وفّر شهرين'], 2, null, null, 5, 365],
    ];
    for (const [id, name, ar, price, period, feats, sort, mw, mt, mm, dd] of P)
      await q.run('INSERT INTO plans(id,name,name_ar,price,currency,period,features,active,sort,created_at,max_wallets,max_transactions,max_members,duration_days) VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?,?)',
        id, name, ar, price, 'EGP', period, JSON.stringify(feats), sort, now(), mw, mt, mm, dd);
  }

  const toAccount = (r) => r && ({
    id: r.id, name: r.name, phone: r.phone, email: r.email, role: r.role, status: r.status, planId: r.plan_id,
    notes: r.notes, devicePlatform: r.device_platform, appVersion: r.app_version, versionCode: r.version_code,
    createdAt: r.created_at, updatedAt: r.updated_at, lastActiveAt: r.last_active_at,
    expiresAt: r.expires_at, isTrial: !!r.is_trial, trialEndsAt: r.is_trial ? r.expires_at : null, planExpiresAt: r.is_trial ? null : r.expires_at, tags: JSON.parse(r.tags || '[]'), deletedAt: r.deleted_at, suspendReason: r.suspend_reason,
  });
  const toPlan = (r) => r && ({ id: r.id, name: r.name, nameAr: r.name_ar, price: Number(r.price), currency: r.currency, period: r.period,
    features: JSON.parse(r.features), active: !!r.active, sort: r.sort,
    limits: { maxWallets: r.max_wallets ?? null, maxTxPerMonth: r.max_transactions ?? null, maxMembers: r.max_members ?? null }, durationDays: r.duration_days || 30 });

  return {
    q, dialect, toAccount, toPlan, DEFAULT_SETTINGS, close,
    async getSettings() { const o = {}; for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) o[k] = { ...v }; for (const r of await q.all('SELECT key,value FROM settings')) o[r.key] = { ...(o[r.key] || {}), ...JSON.parse(r.value) }; return o; },
    async setSettingGroup(key, value) {
      await q.run('INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at', key, JSON.stringify(value), now());
    },
    async audit(actor, action, target, detail) {
      await q.run('INSERT INTO audit(ts,actor_id,actor_name,action,target,detail) VALUES(?,?,?,?,?,?)', now(), actor?.id || null, actor?.name || 'system', action, target || null, detail ? JSON.stringify(detail) : null);
    },
  };
}
module.exports = { open, DEFAULT_SETTINGS };
