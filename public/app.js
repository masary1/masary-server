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
  const NAV = [['#/', '●', 'نظرة عامة'], ['#/accounts', '●', 'المشتركين'], ['#/plans', '●', 'الباقات'], ['#/codes', '●', 'أكواد الخصم'], ['#/payments', '●', 'المدفوعات'], ['#/settings', '●', 'إعدادات التطبيق'], ['#/broadcast', '●', 'الإشعارات'], ['#/audit', '●', 'سجل العمليات']];
  function shell(active, title, content, actions) {
    const side = h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('img', { src: 'logo-1x.png', srcset: 'logo-1x.png 1x, logo.png 2x', alt: 'مصاري' })),
      h('nav', {}, NAV.map(([href, ic, t]) => h('a', { href, class: active === href ? 'on' : '', onclick: () => side.classList.remove('open') }, h('span', { class: 'ic' }, ic), t))),
      h('div', { class: 'who' }, h('b', {}, S.me.name), badge(S.me.role, AR[S.me.role]), h('button', { class: 'btn ghost sm', onclick: logout }, 'تسجيل خروج')));
    return h('div', { class: 'shell' }, side,
      h('main', { class: 'main' }, h('div', { class: 'top' }, h('button', { class: 'btn ghost sm burger', onclick: () => side.classList.toggle('open') }, '☰'), h('h2', {}, title), h('div', { class: 'grow' }), actions || null), content));
  }
  const mount = (n) => root.replaceChildren(n);
  const loading = () => h('div', { class: 'empty' }, 'جارٍ التحميل…');
  const isOwner = () => S.me.role === 'owner';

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
      h('div', { class: 'grid two' }, h('div', { class: 'card' }, h('h3', {}, 'التسجيلات الجديدة (آخر ١٤ يوم)'), chart),
        h('div', { class: 'card' }, h('h3', {}, 'المشتركين حسب الباقة'), hb(st.byPlan, 'name'))),
      h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'إصدارات التطبيق على الأجهزة'), hb(st.byVersion, 'version')))));
  }

  // ---------- accounts list ----------
  const Q = { q: '', status: '', role: '', plan: '', tag: '', view: '', page: 1 };
  const qs = (extra = {}) => new URLSearchParams({ ...(Q.q && { q: Q.q }), ...(Q.status && { status: Q.status }), ...(Q.role && { role: Q.role }), ...(Q.plan && { plan: Q.plan }), ...(Q.tag && { tag: Q.tag }),
    ...(Q.view === 'trash' && { deleted: 1 }), ...(Q.view === 'expiring' && { expiring: 1 }), ...(Q.view === 'trial' && { trial: 1 }), ...extra });
  async function accounts() {
    const list = h('div', {});
    const render = async () => {
      list.replaceChildren(loading());
      const d = await api('GET', '/accounts?' + qs({ limit: 15, page: Q.page }));
      const pages = Math.max(1, Math.ceil(d.total / d.limit));
      list.replaceChildren(
        h('div', { class: 'muted small', style: 'margin-bottom:8px' }, `${num(d.total)} حساب`),
        d.items.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['الاسم', 'الهاتف / الإيميل', 'الدور', 'الحالة', 'الباقة', 'الانتهاء', 'الوسوم', 'آخر نشاط'].map((t) => h('th', {}, t)))),
          h('tbody', {}, d.items.map((a) => h('tr', { class: 'click', onclick: () => (location.hash = '#/accounts/' + a.id) },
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
    mount(shell('#/accounts', 'المشتركين', h('div', {}, chips, tools, list), h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', onclick: () => run(() => download('/accounts/export.csv?' + qs(), 'masary-subscribers.csv'), 'تم تصدير الملف بنفس الفلاتر الحالية') }, 'تصدير CSV'),
      h('button', { class: 'btn green', onclick: addAccount }, '＋ إضافة حساب'))));
    render();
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
  async function payments() {
    mount(shell('#/payments', 'المدفوعات', loading()));
    const { items } = await api('GET', '/payments');
    mount(shell('#/payments', 'المدفوعات', h('div', {}, h('p', { class: 'muted' }, 'الدفعات اللي اتسجلت يدوياً من شاشة الحساب (كاش / تحويل / إيصال).'),
      items.length ? h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['التاريخ', 'الحساب', 'الباقة', 'المبلغ', 'الطريقة', 'ملاحظة', 'بواسطة'].map((t) => h('th', {}, t)))),
        h('tbody', {}, items.map((p) => h('tr', { class: 'click', onclick: () => (location.hash = '#/accounts/' + p.accountId) }, h('td', { class: 'small' }, fmtDate(p.createdAt)), h('td', {}, p.accountName), h('td', {}, planName(p.planId)), h('td', {}, h('b', {}, money(p.amount, p.currency))), h('td', {}, METHOD[p.method]), h('td', { class: 'small muted' }, p.note), h('td', { class: 'small muted' }, p.createdBy))))))
        : h('div', { class: 'card empty' }, 'لا توجد مدفوعات مسجلة'))));
  }

  // ---------- settings ----------
  const FLAGS = { allow_registration: 'السماح بتسجيل حسابات جديدة', maintenance_mode: 'وضع الصيانة (يمنع المستخدمين من الدخول)', allow_self_upgrade: 'السماح للمستخدم بتفعيل الباقة المدفوعة بنفسه (بدون دفع، لا تفعّله)', enable_budgets: 'الميزانيات', enable_reports: 'التقارير', enable_export: 'تصدير البيانات', enable_wallets: 'المحافظ', enable_dark_mode: 'الوضع الداكن' };
  const TXT = { app_name: 'اسم التطبيق (عربي)', app_name_en: 'اسم التطبيق (إنجليزي)', welcome_title: 'عنوان شاشة الترحيب', welcome_subtitle: 'وصف شاشة الترحيب', about: 'عن التطبيق', support_phone: 'هاتف الدعم', support_email: 'إيميل الدعم', terms_url: 'رابط الشروط', privacy_url: 'رابط الخصوصية', suspended_message: 'رسالة الحساب الموقوف', expired_message: 'رسالة انتهاء الاشتراك', maintenance_message: 'رسالة الصيانة' };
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
  async function audit() {
    mount(shell('#/audit', 'سجل العمليات', loading()));
    const d = await api('GET', '/audit?limit=30&page=' + auditPage); const pages = Math.max(1, Math.ceil(d.total / d.limit));
    const det = (x) => x ? Object.entries(x).filter(([k]) => k !== 'ip').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ') : '';
    mount(shell('#/audit', 'سجل العمليات', h('div', {}, h('div', { class: 'tblwrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['الوقت', 'بواسطة', 'العملية', 'التفاصيل'].map((t) => h('th', {}, t)))),
      h('tbody', {}, d.items.map((r) => h('tr', {}, h('td', { class: 'small muted', style: 'white-space:nowrap' }, new Date(r.ts).toLocaleString('ar-EG')), h('td', {}, r.actorName), h('td', {}, AR[r.action] || r.action), h('td', { class: 'small muted', dir: 'ltr', style: 'text-align:right;max-width:380px;overflow-wrap:anywhere' }, det(r.detail) || r.target || ''))))),
    ), h('div', { class: 'pager' }, h('button', { class: 'btn ghost sm', disabled: auditPage <= 1, onclick: () => { auditPage--; audit(); } }, 'السابق'), h('span', { class: 'muted' }, `${auditPage} / ${pages}`), h('button', { class: 'btn ghost sm', disabled: auditPage >= pages, onclick: () => { auditPage++; audit(); } }, 'التالي')))));
  }

  // ---------- router ----------
  async function route() {
    if (!S.token) return mount(loginView());
    try {
      if (!S.me) S.me = (await api('GET', '/me')).account;
      if (!S.plans.length) S.plans = (await api('GET', '/plans')).items;
      const hash = location.hash || '#/', m = hash.match(/^#\/accounts\/(.+)$/);
      if (m) return await accountDetail(m[1]);
      const views = { '#/': overview, '#/accounts': accounts, '#/plans': plans, '#/codes': codes, '#/payments': payments, '#/settings': settings, '#/broadcast': broadcast, '#/audit': audit };
      await (views[hash] || overview)();
    } catch (e) { if (S.token) toast(e.message, true); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
