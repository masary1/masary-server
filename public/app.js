'use strict';
(() => {
  const root = document.getElementById('root');
  const S = { token: sessionStorage.getItem('mt'), me: null, settings: null, plans: [] };

  // ---------- helpers ----------
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = !!v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
    return e;
  };
  const AR = {
    'payment.record': 'تسجيل دفعة', 'payment.delete': 'مسح دفعة', 'account.bulk': 'إجراء جماعي', 'account.activate': 'تفعيل باقة بدفعة', 'account.extend': 'تمديد اشتراك', 'payments.export': 'تصدير المدفوعات', 'accounts.export': 'تصدير المشتركين', 'audit.export': 'تصدير السجل', 'backup.export': 'نسخة احتياطية', 'settings.billing': 'تعديل الاشتراكات والتجربة', 'settings.announcement': 'تعديل شريط الإعلان', 'settings.ui': 'تعديل تخصيص التطبيق',
    owner: 'المالك', admin: 'مدير', user: 'مستخدم', active: 'نشط', suspended: 'موقوف',
    'account.create': 'إنشاء حساب', 'account.register': 'تسجيل مستخدم جديد', 'account.update': 'تعديل حساب', 'account.suspended': 'إيقاف حساب', 'account.active': 'تفعيل حساب',
    'account.delete': 'حذف حساب', 'account.reset_password': 'إعادة تعيين كلمة السر', 'account.self_delete': 'حذف المستخدم لحسابه', 'plan.create': 'إنشاء باقة', 'plan.update': 'تعديل باقة', 'plan.delete': 'حذف باقة',
    'plan.self_select': 'اختيار باقة من التطبيق', 'settings.content': 'تعديل النصوص', 'settings.flags': 'تعديل المميزات', 'settings.theme': 'تعديل الألوان', 'settings.update': 'تعديل التحديثات',
    'notice.create': 'إرسال إشعار', 'notice.activate': 'تفعيل إشعار', 'notice.deactivate': 'إيقاف إشعار', 'notice.delete': 'حذف إشعار', login: 'تسجيل دخول', 'login.fail': 'محاولة دخول فاشلة', 'owner.create': 'إنشاء المالك', 'account.extend': 'تمديد اشتراك', 'account.activate': 'تفعيل يدوي مع دفعة', 'account.restore': 'استرجاع حساب', 'account.purge': 'حذف نهائي', 'account.purged': 'حذف تلقائي بعد ٣٠ يوم', 'account.expired_suspend': 'إيقاف تلقائي لانتهاء الاشتراك', 'trial.ended': 'انتهاء الفترة التجريبية', 'accounts.export': 'تصدير المشتركين', 'code.create': 'إنشاء كود خصم', 'code.update': 'تعديل كود خصم', 'code.delete': 'حذف كود خصم', 'settings.billing': 'تعديل الاشتراكات والتجربة', 'settings.announcement': 'تعديل شريط الإعلان',
  };
  const fmtDate = (s) => s ? new Date(s).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
  const ago = (s) => {
    if (!s) return 'لم يدخل بعد'; const m = Math.floor((Date.now() - new Date(s)) / 60000);
    if (m < 2) return 'الآن'; if (m < 60) return `منذ ${m} د`; if (m < 1440) return `منذ ${Math.floor(m / 60)} س`; return `منذ ${Math.floor(m / 1440)} يوم`;
  };
  const num = (n) => Number(n || 0).toLocaleString('ar-EG');
  const badge = (cls, text) => h('span', { class: 'badge b-' + cls }, text);

  function toast(msg, bad) { const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg); document.body.append(t); setTimeout(() => t.remove(), 3200); }
  async function api(method, path, body) {
    const r = await fetch('/api/admin' + path, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && S.token && path !== '/login') { logout(); throw new Error('انتهت الجلسة، سجّل دخول تاني'); }
    if (!r.ok) throw new Error(ERR[j.error?.code] || j.error?.message || 'حصل خطأ');
    return j;
  }
  const ERR = { invalid_credentials: 'رقم الهاتف/الإيميل أو كلمة السر غلط', rate_limited: 'محاولات كتير، جرّب بعد شوية', forbidden: 'مفيش صلاحية لده', owner_protected: 'حساب المالك محمي ومينفعش يتغير', account_suspended: 'الحساب موقوف' };
  const run = async (fn, ok) => { try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); } };

  async function download(path, filename) {
    const r = await fetch('/api/admin' + path, { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) throw new Error('تعذر التصدير');
    const a = h('a', { href: URL.createObjectURL(await r.blob()), download: filename }); document.body.append(a); a.click(); a.remove();
  }
  const toDay = (s) => (s ? new Date(s).toISOString().slice(0, 10) : '');
  const fromDay = (v) => (v ? new Date(v + 'T23:59:59').toISOString() : null);
  const daysLeft = (s) => (s ? Math.ceil((new Date(s) - Date.now()) / 86400e3) : null);
  const money = (n, c) => `${num(n)} ${c || 'EGP'}`;
  const METHOD = { cash: 'كاش', transfer: 'تحويل', receipt: 'إيصال', other: 'أخرى' };
  const expiryBadge = (a) => {
    if (a.role !== 'user') return h('span', { class: 'muted' }, '—'); if (!a.expiresAt) return h('span', { class: 'muted' }, a.planId === 'free' ? 'بدون انتهاء' : '—');
    const d = daysLeft(a.expiresAt); const t = a.isTrial ? 'تجربة ' : '';
    return badge(d < 0 ? 'suspended' : d <= 7 ? 'warning' : 'active', d < 0 ? `${t}منتهي منذ ${num(-d)} يوم` : `${t}باقي ${num(d)} يوم`);
  };
  function modal(title, body, buttons) {
    const bg = h('div', { class: 'modal-bg', onclick: (e) => e.target === bg && bg.remove() },
      h('div', { class: 'modal' }, h('h3', {}, title), body, h('div', { class: 'foot' }, buttons(() => bg.remove()))));
    document.body.append(bg); const f = bg.querySelector('input,select,textarea'); if (f) f.focus(); return bg;
  }
  const field = (label, input) => h('label', { class: 'f' }, h('span', {}, label), input);
  const inp = (o = {}) => h('input', { class: 'i', ...o });
  const planName = (id) => S.plans.find((p) => p.id === id)?.nameAr || id || '—';

  // ---------- auth ----------
  function logout() { S.token = null; S.me = null; sessionStorage.removeItem('mt'); route(); }
  function loginView() {
    const err = h('div', { class: 'err hidden' });
    const id = inp({ dir: 'ltr', autocomplete: 'username', placeholder: '+2010xxxxxxxx أو name@mail.com' });
    const pw = inp({ type: 'password', autocomplete: 'current-password', dir: 'ltr' });
    const btn = h('button', { class: 'btn green block', type: 'submit' }, 'دخول');
    const form = h('form', { class: 'login', onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; err.classList.add('hidden');
      try {
        const r = await api('POST', '/login', { identifier: id.value.trim(), password: pw.value });
        S.token = r.token; S.me = r.account; sessionStorage.setItem('mt', r.token); route();
      } catch (x) { err.textContent = x.message; err.classList.remove('hidden'); btn.disabled = false; }
    } },
    h('img', { src: 'logo-1x.png', srcset: 'logo-1x.png 1x, logo.png 2x', alt: 'مصاري' }), h('h1', {}, 'لوحة تحكم مصاري'), h('p', { class: 'sub' }, 'دخول المالك والمديرين فقط'),
    err, field('رقم الهاتف أو الإيميل', id), field('كلمة السر', pw), btn);
    return h('div', { class: 'login-wrap' }, form);
  }

  // ---------- shell ----------
  const NAV = [['#/', '📊', 'نظرة عامة'], ['#/accounts', '👥', 'المشتركين'], ['#/plans', '💳', 'الباقات'], ['#/codes', '🏷️', 'أكواد الخصم'], ['#/payments', '💰', 'المدفوعات'], ['#/settings', '⚙️', 'إعدادات التطبيق'], ['#/customize', '🎨', 'تخصيص التطبيق'], ['#/broadcast', '🔔', 'الإشعارات'], ['#/team', '🛡️', 'الفريق والصلاحيات'], ['#/audit', '📋', 'سجل العمليات']];
  function shell(active, title, content, actions) {
    const closeSide = () => { side.classList.remove('open'); scrim.classList.remove('on'); };
    const scrim = h('div', { class: 'scrim', onclick: closeSide });
    const side = h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('img', { src: 'logo-1x.png', srcset: 'logo-1x.png 1x, logo.png 2x', alt: 'مصاري' })),
      h('nav', {}, NAV.map(([href, ic, t]) => h('a', { href, class: active === href ? 'on' : '', onclick: closeSide }, h('span', { class: 'ic' }, ic), t))),
      h('div', { class: 'who' }, h('span', { class: 'av' }, [...(S.me.name || 'م')][0]), h('div', { class: 'grow' }, h('b', {}, S.me.name), h('div', { class: 'muted small' }, AR[S.me.role])), h('button', { class: 'btn ghost sm', onclick: logout }, 'خروج')));
    return h('div', { class: 'shell' }, side, scrim,
      h('main', { class: 'main' }, h('div', { class: 'top' }, h('button', { class: 'btn ghost sm burger', 'aria-label': 'القائمة', onclick: () => scrim.classList.toggle('on', side.classList.toggle('open')) }, '☰'), h('h2', {}, title), h('div', { class: 'grow' }), actions || null), content));
  }
  const mount = (n) => root.replaceChildren(n);
  const loading = () => h('div', { class: 'empty' }, 'جارٍ التحميل…');
  const isOwner = () => S.me.role === 'owner';

  const barChart = (rows, val, label, fmt) => { const mx = Math.max(1, ...rows.map((r) => r[val])); return h('div', { class: 'bars' }, rows.map((r) => h('div', { class: 'b', title: label(r) + ': ' + (fmt ? fmt(r[val]) : r[val]) }, h('em', {}, r[val] ? (fmt ? fmt(r[val]) : r[val]) : ''), h('i', { style: `height:${Math.max(3, (r[val] / mx) * 100)}%` }), h('span', {}, label(r))))); };
  // ---------- overview ----------
  async function overview() {
    mount(shell('#/', 'نظرة عامة', loading()));
    const st = await api('GET', '/stats');
    const stat = (cls, t, v) => h('div', { class: 'stat ' + cls }, h('small', {}, t), h('strong', {}, num(v)));
    const max = Math.max(1, ...st.signups.map((s) => s.count));
    const chart = h('div', { class: 'bars' }, st.signups.map((s) => h('div', { class: 'b', title: s.date }, h('em', {}, s.count || ''), h('i', { style: `height:${Math.max(3, (s.count / max) * 100)}%` }), h('span', {}, s.date.slice(8)))));
    const hb = (rows, k) => { const m = Math.max(1, ...rows.map((r) => r.count)); return rows.length ? rows.map((r) => h('div', { class: 'hbar' }, h('div', { class: 't' }, h('span', {}, r[k]), h('b', {}, num(r.count))), h('div', { class: 'tr' }, h('i', { style: `width:${(r.count / m) * 100}%` })))) : h('div', { class: 'muted' }, 'لا توجد بيانات'); };
    mount(shell('#/', 'نظرة عامة', h('div', {},
      h('div', { class: 'grid stats' }, stat('navy', 'إجمالي الحسابات', st.total), stat('', 'نشط', st.active), stat('red', 'موقوف', st.suspended), stat('lime', 'جدد آخر ٧ أيام', st.newLast7), stat('navy', 'نشطين آخر ٧ أيام', st.activeLast7), stat('', 'في فترة تجربة', st.trials), stat('red', 'اشتراكات بتنتهي خلال ٧ أيام', st.expiringSoon), stat('lime', 'إيراد آخر ٣٠ يوم (يدوي)', st.revenue30), stat('', 'سلة المحذوفات', st.deleted)),
      h('div', { class: 'grid stats' }, stat('', 'دخل الشهر (تقديري MRR)', st.mrr), stat('navy', 'مشتركين مدفوعين نشطين', st.paidActive), stat('lime', 'دخل آخر ٣٠ يوم', st.revenue30), stat('', 'نسبة التحويل لمدفوع %', st.conversionPct)),
      h('div', { class: 'grid two' }, h('div', { class: 'card' }, h('h3', {}, 'الدخل اليومي (آخر ٣٠ يوم)'), barChart(st.revenueDaily, 'total', (r) => r.date.slice(8), (v) => num(Math.round(v)))),
        h('div', { class: 'card' }, h('h3', {}, 'الدخل الشهري (آخر ٦ شهور)'), barChart(st.revenueMonthly, 'total', (r) => r.month.slice(5), (v) => num(Math.round(v))))),
      h('div', { class: 'card', style: 'margin:14px 0' }, h('h3', {}, 'المستخدمين النشطين يومياً (آخر ظهور، ١٤ يوم)'), barChart(st.activeDaily, 'count', (r) => r.date.slice(8))),
      h('div', { class: 'grid two' }, h('div', { class: 'card' }, h('h3', {}, 'التسجيلات الجديدة (آخر ١٤ يوم)'), chart),
        h('div', { class: 'card' }, h('h3', {}, 'المشتركين حسب الباقة'), hb(st.byPlan, 'name'))),
      h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'إصدارات التطبيق على الأجهزة'), hb(st.byVersion, 'version')))));
  }

  // ---------- accounts list ----------
  const Q = { q: '', status: '', role: '', plan: '', tag: '', view: '', page: 1 };
  const qs = (extra = {}) => new URLSearchParams({ ...(Q.q && { q: Q.q }), ...(Q.status && { status: Q.status }), ...(Q.role && { role: Q.role }), ...(Q.plan && { plan: Q.plan }), ...(Q.tag && { tag: Q.tag }),
    ...(Q.view === 'trash' && { deleted: 1 }), ...(Q.view === 'expiring' && { expiring: 1 }), ...(Q.view === 'trial' && { trial: 1 }), ...extra });
  const SEL = new Set();
  async function accounts() {
    const list = h('div', {}); const bulkBar = h('div', { class: 'card cus-hint bulk hidden' });
    const drawBulk = () => {
      bulkBar.classList.toggle('hidden', !SEL.size);
      const go = (title, extra, body) => modal(title, body || h('p', {}, `هيتطبق على ${SEL.size} مشترك. الحسابات الإدارية بتتخطى.`), (close) => [h('button', { class: 'btn green', onclick: async () => { const r = await run(() => api('POST', '/accounts/bulk', { ids: [...SEL], ...extra() })); if (r) { toast(`تم على ${r.done} وتخطي ${r.skipped}`); SEL.clear(); close(); accounts(); } } }, 'تأكيد'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
      bulkBar.replaceChildren(h('b', {}, `${SEL.size} محدد`), h('div', { class: 'row-actions', style: 'margin:0' },
        h('button', { class: 'btn ghost sm', onclick: () => go('إيقاف المحددين', () => ({ action: 'suspend' })) }, 'إيقاف'), h('button', { class: 'btn ghost sm', onclick: () => go('تفعيل المحددين', () => ({ action: 'unsuspend' })) }, 'تفعيل'),
        h('button', { class: 'btn ghost sm', onclick: () => { const d = inp({ type: 'number', min: 1, value: 30, dir: 'ltr' }); go('تمديد الاشتراك', () => ({ action: 'extend', days: Number(d.value) }), h('div', {}, field('عدد الأيام', d))); } }, 'تمديد'),
        h('button', { class: 'btn ghost sm', onclick: () => { const t = inp({ placeholder: 'اسم الوسم' }); go('إضافة وسم', () => ({ action: 'tag', tag: t.value }), h('div', {}, field('الوسم', t))); } }, 'وسم'),
        h('button', { class: 'btn ghost sm', onclick: () => { const p = h('select', { class: 'i' }, S.plans.map((x) => h('option', { value: x.id }, x.nameAr))); go('نقل لباقة (من غير دفع أو تمديد)', () => ({ action: 'plan', planId: p.value }), h('div', {}, field('الباقة', p))); } }, 'نقل لباقة'),
        h('button', { class: 'btn ghost sm', onclick: () => { SEL.clear(); drawBulk(); render(); } }, 'إلغاء التحديد')));
    };
    const render = async () => {
      list.replaceChildren(loading());
      const d = await api('GET', '/accounts?' + qs({ limit: 15, page: Q.page }));
      const pages = Math.max(1, Math.ceil(d.total / d.limit));
      list.replaceChildren(
        h('div', { class: 'muted small', style: 'margin-bottom:8px' }, `${num(d.total)} حساب`),
        d.items.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, h('th', {}, h('input', { type: 'checkbox', title: 'تحديد الصفحة', checked: d.items.every((a) => SEL.has(a.id)), onclick: (e) => { d.items.filter((a) => a.role === 'user').forEach((a) => (e.target.checked ? SEL.add(a.id) : SEL.delete(a.id))); drawBulk(); render(); } })), ...['الاسم', 'الهاتف / الإيميل', 'الدور', 'الحالة', 'الباقة', 'الانتهاء', 'الوسوم', 'آخر نشاط'].map((t) => h('th', {}, t)))),
          h('tbody', {}, d.items.map((a) => h('tr', { class: 'click', onclick: () => (location.hash = '#/accounts/' + a.id) },
            h('td', { onclick: (e) => e.stopPropagation() }, a.role === 'user' ? h('input', { type: 'checkbox', checked: SEL.has(a.id), onclick: (e) => { e.target.checked ? SEL.add(a.id) : SEL.delete(a.id); drawBulk(); } }) : null),
            h('td', {}, h('span', { class: 'avatar' }, [...a.name][0]), a.name),
            h('td', { dir: 'ltr', style: 'text-align:right' }, a.phone || a.email || '—'),
            h('td', {}, badge(a.role, AR[a.role])), h('td', {}, badge(a.status, AR[a.status]), a.suspendReason === 'expired' ? h('div', { class: 'muted small' }, 'انتهى الاشتراك') : null),
            h('td', {}, planName(a.planId)), h('td', {}, expiryBadge(a)), h('td', {}, a.tags.map((t) => h('span', { class: 'tag' }, t))), h('td', { class: 'muted small' }, ago(a.lastActiveAt))))))) : h('div', { class: 'card empty' }, Q.view === 'trash' ? 'سلة المحذوفات فاضية' : 'لا توجد حسابات مطابقة'),
        h('div', { class: 'pager' }, h('button', { class: 'btn ghost sm', disabled: Q.page <= 1, onclick: () => { Q.page--; render(); } }, 'السابق'), h('span', { class: 'muted' }, `${Q.page} / ${pages}`), h('button', { class: 'btn ghost sm', disabled: Q.page >= pages, onclick: () => { Q.page++; render(); } }, 'التالي')));
    };
    const sel = (key, opts) => { const s = h('select', { class: 'i', onchange: () => { Q[key] = s.value; Q.page = 1; render(); } }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = Q[key]; return s; };
    let tm; const delay = (key, el) => () => { clearTimeout(tm); tm = setTimeout(() => { Q[key] = el.value; Q.page = 1; render(); }, 300); };
    const search = h('input', { class: 'i search', placeholder: 'ابحث بالاسم أو الهاتف أو الإيميل…', value: Q.q }); search.addEventListener('input', delay('q', search));
    const tag = h('input', { class: 'i', style: 'max-width:120px', placeholder: 'وسم', value: Q.tag }); tag.addEventListener('input', delay('tag', tag));
    const chips = h('div', { class: 'tabs' }); const drawChips = () => chips.replaceChildren(...[['', 'الكل'], ['trial', 'في تجربة'], ['expiring', 'بتنتهي قريب'], ['trash', 'سلة المحذوفات']].map(([k, t]) => h('button', { class: Q.view === k ? 'on' : '', onclick: () => { Q.view = k; Q.page = 1; drawChips(); render(); } }, t)));
    drawChips();
    const tools = h('div', { class: 'tools' }, search, tag,
      sel('status', [['', 'كل الحالات'], ['active', 'نشط'], ['suspended', 'موقوف']]), sel('role', [['', 'كل الأدوار'], ['owner', 'المالك'], ['admin', 'مدير'], ['user', 'مستخدم']]),
      sel('plan', [['', 'كل الباقات'], ...S.plans.map((p) => [p.id, p.nameAr])]));
    mount(shell('#/accounts', 'المشتركين', h('div', {}, chips, tools, bulkBar, list), h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', onclick: () => run(() => download('/accounts/export.csv?' + qs(), 'masary-subscribers.csv'), 'تم تصدير الملف بنفس الفلاتر الحالية') }, 'تصدير CSV'),
      h('button', { class: 'btn green', onclick: addAccount }, '＋ إضافة حساب'))));
    render(); drawBulk();
  }
  function addAccount() {
    const name = inp({ placeholder: 'الاسم' }), phone = inp({ dir: 'ltr', placeholder: '+20…' }), email = inp({ dir: 'ltr', type: 'email' }), pw = inp({ type: 'password', dir: 'ltr', placeholder: 'اتركه فاضي لتوليد كلمة سر مؤقتة' });
    const plan = h('select', { class: 'i' }, S.plans.map((p) => h('option', { value: p.id }, p.nameAr)));
    const role = h('select', { class: 'i' }, h('option', { value: 'user' }, 'مستخدم'), isOwner() ? h('option', { value: 'admin' }, 'مدير') : null);
    modal('إضافة حساب', h('div', {}, field('الاسم', name), field('رقم الهاتف', phone), field('الإيميل', email), field('كلمة السر', pw), field('الباقة', plan), field('الدور', role)), (close) => [
      h('button', { class: 'btn green', onclick: async () => {
        const r = await run(() => api('POST', '/accounts', { name: name.value, phone: phone.value, email: email.value, password: pw.value || undefined, planId: plan.value, role: role.value }), 'تم إنشاء الحساب');
        if (r) { close(); if (r.temporaryPassword) showPassword(r.temporaryPassword, () => (location.hash = '#/accounts/' + r.account.id)); else location.hash = '#/accounts/' + r.account.id; }
      } }, 'إنشاء'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }
  function showPassword(pw, after) {
    modal('كلمة السر المؤقتة', h('div', {}, h('p', { class: 'muted' }, 'انسخها وابعتها للمستخدم. مش هتظهر تاني.'), h('code', { class: 'pw' }, pw)), (close) => [h('button', { class: 'btn', onclick: () => { close(); after && after(); } }, 'تم')]);
  }

  // ---------- account detail ----------
  async function accountDetail(id) {
    mount(shell('#/accounts', 'تفاصيل الحساب', loading()));
    const [{ account: a }, hist] = await Promise.all([api('GET', '/accounts/' + id), api('GET', `/accounts/${id}/history`)]);
    const locked = a.role === 'owner', trashed = !!a.deletedAt, isUser = a.role === 'user';
    const name = inp({ value: a.name }), phone = inp({ value: a.phone || '', dir: 'ltr' }), email = inp({ value: a.email || '', dir: 'ltr' });
    const tags = inp({ value: a.tags.join('، '), placeholder: 'وسوم مفصولة بفاصلة، مثال: vip، القاهرة' });
    const notes = h('textarea', { class: 'i', maxlength: 500 }, a.notes || '');
    const plan = h('select', { class: 'i' }, S.plans.map((p) => h('option', { value: p.id }, `${p.nameAr} — ${money(p.price, p.currency)}`))); plan.value = a.planId || 'free';
    const role = h('select', { class: 'i', disabled: !isOwner() || locked }, ['user', 'admin', ...(locked ? ['owner'] : [])].map((r) => h('option', { value: r }, AR[r]))); role.value = a.role;
    const expiry = inp({ type: 'date', value: toDay(a.expiresAt), dir: 'ltr' });
    const save = (patch, msg) => run(async () => { await api('PATCH', '/accounts/' + id, patch); accountDetail(id); }, msg);
    const myPlan = S.plans.find((p) => p.id === a.planId);
    const lim = (v) => (v === null || v === undefined ? 'غير محدود' : num(v));
    const dl = daysLeft(a.expiresAt);
    const trashBanner = trashed ? h('div', { class: 'err' }, `الحساب في سلة المحذوفات (من ${fmtDate(a.deletedAt)}). بيتحذف نهائياً بعد ٣٠ يوم. `,
      h('button', { class: 'btn green sm', onclick: () => run(async () => { await api('POST', `/accounts/${id}/restore`); accountDetail(id); }, 'تم استرجاع الحساب') }, 'استرجاع'),
      isOwner() ? h('button', { class: 'btn danger sm', style: 'margin-inline-start:8px', onclick: () => delAccount(a, true) }, 'حذف نهائي') : null) : null;
    const subCard = isUser ? h('div', { class: 'card' }, h('h3', {}, 'الاشتراك'),
      h('dl', { class: 'kv' }, h('dt', {}, 'الباقة'), h('dd', {}, planName(a.planId)), h('dt', {}, 'الانتهاء'), h('dd', {}, a.expiresAt ? h('span', {}, fmtDate(a.expiresAt) + ' ', expiryBadge(a)) : 'بدون انتهاء'),
        h('dt', {}, 'تجربة'), h('dd', {}, a.isTrial ? 'نعم (فترة تجريبية)' : 'لا'), h('dt', {}, 'حدود الباقة'), h('dd', {}, myPlan ? `محافظ: ${lim(myPlan.limits.maxWallets)} · معاملات/شهر: ${lim(myPlan.limits.maxTxPerMonth)} · أعضاء: ${lim(myPlan.limits.maxMembers)}` : '—')),
      trashed ? null : h('div', { class: 'actions', style: 'margin-top:14px' },
        h('button', { class: 'btn green', onclick: () => run(async () => { await api('POST', `/accounts/${id}/extend`, {}); accountDetail(id); }, `تم التمديد ${myPlan ? myPlan.durationDays : 30} يوم`) }, `تمديد ${myPlan ? num(myPlan.durationDays) : '٣٠'} يوم بضغطة`),
        h('button', { class: 'btn ghost', onclick: () => extendCustom(a) }, 'تمديد مخصص'), h('button', { class: 'btn', onclick: () => manualActivate(a) }, 'تفعيل يدوي مع دفعة')),
      trashed ? null : h('div', { style: 'margin-top:14px;max-width:260px' }, field('تاريخ الانتهاء', expiry), h('button', { class: 'btn ghost sm', onclick: () => save({ expiresAt: fromDay(expiry.value) }, 'تم حفظ التاريخ') }, 'حفظ التاريخ'))) : null;
    mount(shell('#/accounts', a.name, h('div', { class: 'grid' }, trashBanner,
      h('div', { class: 'card' }, h('dl', { class: 'kv' },
        h('dt', {}, 'الدور'), h('dd', {}, badge(a.role, AR[a.role])), h('dt', {}, 'الحالة'), h('dd', {}, badge(a.status, AR[a.status]), a.suspendReason === 'expired' ? ' (انتهى الاشتراك)' : ''),
        h('dt', {}, 'تاريخ الإنشاء'), h('dd', {}, fmtDate(a.createdAt)), h('dt', {}, 'آخر نشاط'), h('dd', {}, ago(a.lastActiveAt)),
        h('dt', {}, 'إصدار التطبيق'), h('dd', {}, a.appVersion ? `${a.appVersion} (${a.devicePlatform || ''})` : '—'), h('dt', {}, 'المعرّف'), h('dd', { dir: 'ltr', class: 'muted small' }, a.id))),
      subCard,
      h('div', { class: 'row2' },
        h('div', { class: 'card' }, h('h3', {}, 'البيانات'), field('الاسم', name), field('رقم الهاتف', phone), field('الإيميل', email), field('الوسوم', tags), field('ملاحظات داخلية', notes),
          trashed ? null : h('button', { class: 'btn green', onclick: () => save({ name: name.value, phone: phone.value, email: email.value, notes: notes.value, tags: tags.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean) }, 'تم الحفظ') }, 'حفظ التعديلات')),
        h('div', { class: 'card' }, h('h3', {}, 'الباقة والصلاحيات'),
          field('الباقة', plan), h('button', { class: 'btn sm', disabled: trashed, style: 'margin-bottom:16px', onclick: () => save({ planId: plan.value }, 'تم تغيير الباقة') }, 'تغيير الباقة'),
          field('الدور' + (isOwner() ? '' : ' (للمالك فقط)'), role), h('button', { class: 'btn sm', disabled: !isOwner() || locked || trashed, onclick: () => save({ role: role.value }, 'تم تغيير الدور') }, 'تغيير الدور'),
          locked ? h('p', { class: 'note', style: 'margin-top:14px' }, 'حساب المالك محمي: مينفعش يتحذف أو يتوقف أو يتغير دوره.') : null)),
      h('div', { class: 'row2' },
        h('div', { class: 'card' }, h('h3', {}, 'سجل المدفوعات'), hist.payments.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['التاريخ', 'المبلغ', 'الطريقة', 'الباقة', 'ملاحظة'].map((t) => h('th', {}, t)))),
          h('tbody', {}, hist.payments.map((p) => h('tr', {}, h('td', { class: 'small' }, fmtDate(p.createdAt)), h('td', {}, money(p.amount, p.currency)), h('td', {}, METHOD[p.method]), h('td', {}, planName(p.planId)), h('td', { class: 'small muted' }, p.note + (p.createdBy ? ` (${p.createdBy})` : ''))))))) : h('div', { class: 'muted' }, 'لا توجد مدفوعات مسجلة')),
        h('div', { class: 'card' }, h('h3', {}, 'أكواد الخصم المستخدمة'), hist.redemptions.length ? hist.redemptions.map((r) => h('div', { class: 'switch' }, h('span', {}, h('b', { dir: 'ltr' }, r.code), ' · ', planName(r.planId)), h('span', { class: 'muted small' }, `خصم ${num(r.discount)} · ${fmtDate(r.createdAt)}`))) : h('div', { class: 'muted' }, 'لا يوجد'))),
      trashed ? null : h('div', { class: 'card' }, h('h3', {}, 'إجراءات'), h('div', { class: 'actions' },
        locked ? null : (a.status === 'active'
          ? h('button', { class: 'btn warn', onclick: () => save({ status: 'suspended' }, 'تم إيقاف الحساب') }, 'إيقاف الحساب')
          : h('button', { class: 'btn green', onclick: () => save({ status: 'active' }, 'تم تفعيل الحساب') }, 'تفعيل الحساب')),
        h('button', { class: 'btn ghost', onclick: () => resetPw(a) }, 'إعادة تعيين كلمة السر'),
        locked ? null : h('button', { class: 'btn danger', onclick: () => delAccount(a) }, 'نقل لسلة المحذوفات'))))));
  }
  function extendCustom(a) {
    const d = inp({ type: 'number', min: 1, value: 30, dir: 'ltr' });
    modal('تمديد الاشتراك', h('div', {}, h('p', { class: 'muted' }, 'بيتضاف على المدة المتبقية. لو الحساب موقوف بسبب الانتهاء بيتفعل تاني.'), field('عدد الأيام', d)), (close) => [
      h('button', { class: 'btn green', onclick: async () => { const r = await run(() => api('POST', `/accounts/${a.id}/extend`, { days: Number(d.value) }), 'تم التمديد'); if (r) { close(); accountDetail(a.id); } } }, 'تمديد'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }
  function manualActivate(a) {
    const paid = S.plans.filter((p) => p.active), plan = h('select', { class: 'i' }, paid.map((p) => h('option', { value: p.id }, `${p.nameAr} — ${money(p.price, p.currency)}`)));
    const first = paid.find((p) => p.price > 0) || paid[0]; plan.value = first.id;
    const amount = inp({ type: 'number', min: 0, step: '0.01', value: first.price, dir: 'ltr' }), days = inp({ type: 'number', min: 1, value: first.durationDays, dir: 'ltr' });
    plan.addEventListener('change', () => { const p = S.plans.find((x) => x.id === plan.value); amount.value = p.price; days.value = p.durationDays; });
    const method = h('select', { class: 'i' }, Object.entries(METHOD).map(([v, t]) => h('option', { value: v }, t))), note = inp({ maxlength: 300, placeholder: 'رقم الإيصال أو اسم اللي استلم الفلوس' });
    modal('تفعيل يدوي مع دفعة', h('div', {}, h('p', { class: 'muted' }, 'بيفعّل الباقة ويحدّث الانتهاء ويسجّل الدفعة في سجل المدفوعات.'), field('الباقة', plan), field('المبلغ المستلم', amount), field('المدة بالأيام', days), field('طريقة الدفع', method), field('ملاحظة (إيصال / كاش)', note)), (close) => [
      h('button', { class: 'btn green', onclick: async () => { const r = await run(() => api('POST', `/accounts/${a.id}/activate`, { planId: plan.value, amount: Number(amount.value), days: Number(days.value), method: method.value, note: note.value }), 'تم التفعيل وتسجيل الدفعة'); if (r) { close(); accountDetail(a.id); } } }, 'تفعيل'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }
  function resetPw(a) {
    const pw = inp({ type: 'password', dir: 'ltr', placeholder: 'اتركه فاضي لتوليد كلمة سر مؤقتة' });
    modal('إعادة تعيين كلمة السر', h('div', {}, h('p', { class: 'muted' }, 'هيتم تسجيل خروج الحساب من كل الأجهزة.'), field('كلمة سر جديدة (اختياري)', pw)), (close) => [
      h('button', { class: 'btn', onclick: async () => { const r = await run(() => api('POST', `/accounts/${a.id}/reset-password`, { password: pw.value || undefined })); if (r) { close(); r.temporaryPassword ? showPassword(r.temporaryPassword) : toast('تم تغيير كلمة السر'); } } }, 'تأكيد'),
      h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }
  function delAccount(a, permanent) {
    const c = inp({ placeholder: a.name });
    const go = h('button', { class: 'btn danger', disabled: true, onclick: async () => { const r = await run(() => api('DELETE', `/accounts/${a.id}${permanent ? '?permanent=1' : ''}`, { confirmName: c.value }), permanent ? 'تم الحذف نهائياً' : 'اتنقل لسلة المحذوفات'); if (r) location.hash = '#/accounts'; } }, permanent ? 'حذف نهائي' : 'نقل للسلة');
    c.addEventListener('input', () => (go.disabled = c.value.trim() !== a.name));
    modal(permanent ? 'حذف نهائي' : 'حذف الحساب', h('div', {}, h('p', {}, permanent ? 'الحذف النهائي مينفعش يتراجع عنه.' : 'الحساب هيتنقل لسلة المحذوفات ويقدر يتسترجع خلال ٣٠ يوم، وبعدها بيتحذف نهائياً. المستخدم هيتسجل خروجه فوراً.'), h('p', {}, 'اكتب اسم الحساب للتأكيد:'), h('b', {}, a.name), c), (close) => [go, h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }

  // ---------- plans ----------
  async function plans() {
    mount(shell('#/plans', 'الباقات', loading()));
    const { items } = await api('GET', '/plans'); S.plans = items;
    const lim = (v) => (v === null ? 'غير محدود' : num(v));
    const edit = (p) => {
      const isNew = !p; p = p || { id: '', name: '', nameAr: '', price: 0, currency: 'EGP', period: 'month', features: [], active: true, sort: items.length, limits: { maxWallets: null, maxTxPerMonth: null, maxMembers: null }, durationDays: 30 };
      const id = inp({ value: p.id, dir: 'ltr', disabled: !isNew, placeholder: 'مثال: team' }), ar = inp({ value: p.nameAr }), en = inp({ value: p.name, dir: 'ltr' }), price = inp({ type: 'number', min: 0, step: '0.01', value: p.price }), cur = inp({ value: p.currency, dir: 'ltr' });
      const per = h('select', { class: 'i' }, [['month', 'شهري'], ['year', 'سنوي'], ['once', 'مرة واحدة']].map(([v, t]) => h('option', { value: v }, t))); per.value = p.period;
      const lv = (v) => (v === null ? '' : v), mw = inp({ type: 'number', min: 0, value: lv(p.limits.maxWallets), placeholder: 'غير محدود' }), mt = inp({ type: 'number', min: 0, value: lv(p.limits.maxTxPerMonth), placeholder: 'غير محدود' }), mm = inp({ type: 'number', min: 0, value: lv(p.limits.maxMembers), placeholder: 'غير محدود' });
      const dur = inp({ type: 'number', min: 1, value: p.durationDays });
      const feats = h('textarea', { class: 'i' }, p.features.join('\n')); const act = h('input', { type: 'checkbox', checked: p.active });
      const n = (e) => (e.value === '' ? null : Number(e.value));
      modal(isNew ? 'باقة جديدة' : 'تعديل الباقة', h('div', {}, isNew ? field('المعرّف (حروف إنجليزية صغيرة)', id) : null, field('الاسم بالعربي', ar), field('الاسم بالإنجليزي', en), field('السعر', price), field('العملة', cur), field('الفترة', per), field('مدة الاشتراك بالأيام', dur),
        h('div', { class: 'row2' }, field('أقصى عدد محافظ', mw), field('أقصى معاملات في الشهر', mt)), field('أقصى عدد أعضاء', mm), h('p', { class: 'muted small' }, 'اترك الحد فاضي = غير محدود.'),
        field('المميزات (سطر لكل ميزة)', feats), h('label', { class: 'switch' }, h('span', {}, 'الباقة مفعّلة وتظهر في التطبيق'), act)), (close) => [
        h('button', { class: 'btn green', onclick: async () => {
          const body = { name: en.value, nameAr: ar.value, price: Number(price.value), currency: cur.value, period: per.value, durationDays: Number(dur.value), limits: { maxWallets: n(mw), maxTxPerMonth: n(mt), maxMembers: n(mm) }, features: feats.value.split('\n').map((x) => x.trim()).filter(Boolean), active: act.checked };
          const r = await run(() => isNew ? api('POST', '/plans', { id: id.value, ...body }) : api('PATCH', '/plans/' + p.id, body), 'تم الحفظ'); if (r) { close(); plans(); }
        } }, 'حفظ'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
    };
    const del = async (p) => { if (confirm(`حذف باقة "${p.nameAr}"؟`)) { const r = await run(() => api('DELETE', '/plans/' + p.id), 'تم الحذف'); if (r) plans(); } };
    mount(shell('#/plans', 'الباقات', h('div', {},
      isOwner() ? null : h('div', { class: 'note' }, 'تعديل الباقات متاح للمالك فقط.'),
      h('p', { class: 'muted' }, 'التطبيق بيقرا الباقات والأسعار والحدود دي مباشرة من السيرفر.'),
      h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الباقة', 'السعر', 'المدة', 'الحدود', 'المميزات', 'الحالة', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, items.map((p) => h('tr', {}, h('td', {}, h('b', {}, p.nameAr), h('div', { class: 'muted small', dir: 'ltr', style: 'text-align:right' }, p.id)), h('td', {}, money(p.price, p.currency)), h('td', {}, `${num(p.durationDays)} يوم`),
          h('td', { class: 'small' }, `محافظ: ${lim(p.limits.maxWallets)}`, h('br'), `معاملات/شهر: ${lim(p.limits.maxTxPerMonth)}`, h('br'), `أعضاء: ${lim(p.limits.maxMembers)}`),
          h('td', { class: 'small muted' }, p.features.join(' · ')), h('td', {}, badge(p.active ? 'active' : 'suspended', p.active ? 'مفعّلة' : 'متوقفة')),
          h('td', {}, isOwner() ? h('div', { class: 'actions' }, h('button', { class: 'btn ghost sm', onclick: () => edit(p) }, 'تعديل'), p.id === 'free' ? null : h('button', { class: 'btn danger sm', onclick: () => del(p) }, 'حذف')) : null))))))),
    isOwner() ? h('button', { class: 'btn green', onclick: () => edit() }, '＋ باقة جديدة') : null));
  }

  // ---------- discount codes ----------
  async function codes() {
    mount(shell('#/codes', 'أكواد الخصم', loading()));
    const { items } = await api('GET', '/codes');
    const create = () => {
      const code = inp({ dir: 'ltr', placeholder: 'مثال: WELCOME20' }), type = h('select', { class: 'i' }, h('option', { value: 'percent' }, 'نسبة مئوية %'), h('option', { value: 'fixed' }, 'مبلغ ثابت')), value = inp({ type: 'number', min: 0.01, step: '0.01', dir: 'ltr' });
      const max = inp({ type: 'number', min: 1, dir: 'ltr', placeholder: 'غير محدود' }), exp = inp({ type: 'date', dir: 'ltr' }), note = inp({ maxlength: 200 });
      modal('كود خصم جديد', h('div', {}, field('الكود', code), field('النوع', type), field('القيمة', value), field('أقصى عدد استخدامات', max), field('ينتهي في (اختياري)', exp), field('ملاحظة', note)), (close) => [
        h('button', { class: 'btn green', onclick: async () => { const r = await run(() => api('POST', '/codes', { code: code.value, type: type.value, value: Number(value.value), maxUses: max.value ? Number(max.value) : undefined, expiresAt: fromDay(exp.value), note: note.value }), 'تم إنشاء الكود'); if (r) { close(); codes(); } } }, 'إنشاء'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
    };
    const uses = (c) => { run(async () => { const r = await api('GET', `/codes/${c.id}/redemptions`); modal('استخدامات ' + c.code, r.items.length ? h('div', {}, r.items.map((x) => h('div', { class: 'switch' }, h('span', {}, x.accountName || x.accountId), h('span', { class: 'muted small' }, `${num(x.originalPrice)} ← ${num(x.finalPrice)} · ${fmtDate(x.createdAt)}`)))) : h('div', { class: 'muted' }, 'لم يُستخدم بعد'), (close) => [h('button', { class: 'btn ghost', onclick: close }, 'إغلاق')]); }); };
    mount(shell('#/codes', 'أكواد الخصم', h('div', {}, isOwner() ? null : h('div', { class: 'note' }, 'إنشاء الأكواد للمالك فقط.'),
      items.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الكود', 'الخصم', 'الاستخدام', 'ينتهي', 'الحالة', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, items.map((c) => h('tr', {}, h('td', {}, h('b', { dir: 'ltr' }, c.code), c.note ? h('div', { class: 'muted small' }, c.note) : null), h('td', {}, c.type === 'percent' ? `${num(c.value)}٪` : money(c.value)),
          h('td', {}, `${num(c.usedCount)} / ${c.maxUses === null ? '∞' : num(c.maxUses)}`), h('td', { class: 'small muted' }, c.expiresAt ? fmtDate(c.expiresAt) : '—'),
          h('td', {}, badge(c.active && (!c.expiresAt || new Date(c.expiresAt) > new Date()) ? 'active' : 'suspended', c.active ? (c.expiresAt && new Date(c.expiresAt) < new Date() ? 'منتهي' : 'مفعّل') : 'موقوف')),
          h('td', {}, h('div', { class: 'actions' }, h('button', { class: 'btn ghost sm', onclick: () => uses(c) }, 'الاستخدامات'), isOwner() ? [h('button', { class: 'btn ghost sm', onclick: async () => { await run(() => api('PATCH', '/codes/' + c.id, { active: !c.active }), 'تم'); codes(); } }, c.active ? 'إيقاف' : 'تفعيل'),
            h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('حذف الكود؟')) { await run(() => api('DELETE', '/codes/' + c.id), 'تم الحذف'); codes(); } } }, 'حذف')] : null))))))) : h('div', { class: 'card empty' }, 'لا توجد أكواد بعد'),
      isOwner() ? h('div', { style: 'margin-top:14px' }, h('button', { class: 'btn green', onclick: create }, '＋ كود جديد')) : null)));
  }

  // ---------- payments ----------
  const PQ = { q: '', method: '', from: '', to: '' };
  const pqs = () => new URLSearchParams(Object.fromEntries(Object.entries(PQ).filter(([, v]) => v)));
  function recordPayment(done) {
    const search = inp({ placeholder: 'ابحث عن المشترك بالاسم أو الهاتف…' }), pick = h('select', { class: 'i', size: 4 }), amount = inp({ type: 'number', step: '0.01', dir: 'ltr', placeholder: 'المبلغ (سالب = استرداد)' });
    const method = h('select', { class: 'i' }, Object.entries(METHOD).map(([k, t]) => h('option', { value: k }, t))), date = inp({ type: 'date', value: toDay(new Date().toISOString()), max: toDay(new Date().toISOString()) }), note = inp({ placeholder: 'ملاحظة (رقم إيصال، تحويل من…)' });
    let tm; search.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(async () => { const r = await api('GET', '/accounts?limit=8&role=user&q=' + encodeURIComponent(search.value)); pick.replaceChildren(...r.items.map((a) => h('option', { value: a.id }, `${a.name} · ${a.phone || a.email || ''}`))); if (r.items.length) pick.value = r.items[0].id; }, 250); });
    modal('تسجيل دفعة', h('div', {}, h('p', { class: 'muted small' }, 'تسجل مبلغ بدون ما تغيّر باقة المشترك أو تاريخ انتهائه. للتفعيل مع تمديد استخدم زر "تفعيل باقة" في صفحة المشترك.'), field('المشترك', h('div', {}, search, pick)), field('المبلغ', amount), field('الطريقة', method), field('التاريخ', date), field('ملاحظة', note)), (close) => [
      h('button', { class: 'btn green', onclick: async () => {
        if (!pick.value) return toast('اختار المشترك الأول', true);
        const r = await run(() => api('POST', '/payments', { accountId: pick.value, amount: Number(amount.value), method: method.value, note: note.value, date: date.value ? new Date(date.value + 'T12:00:00').toISOString() : undefined }), 'اتسجلت الدفعة');
        if (r) { close(); done(); }
      } }, 'تسجيل'), h('button', { class: 'btn ghost', onclick: close }, 'إلغاء')]);
  }
  async function payments() {
    mount(shell('#/payments', 'المدفوعات', loading()));
    const box = h('div', {});
    const render = async () => {
      box.replaceChildren(loading());
      const { items, count, totals } = await api('GET', '/payments?' + pqs());
      const mm = Math.max(1, ...Object.values(totals.byMethod));
      box.replaceChildren(
        h('div', { class: 'grid stats' }, h('div', { class: 'stat lime' }, h('small', {}, 'إجمالي المدفوعات (حسب الفلتر)'), h('strong', {}, num(Math.round(totals.total)))), h('div', { class: 'stat navy' }, h('small', {}, 'عدد الدفعات'), h('strong', {}, num(count))), h('div', { class: 'stat' }, h('small', {}, 'متوسط الدفعة'), h('strong', {}, num(Math.round(totals.average))))),
        h('div', { class: 'grid two', style: 'margin:14px 0' }, h('div', { class: 'card' }, h('h3', {}, 'حسب طريقة الدفع'), Object.keys(totals.byMethod).length ? Object.entries(totals.byMethod).map(([k, v]) => h('div', { class: 'hbar' }, h('div', { class: 't' }, h('span', {}, METHOD[k] || k), h('b', {}, num(Math.round(v)))), h('div', { class: 'tr' }, h('i', { style: `width:${(Math.abs(v) / mm) * 100}%` })))) : h('div', { class: 'muted' }, 'لا يوجد')),
          h('div', { class: 'card' }, h('h3', {}, 'حسب الشهر'), totals.months.length ? barChart(totals.months, 'total', (r) => r.month.slice(2), (v) => num(Math.round(v))) : h('div', { class: 'muted' }, 'لا يوجد'))),
        items.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['التاريخ', 'الحساب', 'الباقة', 'المبلغ', 'الطريقة', 'ملاحظة', 'بواسطة', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, items.map((p) => h('tr', { class: 'click', onclick: () => (location.hash = '#/accounts/' + p.accountId) }, h('td', { class: 'small' }, fmtDate(p.createdAt)), h('td', {}, p.accountName), h('td', {}, planName(p.planId)), h('td', {}, h('b', { style: p.amount < 0 ? 'color:var(--red)' : '' }, money(p.amount, p.currency))), h('td', {}, METHOD[p.method]), h('td', { class: 'small muted' }, p.note), h('td', { class: 'small muted' }, p.createdBy),
            h('td', {}, isOwner() ? h('button', { class: 'btn ghost sm', onclick: async (e) => { e.stopPropagation(); if (!confirm(`تمسح دفعة ${money(p.amount)} من ${p.accountName}؟ ده بيمسحها من السجل بس ومش بيغيّر اشتراك المشترك.`)) return; if (await run(() => api('DELETE', '/payments/' + p.id), 'اتمسحت الدفعة')) render(); } }, 'مسح') : null)))))) : h('div', { class: 'card empty' }, 'لا توجد مدفوعات مطابقة'));
    };
    let tm; const q = h('input', { class: 'i search', placeholder: 'ابحث بالاسم أو الملاحظة…' }); q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { PQ.q = q.value; render(); }, 300); });
    const method = h('select', { class: 'i', onchange: () => { PQ.method = method.value; render(); } }, h('option', { value: '' }, 'كل الطرق'), Object.entries(METHOD).map(([k, t]) => h('option', { value: k }, t)));
    const from = inp({ type: 'date', title: 'من', onchange: () => { PQ.from = from.value; render(); } }), to = inp({ type: 'date', title: 'إلى', onchange: () => { PQ.to = to.value; render(); } });
    mount(shell('#/payments', 'المدفوعات', h('div', {}, h('div', { class: 'tools' }, q, method, h('span', { class: 'muted small' }, 'من'), from, h('span', { class: 'muted small' }, 'إلى'), to), box), h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', onclick: () => run(() => download('/payments/export.csv?' + pqs(), 'masary-payments.csv'), 'تم تصدير الدفعات') }, 'تصدير CSV'),
      h('button', { class: 'btn green', onclick: () => recordPayment(render) }, '＋ تسجيل دفعة'))));
    render();
  }

  // ---------- settings ----------
  const FLAGS = { allow_registration: 'السماح بتسجيل حسابات جديدة', maintenance_mode: 'وضع الصيانة (يمنع المستخدمين من الدخول)', allow_self_upgrade: 'السماح للمستخدم بتفعيل الباقة المدفوعة بنفسه (بدون دفع، لا تفعّله)', enable_budgets: 'الميزانيات', enable_reports: 'التقارير', enable_export: 'تصدير البيانات', enable_wallets: 'المحافظ', enable_dark_mode: 'الوضع الداكن' };
  const TXT = { app_name: 'اسم التطبيق (عربي)', app_name_en: 'اسم التطبيق (إنجليزي)', welcome_title: 'عنوان شاشة الترحيب', welcome_subtitle: 'وصف شاشة الترحيب', about: 'عن التطبيق', support_phone: 'هاتف الدعم', support_whatsapp: 'واتساب الدعم (رقم أو رابط wa.me، سيبه فاضي لإخفاء الزرار)', support_telegram: 'تليجرام الدعم (يوزر أو رابط t.me، سيبه فاضي لإخفاء الزرار)', support_email: 'إيميل الدعم', terms_url: 'رابط الشروط', privacy_url: 'رابط الخصوصية', suspended_message: 'رسالة الحساب الموقوف', expired_message: 'رسالة انتهاء الاشتراك', maintenance_message: 'رسالة الصيانة' };
  const COL = { primary: 'الأساسي (الكحلي)', accent: 'التمييز (الأخضر)', accent2: 'تمييز ثانوي', background: 'الخلفية', muted: 'النص الثانوي' };
  let settingsTab = 'content';
  async function settings() {
    mount(shell('#/settings', 'إعدادات التطبيق', loading()));
    const s = await api('GET', '/settings'); const ro = !isOwner();
    const saveBtn = (group, collect) => ro ? null : h('button', { class: 'btn green', onclick: () => run(() => api('PUT', '/settings/' + group, { value: collect() }), 'تم الحفظ، التطبيق هيستلمه عند الفتح الجاي') }, 'حفظ');
    const panes = {
      content: () => { const ins = {}; return h('div', { class: 'card' }, Object.entries(TXT).map(([k, l]) => { ins[k] = (['about', 'welcome_subtitle', 'suspended_message', 'expired_message', 'maintenance_message'].includes(k) ? h('textarea', { class: 'i', disabled: ro }, s.content[k] || '') : inp({ value: s.content[k] || '', disabled: ro, dir: k.includes('url') || k.includes('email') || k.includes('phone') ? 'ltr' : null })); return field(l, ins[k]); }), saveBtn('content', () => Object.fromEntries(Object.entries(ins).map(([k, e]) => [k, e.value])))); },
      announcement: () => { const a = s.announcement; const on = h('input', { type: 'checkbox', checked: a.enabled, disabled: ro }), text = inp({ value: a.text, maxlength: 200, disabled: ro, placeholder: 'مثال: خصم ٢٠٪ على الباقة السنوية لحد آخر الشهر' }), link = inp({ value: a.link, dir: 'ltr', disabled: ro, placeholder: 'https://… (اختياري)' });
        const style = h('select', { class: 'i', disabled: ro }, [['info', 'أزرق (معلومة)'], ['success', 'أخضر (خبر كويس)'], ['warning', 'أصفر (تنبيه)']].map(([v, t]) => h('option', { value: v }, t))); style.value = a.style;
        const prev = h('div', { class: 'announce b-' + a.style }); const paint = () => { prev.className = 'announce b-' + style.value; prev.textContent = text.value || 'معاينة شريط الإعلان'; }; text.addEventListener('input', paint); style.addEventListener('change', paint); paint();
        return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'سطر بيظهر أعلى الشاشة الرئيسية في التطبيق لكل المستخدمين.'), h('label', { class: 'switch' }, h('span', {}, 'إظهار شريط الإعلان'), on), field('النص', text), field('رابط (اختياري)', link), field('اللون', style), h('h3', {}, 'معاينة'), prev, h('div', { style: 'margin-top:14px' }, saveBtn('announcement', () => ({ enabled: on.checked, text: text.value, link: link.value, style: style.value })))); },
      billing: () => { const b = s.billing; const grace = inp({ type: 'number', min: 0, value: b.grace_days, disabled: ro }), warn = inp({ type: 'number', min: 0, value: b.expiry_warning_days, disabled: ro }), ton = h('input', { type: 'checkbox', checked: b.trial_enabled, disabled: ro }), tdays = inp({ type: 'number', min: 1, value: b.trial_days, disabled: ro });
        return h('div', { class: 'card' }, h('h3', {}, 'الفترة التجريبية'), h('p', { class: 'muted small' }, 'الحسابات الجديدة بتاخد الباقة دي مجاناً لفترة محددة، وبعدها بترجع للباقة المجانية.'), h('label', { class: 'switch' }, h('span', {}, 'تفعيل الفترة التجريبية للحسابات الجديدة'), ton), field('مدة التجربة بالأيام', tdays),
          (() => { const pl = h('select', { class: 'i', disabled: ro }, S.plans.filter((p) => p.id !== 'free').map((p) => h('option', { value: p.id }, p.nameAr))); pl.value = b.trial_plan_id; billingPlan = pl; return field('الباقة اللي بتتفعل في التجربة', pl); })(),
          h('h3', { style: 'margin-top:18px' }, 'انتهاء الاشتراك'), field('مهلة السماح بعد الانتهاء (أيام) قبل الإيقاف التلقائي', grace), field('التنبيه قبل الانتهاء بكام يوم', warn),
          saveBtn('billing', () => ({ grace_days: Number(grace.value), expiry_warning_days: Number(warn.value), trial_enabled: ton.checked, trial_days: Number(tdays.value), trial_plan_id: billingPlan.value }))); },
      flags: () => { const ins = {}; return h('div', { class: 'card' }, Object.entries(FLAGS).map(([k, l]) => { ins[k] = h('input', { type: 'checkbox', checked: s.flags[k], disabled: ro }); return h('label', { class: 'switch' }, h('span', {}, l), ins[k]); }), h('div', { style: 'margin-top:14px' }, saveBtn('flags', () => Object.fromEntries(Object.entries(ins).map(([k, e]) => [k, e.checked]))))); },
      theme: () => { const ins = {}; const sw = h('div', { class: 'swatch' }); const paint = () => sw.replaceChildren(...Object.values(ins).map((e) => h('i', { style: 'background:' + e.value })));
        const card = h('div', { class: 'card' }, Object.entries(COL).map(([k, l]) => { const c = h('input', { type: 'color', value: s.theme[k], disabled: ro, oninput: paint }); ins[k] = c; return h('div', { class: 'color-row' }, c, h('span', {}, l), h('code', { class: 'muted' }, s.theme[k])); }), sw, h('div', { style: 'margin-top:14px' }, saveBtn('theme', () => Object.fromEntries(Object.entries(ins).map(([k, e]) => [k, e.value]))))); paint(); return card; },
      update: () => { const u = s.update; const l = inp({ type: 'number', value: u.latest_version_code, disabled: ro }), m = inp({ type: 'number', value: u.min_version_code, disabled: ro }), url = inp({ value: u.update_url, dir: 'ltr', placeholder: 'https://…/masary.apk', disabled: ro }), msg = inp({ value: u.update_message, disabled: ro });
        return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'أي نسخة من التطبيق رقمها أقل من "أقل إصدار مسموح" هتتطلب تحديث إجباري.'), field('آخر إصدار متاح (versionCode)', l), field('أقل إصدار مسموح (versionCode)', m), field('رابط التحديث', url), field('رسالة التحديث', msg),
          saveBtn('update', () => ({ latest_version_code: Number(l.value), min_version_code: Number(m.value), update_url: url.value, update_message: msg.value }))); },
    };
    let billingPlan;
    const tabs = h('div', { class: 'tabs' }); const body = h('div', {});
    const draw = () => { tabs.replaceChildren(...[['content', 'النصوص والمحتوى'], ['announcement', 'شريط الإعلان'], ['billing', 'الاشتراكات والتجربة'], ['flags', 'المميزات'], ['theme', 'الألوان'], ['update', 'الإصدارات والتحديث']].map(([k, t]) => h('button', { class: settingsTab === k ? 'on' : '', onclick: () => { settingsTab = k; draw(); } }, t))); body.replaceChildren(panes[settingsTab]()); };
    draw();
    mount(shell('#/settings', 'إعدادات التطبيق', h('div', {}, ro ? h('div', { class: 'note' }, 'تعديل الإعدادات متاح للمالك فقط.') : null, tabs, body)));
  }

  // ---------- broadcast ----------
  async function broadcast() {
    mount(shell('#/broadcast', 'الإشعارات', loading()));
    const { items } = await api('GET', '/notices');
    const title = inp({ maxlength: 80 }), text = h('textarea', { class: 'i', maxlength: 600 }), level = h('select', { class: 'i' }, [['info', 'معلومة'], ['success', 'خبر كويس'], ['warning', 'تنبيه']].map(([v, t]) => h('option', { value: v }, t)));
    const exp = inp({ type: 'datetime-local', dir: 'ltr' }), when = inp({ type: 'datetime-local', dir: 'ltr' });
    const tt = h('select', { class: 'i' }, [['all', 'كل الحسابات'], ['plan', 'مجموعة باقة'], ['account', 'حساب واحد'], ['suspended', 'الحسابات الموقوفة فقط']].map(([v, t]) => h('option', { value: v }, t)));
    const planSel = h('select', { class: 'i' }, S.plans.map((p) => h('option', { value: p.id }, p.nameAr))), accQ = inp({ placeholder: 'ابحث بالاسم أو الهاتف…' }), accSel = h('select', { class: 'i' });
    const planBox = field('الباقة', planSel), accBox = h('div', {}, field('الحساب', accQ), accSel);
    const syncTarget = () => { planBox.classList.toggle('hidden', tt.value !== 'plan'); accBox.classList.toggle('hidden', tt.value !== 'account'); }; tt.addEventListener('change', syncTarget); syncTarget();
    let tm; accQ.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(async () => { const r = await api('GET', '/accounts?limit=8&q=' + encodeURIComponent(accQ.value)); accSel.replaceChildren(...r.items.map((a) => h('option', { value: a.id }, `${a.name} · ${a.phone || a.email}`))); }, 300); });
    const readers = (n) => run(async () => { const r = await api('GET', `/notices/${n.id}/reads`); modal('اللي قرأوا: ' + n.title, r.items.length ? h('div', {}, r.items.map((x) => h('div', { class: 'switch' }, h('span', {}, x.name || x.accountId), h('span', { class: 'muted small' }, new Date(x.readAt).toLocaleString('ar-EG'))))) : h('div', { class: 'muted' }, 'لسه محدش قرأه'), (close) => [h('button', { class: 'btn ghost', onclick: close }, 'إغلاق')]); });
    const TT = { all: 'الكل', plan: 'باقة', account: 'حساب', suspended: 'الموقوفين' };
    mount(shell('#/broadcast', 'الإشعارات', h('div', { class: 'grid two' },
      h('div', { class: 'card' }, h('h3', {}, 'إرسال إشعار'), h('p', { class: 'muted small' }, 'بيظهر جوه التطبيق عند الفتح الجاي للحسابات المستهدفة.'), field('العنوان', title), field('الرسالة', text), field('النوع', level), field('المستهدفين', tt), planBox, accBox, field('وقت الإرسال (اتركه فاضي = دلوقتي)', when), field('ينتهي في (اختياري)', exp),
        h('button', { class: 'btn green', onclick: async () => {
          const b = { title: title.value, body: text.value, level: level.value, targetType: tt.value, expiresAt: exp.value ? new Date(exp.value).toISOString() : undefined, sendAt: when.value ? new Date(when.value).toISOString() : undefined };
          if (tt.value === 'plan') b.targetValue = planSel.value; if (tt.value === 'account') b.targetValue = accSel.value;
          const r = await run(() => api('POST', '/notices', b), b.sendAt ? 'تم الجدولة' : 'تم الإرسال'); if (r) broadcast(); } }, 'إرسال')),
      h('div', { class: 'card' }, h('h3', {}, 'سجل الإشعارات'), items.length ? items.map((n) => h('div', { class: 'switch', style: 'align-items:flex-start;gap:10px' },
        h('div', {}, h('b', {}, n.title), ' ', badge(n.level, { info: 'معلومة', warning: 'تنبيه', success: 'خبر كويس' }[n.level]), ' ', n.scheduled ? badge('warning', 'مجدول ' + new Date(n.sendAt).toLocaleString('ar-EG')) : null, h('div', { class: 'small' }, n.body),
          h('div', { class: 'muted small' }, `${fmtDate(n.createdAt)} · ${n.createdBy} · المستهدفين: ${TT[n.targetType]}${n.targetLabel ? ' (' + n.targetLabel + ')' : ''} · قرأه ${num(n.readCount)} من ${num(n.recipients)}`)),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost sm', onclick: () => readers(n) }, 'مين قرأ'), h('button', { class: 'btn ghost sm', onclick: async () => { await run(() => api('PATCH', '/notices/' + n.id, { active: !n.active }), n.active ? 'تم الإيقاف' : 'تم التفعيل'); broadcast(); } }, n.active ? 'إيقاف' : 'تفعيل'),
          h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('حذف الإشعار؟')) { await run(() => api('DELETE', '/notices/' + n.id), 'تم الحذف'); broadcast(); } } }, 'حذف')))) : h('div', { class: 'empty' }, 'لا توجد إشعارات')))));
  }

  // ---------- audit ----------
  let auditPage = 1;
    const AQ = { action: '', actor: '', q: '', from: '', to: '' };
  const aqs = (x = {}) => new URLSearchParams({ ...Object.fromEntries(Object.entries(AQ).filter(([, v]) => v)), ...x });
  const GROUPS = [['', 'كل العمليات'], ['account', 'الحسابات'], ['payment', 'المدفوعات'], ['plan', 'الباقات'], ['code', 'أكواد الخصم'], ['settings', 'الإعدادات'], ['notice', 'الإشعارات'], ['login', 'تسجيل الدخول'], ['accounts.export', 'التصدير'], ['backup', 'النسخ الاحتياطي']];
  const fv = (v) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  function auditDetail(r) {
    const d = r.detail || {}, b = d.before || null, a = d.after || null;
    const skip = new Set(['ip', 'before', 'after']);
    const rows = [];
    if (b) for (const k of Object.keys(b)) rows.push(h('div', { class: 'diff' }, h('b', {}, k + ': '), h('span', { class: 'old' }, fv(b[k])), ' ← ', h('span', { class: 'new' }, fv(a ? a[k] : d[k]))));
    const rest = Object.entries(d).filter(([k]) => !skip.has(k) && !(b && k in b)).map(([k, v]) => `${k}: ${fv(v)}`).join(' · ');
    return h('div', {}, rows, rest ? h('div', { class: 'muted' }, rest) : (rows.length ? null : r.target || ''));
  }
  async function audit() {
    mount(shell('#/audit', 'سجل العمليات', loading()));
    const d = await api('GET', '/audit?' + aqs({ limit: 30, page: auditPage })); const pages = Math.max(1, Math.ceil(d.total / d.limit));
    const sel = (key, opts) => h('select', { class: 'i', onchange: (e) => { AQ[key] = e.target.value; auditPage = 1; audit(); } }, opts.map(([v, t]) => h('option', { value: v, selected: AQ[key] === v }, t)));
    const q = h('input', { class: 'i search', placeholder: 'ابحث في التفاصيل أو الاسم…', value: AQ.q }); q.addEventListener('change', () => { AQ.q = q.value; auditPage = 1; audit(); });
    const from = inp({ type: 'date', value: AQ.from, onchange: (e) => { AQ.from = e.target.value; auditPage = 1; audit(); } }), to = inp({ type: 'date', value: AQ.to, onchange: (e) => { AQ.to = e.target.value; auditPage = 1; audit(); } });
    mount(shell('#/audit', 'سجل العمليات', h('div', {}, h('div', { class: 'tools' }, q, sel('action', GROUPS), sel('actor', [['', 'كل المنفذين'], ...d.actors.map((x) => [x.id, x.name])]), h('span', { class: 'muted small' }, 'من'), from, h('span', { class: 'muted small' }, 'إلى'), to),
      h('div', { class: 'muted small', style: 'margin:8px 0' }, `${num(d.total)} عملية`),
      h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الوقت', 'بواسطة', 'العملية', 'التفاصيل (قبل ← بعد)'].map((t) => h('th', {}, t)))),
        h('tbody', {}, d.items.map((r) => h('tr', {}, h('td', { class: 'small muted', style: 'white-space:nowrap' }, new Date(r.ts).toLocaleString('ar-EG')), h('td', {}, r.actorName), h('td', {}, AR[r.action] || r.action), h('td', { class: 'small', style: 'max-width:420px;overflow-wrap:anywhere' }, auditDetail(r)))))),
      ), h('div', { class: 'pager' }, h('button', { class: 'btn ghost sm', disabled: auditPage <= 1, onclick: () => { auditPage--; audit(); } }, 'السابق'), h('span', { class: 'muted' }, `${auditPage} / ${pages}`), h('button', { class: 'btn ghost sm', disabled: auditPage >= pages, onclick: () => { auditPage++; audit(); } }, 'التالي'))),
      isOwner() ? h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: () => run(() => download('/audit/export.csv?' + aqs(), 'masary-audit.csv'), 'تم تصدير السجل') }, 'تصدير CSV')) : null));
  }

  // ---------- team & permissions ----------
  async function team() {
    mount(shell('#/team', 'الفريق والصلاحيات', loading()));
    const [o, a] = await Promise.all([api('GET', '/accounts?role=owner&limit=5'), api('GET', '/accounts?role=admin&limit=100')]);
    const rows = [...o.items, ...a.items];
    const can = (t, own, adm) => h('tr', {}, h('td', {}, t), h('td', {}, own ? '✔' : '—'), h('td', {}, adm ? '✔' : '—'));
    mount(shell('#/team', 'الفريق والصلاحيات', h('div', {},
      h('div', { class: 'card' }, h('h3', {}, 'فريق الإدارة'), h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الاسم', 'الهاتف / الإيميل', 'الدور', 'الحالة', 'آخر نشاط', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, rows.map((m) => h('tr', {}, h('td', {}, h('span', { class: 'avatar' }, [...m.name][0]), m.name), h('td', { dir: 'ltr', style: 'text-align:right' }, m.phone || m.email || '—'), h('td', {}, badge(m.role, AR[m.role])), h('td', {}, badge(m.status, AR[m.status])), h('td', { class: 'muted small' }, ago(m.lastActiveAt)),
          h('td', {}, m.role === 'admin' && isOwner() ? h('div', { class: 'row-actions', style: 'margin:0' },
            h('button', { class: 'btn ghost sm', onclick: () => (location.hash = '#/accounts/' + m.id) }, 'فتح'),
            h('button', { class: 'btn ghost sm', onclick: async () => { if (!confirm(`تنزّل ${m.name} لمستخدم عادي؟ هيفقد الدخول للوحة.`)) return; if (await run(() => api('PATCH', '/accounts/' + m.id, { role: 'user' }), 'اتنزّل لمستخدم')) team(); } }, 'سحب الإدارة')) : null)))))),
        isOwner() ? h('div', { class: 'row-actions' }, h('button', { class: 'btn green', onclick: addAccount }, '＋ إضافة مدير')) : h('p', { class: 'muted small' }, 'إدارة الفريق للمالك فقط.')),
      h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'مين يقدر يعمل إيه'), h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الصلاحية', 'المالك', 'المدير'].map((t) => h('th', {}, t)))), h('tbody', {},
        can('عرض المشتركين والمدفوعات والسجل', 1, 1), can('تفعيل باقة، تمديد، إيقاف، تصفير كلمة سر، حذف (مستخدمين عاديين)', 1, 1), can('تسجيل دفعات وإجراءات جماعية', 1, 1), can('إرسال الإشعارات', 1, 1),
        can('تعديل الباقات والأسعار والأكواد', 1, 0), can('إعدادات التطبيق والتخصيص والصيانة', 1, 0), can('إضافة مديرين أو سحب الإدارة', 1, 0), can('مسح دفعة من السجل', 1, 0), can('تصدير السجل والنسخة الاحتياطية', 1, 0))))),
      isOwner() ? h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'نسخة احتياطية'), h('p', { class: 'muted small' }, 'ملف JSON فيه الحسابات (بدون كلمات السر) والباقات والإعدادات والأكواد والمدفوعات والإشعارات. خدها بشكل دوري.'), h('button', { class: 'btn', onclick: () => run(() => download('/backup.json', 'masary-backup.json'), 'تم تنزيل النسخة الاحتياطية') }, 'تنزيل نسخة احتياطية')) : null)));
  }

  // ---------- router ----------
  // ================= تخصيص التطبيق: editor lists + live preview =================
  const CUS = { reg: null, ui: null, saved: null, tab: 'sel', sel: null, screen: 'home', pick: true, dark: false, q: '', group: '', ready: false, frame: null };
  const emptyUi = () => ({ colors: {}, colorsDark: {}, strings: {}, icons: {}, nav: {}, assets: {}, styles: {} });
  const cleanUi = (u) => { const o = emptyUi(); for (const k of Object.keys(o)) o[k] = { ...(u?.[k] || {}) }; return o; };
  const rgbHex = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); if (!m || (m[4] !== undefined && Number(m[4]) === 0)) return ''; return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  const dirtyCount = () => ['colors', 'colorsDark', 'strings', 'icons', 'nav', 'assets', 'styles'].reduce((n, k) => n + Object.keys(CUS.ui[k]).length, 0);
  const uiSig = () => JSON.stringify(CUS.ui);
  function pushUi() { CUS.frame?.contentWindow?.postMessage({ src: 'masary-panel', type: 'ui', ui: CUS.ui }, '*'); const b = document.getElementById('cus-count'); if (b) b.textContent = dirtyCount() + ' تعديل' + (uiSig() !== CUS.saved ? ' (لم يُحفظ)' : ' (محفوظ)'); }
  const svgOf = (ic, c) => { const spec = CUS.ui.icons[ic.k]; const w = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c || 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="26" height="26">${inner}</svg>`;
    const pick = (k) => { const r = CUS.reg.icons.find((x) => x.k === k); return r ? (r.kind === 'path' ? w(`<path d="${r.d}"/>`) : w(r.svg)) : ''; };
    if (spec?.url) return `<img src="${spec.url}" width="26" height="26" style="object-fit:contain">`;
    if (spec?.use) return pick(spec.use) || pick(ic.k);
    if (spec?.svg) return w(spec.svg);
    if (spec?.d) return w(`<path d="${spec.d.replace(/"/g, '')}"/>`);
    return pick(ic.k); };
  function iconEl(ic, size) { const s = h('span', { class: 'cus-ic' }); s.innerHTML = svgOf(ic); return s; }
  async function uploadImage(file) {
    if (!file) return null;
    if (file.size > 700e3) { toast('الصورة أكبر من 700 كيلوبايت، صغّرها الأول', true); return null; }
    const data = await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1]); f.onerror = rej; f.readAsDataURL(file); });
    const r = await run(() => api('POST', '/assets', { name: file.name.slice(0, 70), mime: file.type, data }), 'تم رفع الصورة');
    return r?.asset?.url || null;
  }
  const pickFile = (accept, cb) => { const i = h('input', { type: 'file', accept }); i.onchange = async () => { const u = await uploadImage(i.files[0]); if (u) cb(u); }; i.click(); };

  function setString(key, val) { if (val === '' || val === key) delete CUS.ui.strings[key]; else CUS.ui.strings[key] = val; pushUi(); }
  const strInfo = (key) => CUS.reg.strings.find((s) => s.k === key || s.k === '~' + key);

  function selectionCard() {
    const s = CUS.sel;
    if (!s) return h('div', { class: 'card cus-hint' }, h('b', {}, 'اضغط على أي عنصر في شاشة التطبيق (يمين) عشان تعدّله'), h('p', { class: 'muted small' }, 'نص، أيقونة، صورة، لون أو زر في الشريط السفلي. بيظهر هنا محرره على طول.'));
    if (s.type === 'text') {
      const cur = CUS.ui.strings[s.key] ?? s.key, info = strInfo(s.key);
      const ta = s.key.length > 40 ? h('textarea', { class: 'i', rows: 3 }, cur) : inp({ value: cur });
      ta.oninput = () => setString(s.key, ta.value);
      return h('div', { class: 'card cus-sel' }, h('h3', {}, 'نص محدد'), h('p', { class: 'muted small' }, 'الأصل: ', h('b', {}, s.key), info ? ' · ' + info.g : ''), ta,
        h('div', { class: 'row-actions' }, h('button', { class: 'btn ghost sm', onclick: () => { setString(s.key, ''); paintEditor(); } }, 'رجوع للأصل')),
        /\d/.test(s.key) ? h('p', { class: 'muted small' }, 'النص ده فيه أرقام، لو بيتغير من مكان لمكان (زي الأرصدة) التعديل مش هيمسكه.') : null);
    }
    if (s.type === 'icon' || s.type === 'nav') { const k = s.type === 'nav' ? 'nav:' + s.key : s.key; return h('div', { class: 'card cus-sel' }, h('h3', {}, s.type === 'nav' ? 'زر في الشريط السفلي' : 'أيقونة محددة'), h('p', { class: 'muted small' }, 'المفتاح: ', h('code', {}, k)), h('button', { class: 'btn sm', onclick: () => { CUS.tab = s.type === 'nav' ? 'nav' : 'icons'; CUS.focus = s.key; paintEditor(); } }, 'افتح المحرر')); }
    if (s.type === 'image') return h('div', { class: 'card cus-sel' }, h('h3', {}, 'صورة محددة'), h('p', { class: 'muted small' }, (CUS.reg.images.find((i) => i.k === s.key)?.label) || s.key), h('button', { class: 'btn sm', onclick: () => { CUS.tab = 'images'; paintEditor(); } }, 'غيّر الصورة'));
    return h('div', { class: 'card cus-sel' }, h('h3', {}, 'عنصر مش نص ولا أيقونة'), h('p', { class: 'muted small' }, 'لون الخلفية: ' + (rgbHex(s.bg) || '—') + ' · لون النص: ' + (rgbHex(s.color) || '—')), h('button', { class: 'btn sm', onclick: () => { CUS.tab = 'colors'; paintEditor(); } }, 'افتح الألوان'));
  }

  function colorRows(map, list, base) {
    return list.map((c) => { const cur = map[c.k] || c.def, hex = inp({ value: cur.toUpperCase(), maxlength: 9, class: 'i hex' }), pick = h('input', { type: 'color', value: cur.slice(0, 7) });
      const set = (v) => { if (/^#[0-9a-fA-F]{6}$/.test(v)) { if (v.toLowerCase() === c.def.toLowerCase()) delete map[c.k]; else map[c.k] = v; hex.value = v.toUpperCase(); pick.value = v; pushUi(); } };
      pick.oninput = () => set(pick.value); hex.onchange = () => set(hex.value);
      return h('div', { class: 'cus-row' + (CUS.hl === base + c.k ? ' hl' : '') }, pick, h('div', { class: 'grow' }, h('b', {}, c.label || c.k), h('code', {}, c.k)), hex, h('button', { class: 'btn ghost sm', title: 'رجوع للأصل', onclick: () => { delete map[c.k]; pushUi(); paintEditor(); } }, '↺')); });
  }

  function tabImages() {
    return h('div', { class: 'cus-list' }, h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'أيقونة التطبيق على شاشة الهاتف نفسها مدمجة في ملف التطبيق، وبتتغير بنسخة APK جديدة مش من هنا. الصور تحت بتتغير فوراً جوه التطبيق.')),
      CUS.reg.images.map((im) => { const url = CUS.ui.assets[im.k], src = url || '/preview/' + im.src;
        return h('div', { class: 'card cus-img' }, h('img', { src, alt: im.label }), h('div', { class: 'grow' }, h('b', {}, im.label), h('code', {}, im.k), h('p', { class: 'muted small' }, url ? 'صورة مرفوعة' : 'الصورة الأصلية', ` · الأفضل ${im.w}×${im.h} بكسل (PNG بخلفية شفافة)`)),
          h('button', { class: 'btn sm', disabled: !isOwner(), onclick: () => pickFile('image/png,image/jpeg,image/webp', (u) => { CUS.ui.assets[im.k] = u; pushUi(); paintEditor(); }) }, 'رفع صورة'),
          url ? h('button', { class: 'btn ghost sm', onclick: () => { delete CUS.ui.assets[im.k]; pushUi(); paintEditor(); } }, 'رجوع للأصل') : null); }));
  }
  function tabColors() {
    return h('div', { class: 'cus-list' }, h('div', { class: 'card' }, h('h3', {}, 'ألوان الوضع الفاتح'), colorRows(CUS.ui.colors, CUS.reg.colors, 'c:')), h('div', { class: 'card' }, h('h3', {}, 'ألوان الوضع الداكن'), h('p', { class: 'muted small' }, 'بتتطبق فقط لما المستخدم يفعّل الوضع الداكن.'), colorRows(CUS.ui.colorsDark, CUS.reg.colorsDark.map((c) => ({ ...c, label: (CUS.reg.colors.find((x) => x.k === c.k) || {}).label })), 'd:')));
  }
  function tabStrings() {
    const groups = [...new Set(CUS.reg.strings.map((s) => s.g))];
    const q = CUS.q.trim(), g = CUS.group;
    let rows = CUS.reg.strings.filter((s) => (q ? (s.k + ' ' + (CUS.ui.strings[s.k] || '')).includes(q) : (!g || s.g === g)));
    const total = rows.length; rows = rows.slice(0, 120);
    const search = inp({ value: CUS.q, placeholder: 'ابحث في كل النصوص…' }); search.onchange = () => { CUS.q = search.value; paintEditor(); };
    const sel = h('select', { class: 'i' }, h('option', { value: '' }, 'كل الشاشات'), groups.map((x) => h('option', { value: x }, x + ' (' + CUS.reg.strings.filter((s) => s.g === x).length + ')'))); sel.value = g; sel.onchange = () => { CUS.group = sel.value; CUS.q = ''; paintEditor(); };
    return h('div', { class: 'cus-list' }, h('div', { class: 'card cus-tools' }, sel, search, h('span', { class: 'muted small' }, total + ' نص' + (total > 120 ? ' (أول 120)' : ''))),
      rows.map((s) => { const real = s.k.replace(/^~/, ''), part = s.k.startsWith('~'), cur = CUS.ui.strings[s.k] ?? real, i = inp({ value: cur });
        i.oninput = () => setString(s.k, i.value);
        return h('div', { class: 'cus-row str' + (CUS.hl === 's:' + s.k ? ' hl' : ''), id: 'srow-' + (CUS.reg.strings.indexOf(s)) }, h('div', { class: 'grow' }, h('div', { class: 'orig' }, real, part ? h('span', { class: 'tag' }, 'جزء من جملة') : null, h('span', { class: 'tag g' }, s.g)), i),
          h('button', { class: 'btn ghost sm', title: 'رجوع للأصل', onclick: () => { delete CUS.ui.strings[s.k]; pushUi(); i.value = real; } }, '↺')); }));
  }
  // ---- element shapes (ui.styles) ----
  const STYLE_ROWS = [
    ['الأزرار', [
      ['btnRadius', 'تدوير زوايا الزر', 'num', 0, 40, 1, 'px', 16], ['btnHeight', 'ارتفاع الزر (أدنى)', 'num', 32, 72, 1, 'px', 44], ['btnFont', 'حجم خط الزر', 'num', 10, 22, 1, 'px', 13],
      ['btnWeight', 'سُمك خط الزر', 'enum', [400, 500, 600, 700, 800], 500],
      ['btnPrimaryBg', 'لون الزر الأساسي', 'color', '#0B2D5B'], ['btnPrimaryText', 'لون نص الزر الأساسي', 'color', '#FFFFFF'],
      ['btnSecondaryBg', 'لون الزر الثانوي', 'color', '#FFFFFF'], ['btnSecondaryText', 'لون نص الزر الثانوي', 'color', '#0B2D5B'], ['btnSecondaryBorder', 'لون حدود الزر الثانوي', 'color', '#E6EAF0'],
      ['fabRadius', 'تدوير زر الإضافة العائم', 'num', 0, 40, 1, 'px', 18]]],
    ['الكروت', [
      ['cardRadius', 'تدوير زوايا الكروت', 'num', 0, 40, 1, 'px', 18], ['cardShadow', 'ظل الكروت', 'enum', ['none', 'soft', 'medium', 'strong'], 'none', { none: 'بدون', soft: 'خفيف', medium: 'متوسط', strong: 'قوي' }],
      ['cardBorder', 'سُمك حدود الكروت', 'num', 0, 3, 1, 'px', 1], ['balRadius', 'تدوير كارت الرصيد', 'num', 0, 40, 1, 'px', 24], ['tileRadius', 'تدوير المربعات السريعة', 'num', 0, 30, 1, 'px', 18]]],
    ['المسافات والحقول', [
      ['space', 'مقياس المسافات', 'num', 0.6, 1.6, 0.05, '×', 1], ['inputRadius', 'تدوير حقول الإدخال', 'num', 0, 30, 1, 'px', 12], ['inputHeight', 'ارتفاع حقل الإدخال (أدنى)', 'num', 36, 64, 1, 'px', 42],
      ['sheetRadius', 'تدوير النوافذ السفلية', 'num', 0, 40, 1, 'px', 24]]],
    ['الدوائر والعناصر', [
      ['iconCircle', 'قطر دائرة الأيقونة في القوائم (حول التطبيق والدعم)', 'num', 28, 72, 1, 'px', 40], ['supportCircle', 'قطر زراير واتساب وتيليجرام (غير مستخدم من إصدار 2.9.4، الأزرار بقت بإعدادات الأزرار)', 'num', 32, 80, 1, 'px', 46],
      ['socCircle', 'قطر دوائر الدخول الاجتماعي (شاشة الدخول)', 'num', 36, 80, 1, 'px', 52],
      ['chipRadius', 'تدوير الأقسام والحبوب (chips)', 'num', 0, 30, 1, 'px', 20], ['navHeight', 'ارتفاع الشريط السفلي', 'num', 48, 90, 1, 'px', 64]]],
    ['الخطوط', [
      ['fontSize', 'حجم الخط الأساسي', 'num', 11, 18, 1, 'px', 13], ['titleSize', 'حجم عناوين الشاشات', 'num', 14, 28, 1, 'px', 20],
      ['fontFamily', 'نوع الخط', 'enum', ['', 'cairo', 'tajawal', 'almarai', 'rubik', 'kufi', 'messiri', 'changa', 'amiri', 'readex'], '', { '': 'اختيار المستخدم (الأصلي)', cairo: 'Cairo', tajawal: 'Tajawal', almarai: 'Almarai', rubik: 'Rubik', kufi: 'Kufi', messiri: 'Messiri', changa: 'Changa', amiri: 'Amiri', readex: 'Readex' }]]]
  ];
  function tabStyles() {
    const S = CUS.ui.styles;
    const setv = (k, v) => { if (v === undefined || v === '' || v === null) delete S[k]; else S[k] = v; pushUi(); };
    const rows = STYLE_ROWS.map(([title, list]) => h('div', { class: 'card' }, h('h3', {}, title), h('div', { class: 'cus-list' }, list.map((r) => {
      const [k, label, type] = r; const cur = S[k];
      const reset = h('button', { class: 'btn ghost sm', title: 'رجوع للأصل', onclick: () => { delete S[k]; pushUi(); paintEditor(); } }, '↺');
      let ctl;
      if (type === 'num') {
        const [, , , lo, hi, step, unit, def] = r;
        const num = inp({ type: 'number', min: lo, max: hi, step, dir: 'ltr', value: cur ?? '', placeholder: String(def), style: 'width:80px' });
        const rng = inp({ type: 'range', min: lo, max: hi, step, value: cur ?? def, style: 'flex:1;min-width:90px' });
        rng.oninput = () => { num.value = rng.value; setv(k, Number(rng.value)); };
        num.onchange = () => { const n = Number(num.value); if (num.value === '') { setv(k); rng.value = def; } else if (n >= lo && n <= hi) { setv(k, n); rng.value = n; } else num.value = cur ?? ''; };
        ctl = [rng, num, h('span', { class: 'muted small' }, unit)];
      } else if (type === 'enum') {
        const [, , , opts, def, names] = r;
        const sel = h('select', { class: 'i', style: 'max-width:200px' }, opts.map((o) => h('option', { value: String(o) }, names ? names[o] : String(o) + (String(o) === String(def) ? ' (الأصلي)' : ''))));
        sel.value = cur === undefined ? (k === 'fontFamily' ? '' : '') : String(cur); if (cur === undefined && k !== 'fontFamily') sel.value = String(def);
        sel.onchange = () => { const o = sel.value; if (o === '' || (k !== 'fontFamily' && o === String(def) && false)) setv(k); else setv(k, k === 'btnWeight' ? Number(o) : o); };
        ctl = [sel];
      } else {
        const def = r[3], hex = inp({ value: (cur || def).toUpperCase(), maxlength: 9, class: 'i hex' }), pick = h('input', { type: 'color', value: (cur || def).slice(0, 7) });
        const set = (v) => { if (/^#[0-9a-fA-F]{6}$/.test(v)) { setv(k, v); hex.value = v.toUpperCase(); pick.value = v; } };
        pick.oninput = () => set(pick.value); hex.onchange = () => set(hex.value);
        ctl = [pick, hex];
      }
      return h('div', { class: 'cus-row', style: 'flex-wrap:wrap' }, h('div', { class: 'grow' }, h('b', {}, label), h('code', {}, k + (cur !== undefined ? ' = ' + cur : ''))), ...ctl, reset);
    }))));
    return h('div', { class: 'cus-list' }, h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'كل صف بيتغير فوراً في المعاينة. الفاضي أو ↺ = الشكل الأصلي للتطبيق. بتوصل للتطبيق بعد تحديث واحد للـ APK فيه ui-engine الجديد، وبعدها كل التعديلات من هنا من غير نسخة جديدة. اضغط "التواصل مع الدعم" أو "حول التطبيق" فوق المعاينة تشوف الدوائر والنوافذ. ملاحظات: عنوان الشاشة بيظهر في الشاشات الداخلية والنوافذ مش في الرئيسية. زر الإضافة العائم بس في المحافظ وتفاصيلها والأشخاص. الكارت في الرئيسية بيظهر بس مع إعلان.')), rows);
  }
  function iconEditor(ic) {
    const spec = CUS.ui.icons[ic.k] || {}, d = h('textarea', { class: 'i', rows: 3, placeholder: 'M12 5v14M5 12h14' }, spec.d || '');
    const lib = h('select', { class: 'i' }, h('option', { value: '' }, 'بدون (الأصلية)'), CUS.reg.icons.filter((x) => x.k !== ic.k).map((x) => h('option', { value: x.k }, x.label + ' · ' + x.k))); lib.value = spec.use || '';
    // keep the size when the shape changes; drop the entry when nothing is customised
    const put = (shape) => { const o = { ...shape }; const sz = (CUS.ui.icons[ic.k] || {}).size; if (sz) o.size = sz; if (Object.keys(o).length) CUS.ui.icons[ic.k] = o; else delete CUS.ui.icons[ic.k]; pushUi(); paintEditor(); };
    lib.onchange = () => put(lib.value ? { use: lib.value } : {});
    d.onchange = () => { const v = d.value.trim(); put(v ? { d: v } : {}); };
    const size = inp({ type: 'number', min: 8, max: 96, step: 1, dir: 'ltr', placeholder: 'الحجم الأصلي', value: spec.size || '' });
    size.onchange = () => { const n = Number(size.value); const o = { ...(CUS.ui.icons[ic.k] || {}) }; if (size.value && n >= 8 && n <= 96) o.size = Math.round(n); else delete o.size; if (Object.keys(o).length) CUS.ui.icons[ic.k] = o; else delete CUS.ui.icons[ic.k]; pushUi(); paintEditor(); };
    const bump = (dlt) => () => { const cur = Number((CUS.ui.icons[ic.k] || {}).size) || 24; size.value = Math.max(8, Math.min(96, cur + dlt)); size.onchange(); };
    return h('div', { class: 'card cus-sel' }, h('h3', {}, 'تعديل أيقونة: ' + ic.label), h('code', {}, ic.k),
      field('استبدالها بأيقونة تانية جاهزة', lib), field('أو مسار SVG (قياس 24×24)', d),
      field('الحجم بالبكسل (٨ إلى ٩٦، فاضي = الحجم الأصلي، العادي ٢٤)', h('div', { class: 'cus-tools' }, h('button', { class: 'btn ghost sm', onclick: bump(-2) }, '−'), size, h('button', { class: 'btn ghost sm', onclick: bump(2) }, '＋'))),
      h('div', { class: 'row-actions' }, h('button', { class: 'btn sm', disabled: !isOwner(), onclick: () => pickFile('image/png,image/svg+xml,image/webp', (u) => put({ url: u })) }, 'رفع صورة كأيقونة'), h('button', { class: 'btn ghost sm', onclick: () => { delete CUS.ui.icons[ic.k]; pushUi(); paintEditor(); } }, 'رجوع للأصل')));
  }
  function tabIcons() {
    const f = CUS.focus && CUS.reg.icons.find((x) => x.k === CUS.focus);
    return h('div', { class: 'cus-list' }, f ? iconEditor(f) : h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'اضغط على أيقونة من القايمة، أو على أي أيقونة جوه شاشة التطبيق.')),
      h('div', { class: 'cus-icons' }, CUS.reg.icons.map((ic) => { const t = h('button', { class: 'cus-tile' + (CUS.ui.icons[ic.k] ? ' mod' : '') + (CUS.focus === ic.k ? ' on' : ''), onclick: () => { CUS.focus = ic.k; paintEditor(); } }, iconEl(ic), h('span', {}, ic.label), h('code', {}, ic.k)); return t; })));
  }
  function tabNav() {
    return h('div', { class: 'cus-list' }, h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'الأزرار الخمسة في الشريط السفلي. الاسم، الأيقونة، وإخفاء الزر. زر "أضف" في النص ينفع يتغير اسمه وشكله لكن بيفضل بيفتح إضافة معاملة.')),
      CUS.reg.nav.map((n) => { const c = CUS.ui.nav[n.k] || {}, set = (patch) => { const o = { ...(CUS.ui.nav[n.k] || {}), ...patch }; if (!o.label) delete o.label; if (!o.icon || o.icon === n.icon) delete o.icon; if (o.visible !== false) delete o.visible; if (Object.keys(o).length) CUS.ui.nav[n.k] = o; else delete CUS.ui.nav[n.k]; pushUi(); };
        const label = inp({ value: c.label || '', placeholder: n.label, maxlength: 30 }); label.oninput = () => set({ label: label.value.trim() });
        const icon = h('select', { class: 'i' }, CUS.reg.icons.map((x) => h('option', { value: x.k }, x.label + ' · ' + x.k))); icon.value = c.icon || n.icon; icon.onchange = () => { set({ icon: icon.value }); paintEditor(); };
        const vis = h('input', { type: 'checkbox', checked: c.visible !== false }); vis.onchange = () => set({ visible: vis.checked });
        const cur = CUS.reg.icons.find((x) => x.k === (c.icon || n.icon)) || CUS.reg.icons[0];
        return h('div', { class: 'card cus-nav' + (CUS.focus === n.k ? ' hl' : '') }, h('div', { class: 'cus-navhead' }, iconEl(cur), h('b', {}, n.label), h('code', {}, n.k)), h('div', { class: 'cus-grid2' }, field('الاسم تحت الأيقونة', label), field('الأيقونة', icon)), h('label', { class: 'switch' }, h('span', {}, 'إظهار الزر'), vis)); }));
  }

  async function customize() {
    mount(shell('#/customize', 'تخصيص التطبيق', loading()));
    if (!CUS.reg) CUS.reg = await (await fetch('/preview/registry.json')).json();
    const s = await api('GET', '/settings'); CUS.ui = cleanUi(s.ui); CUS.saved = uiSig(); CUS.ready = false;
    return paintCustomize();
  }
  function editorNode() {
    const ro = !isOwner();
    const tabs = [['sel', 'العنصر المحدد'], ['images', 'الشعار والصور'], ['colors', 'الألوان'], ['strings', 'النصوص'], ['icons', 'الأيقونات'], ['nav', 'الشريط السفلي'], ['styles', 'شكل العناصر']];
    const body = { sel: () => h('div', { class: 'cus-list' }, selectionCard()), images: tabImages, colors: tabColors, strings: tabStrings, icons: tabIcons, nav: tabNav, styles: tabStyles }[CUS.tab]();
    const save = h('button', { class: 'btn green', disabled: ro, onclick: async () => { const r = await run(() => api('PUT', '/settings/ui', { value: { colors: CUS.ui.colors, colorsDark: CUS.ui.colorsDark, strings: CUS.ui.strings, icons: CUS.ui.icons, nav: CUS.ui.nav, assets: CUS.ui.assets, styles: CUS.ui.styles } }), 'تم الحفظ. التطبيق هيستلم التعديلات في أول فتح'); if (r) { CUS.saved = uiSig(); pushUi(); } } }, 'حفظ ونشر للتطبيق');
    const reset = h('button', { class: 'btn ghost', disabled: ro, onclick: () => { if (confirm('تمسح كل التخصيصات وترجع التطبيق لشكله الأصلي؟')) { CUS.ui = emptyUi(); pushUi(); paintEditor(); } } }, 'مسح كل التخصيصات');
    const tabsEl = h('div', { class: 'chips cus-tabs' }, tabs.map(([k, t]) => h('button', { class: 'chip' + (CUS.tab === k ? ' on' : ''), onclick: () => { CUS.tab = k; CUS.focus = null; paintEditor(); } }, t)));
    return [h('div', { class: 'cus-top' }, h('span', { id: 'cus-count', class: 'badge b-info' }, '0 تعديل'), save, reset), ro ? h('p', { class: 'muted small' }, 'للقراءة فقط: التخصيص للمالك.') : null, tabsEl, body];
  }
  function paintEditor() {
    const box = document.getElementById('cus-edit'); if (!box) return;
    const sc = box.scrollTop; box.replaceChildren(...editorNode().filter(Boolean)); pushUi();
    if (CUS.tab === 'strings' && CUS.scrollTo != null) { const el = document.getElementById('srow-' + CUS.scrollTo); if (el) el.scrollIntoView({ block: 'center' }); CUS.scrollTo = null; } else box.scrollTop = sc;
    CUS.hl = null;
  }
  function paintCustomize() {
    const frame = h('iframe', { class: 'cus-frame', src: '/preview/index.html?screen=' + CUS.screen, title: 'معاينة التطبيق' });
    CUS.frame = frame; frame.onload = () => { pushUi(); frame.contentWindow.postMessage({ src: 'masary-panel', type: 'mode', pick: CUS.pick }, '*'); if (CUS.dark) frame.contentWindow.postMessage({ src: 'masary-panel', type: 'dark', on: true }, '*'); };
    const scr = [['home', 'الرئيسية'], ['wallets', 'المحافظ'], ['reports', 'الالتزامات'], ['settings', 'الإعدادات'], ['login', 'الدخول']];
    const post = (m) => frame.contentWindow.postMessage({ src: 'masary-panel', ...m }, '*');
    const scrBtns = h('div', { class: 'cus-pvbar' }, scr.map(([k, t]) => h('button', { class: 'chip' + (CUS.screen === k ? ' on' : ''), onclick: () => { const wasLogin = CUS.screen === 'login'; CUS.screen = k; if (k === 'login' || wasLogin) frame.src = '/preview/index.html?screen=' + k; else post({ type: 'tab', tab: k }); scrBtns.querySelectorAll('button').forEach((b, i) => { b.className = 'chip' + (scr[i][0] === CUS.screen ? ' on' : ''); }); } }, t)));
    const sheets = [['about', 'حول التطبيق'], ['support', 'التواصل مع الدعم'], ['quickadd', 'إضافة سريعة'], ['notif', 'الإشعارات'], ['delete', 'حذف الحساب']];
    const sheetBar = h('div', { class: 'cus-pvbar' }, sheets.map(([k, t]) => h('button', { class: 'chip', onclick: () => post({ type: 'sheet', name: k }) }, t)));
    const pickBtn = h('button', { class: 'chip on', onclick: () => { CUS.pick = !CUS.pick; post({ type: 'mode', pick: CUS.pick }); pickBtn.className = 'chip' + (CUS.pick ? ' on' : ''); pickBtn.textContent = CUS.pick ? 'وضع التحديد: شغال' : 'وضع التصفح (بدون تحديد)'; } }, 'وضع التحديد: شغال');
    const darkBtn = h('button', { class: 'chip', onclick: () => { CUS.dark = !CUS.dark; post({ type: 'dark', on: CUS.dark }); darkBtn.className = 'chip' + (CUS.dark ? ' on' : ''); } }, 'داكن');
    const pv = h('div', { class: 'cus-phone' }, scrBtns, sheetBar, h('div', { class: 'cus-pvbar' }, pickBtn, darkBtn), h('div', { class: 'cus-device' }, frame));
    const edit = h('div', { class: 'cus-edit', id: 'cus-edit' });
    mount(shell('#/customize', 'تخصيص التطبيق', h('div', { class: 'cus' }, edit, pv)));
    paintEditor();
  }
  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || m.src !== 'masary-preview' || location.hash !== '#/customize' || !CUS.ui) return;
    if (m.type !== 'select') return;
    const s = m.sel; CUS.sel = s; CUS.focus = null; CUS.hl = null;
    if (s.type === 'text') { CUS.tab = 'sel'; }
    else if (s.type === 'icon') { CUS.tab = 'icons'; CUS.focus = s.key.startsWith('nav:') ? null : s.key; if (s.key.startsWith('nav:')) { CUS.tab = 'nav'; CUS.focus = s.key.slice(4); } }
    else if (s.type === 'nav') { CUS.tab = 'nav'; CUS.focus = s.key; }
    else if (s.type === 'image') { CUS.tab = 'images'; }
    else { const hex = rgbHex(s.bg), c = CUS.reg.colors.find((x) => (CUS.ui.colors[x.k] || x.def).toUpperCase() === hex); CUS.tab = 'colors'; if (c) CUS.hl = 'c:' + c.k; }
    paintEditor();
  });
  async function route() {
    if (!S.token) return mount(loginView());
    try {
      if (!S.me) S.me = (await api('GET', '/me')).account;
      if (!S.plans.length) S.plans = (await api('GET', '/plans')).items;
      const hash = location.hash || '#/', m = hash.match(/^#\/accounts\/(.+)$/);
      if (m) return await accountDetail(m[1]);
      const views = { '#/': overview, '#/accounts': accounts, '#/plans': plans, '#/codes': codes, '#/payments': payments, '#/settings': settings, '#/customize': customize, '#/broadcast': broadcast, '#/audit': audit, '#/team': team };
      await (views[hash] || overview)();
    } catch (e) { if (S.token) toast(e.message, true); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
