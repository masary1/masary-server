/* Masary UI engine. Applies the server's `ui` config to the running app.
 * Used by the Android app and by the admin panel preview (same file).
 * Load AFTER ui1.js..ui5.js and BEFORE App.boot().
 *
 *   MasaryUI.base = 'https://your-server';      // so '/api/v1/assets/..' urls resolve inside the WebView
 *   MasaryUI.apply(cfg.ui);                      // call with the cached config at launch and after every fetch
 *
 * Every key is optional. A missing key leaves the app exactly as built (never blank).
 */
(function (W) {
  'use strict';
  var D = W.document;
  var ORIG = { P: W.P, PL: W.PL, ic: W.ic, icL: W.icL, img: W.img };
  var U = { colors: {}, colorsDark: {}, assets: {}, strings: {}, icons: {}, nav: {}, styles: {} };
  var textOrig = typeof WeakMap === 'function' ? new WeakMap() : null;   // text node -> original text
  var attrOrig = {};                                                       // not needed beyond marking
  var busy = false, queued = false, obs = null, styleEl = null;
  var M = { base: '', known: null, version: 0 };

  function abs(u) { return (u && u.charAt(0) === '/' && M.base) ? M.base.replace(/\/+$/, '') + u : u; }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function copy(o) { var r = {}; if (isObj(o)) for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k]; return r; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  // ---------- icons ----------
  var STROKE = ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  function wrap(inner, c, name) {
    return '<svg data-ic="' + esc(name) + '" viewBox="0 0 24 24" fill="none" stroke="' + (c || 'currentColor') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }
  function builtin(name, c) {
    if (ORIG.P && ORIG.P[name]) return wrap('<path d="' + ORIG.P[name] + '"/>', c, name);
    if (ORIG.PL && ORIG.PL[name]) return wrap(ORIG.PL[name], c, name);
    return null;
  }
  function custom(name, c) {
    var s = U.icons[name]; if (!isObj(s)) return null;
    if (typeof s.use === 'string' && s.use !== name) { var b = builtin(s.use, c); if (b) return b.replace('data-ic="' + s.use + '"', 'data-ic="' + esc(name) + '"'); }
    if (typeof s.url === 'string' && s.url) return '<img data-ic="' + esc(name) + '" src="' + esc(abs(s.url)) + '" style="width:24px;height:24px;object-fit:contain">';
    if (typeof s.svg === 'string' && s.svg) return wrap(s.svg, c, name);
    if (typeof s.d === 'string' && s.d) return wrap('<path d="' + esc(s.d) + '"/>', c, name);
    return null;
  }
  function icFn(name, c) { return custom(name, c) || builtin(name, c) || (ORIG.ic ? ORIG.ic(name, c) : ''); }
  // optional per-icon size in px (8-96): icons[name].size. Applied as an inline style on the <svg>/<img>.
  function sized(name, html) {
    var s = U.icons[name], n = isObj(s) ? Number(s.size) : 0;
    if (!html || !(n >= 8 && n <= 96)) return html;
    var st = 'width:' + n + 'px!important;height:' + n + 'px!important;';
    return html.replace(/^<(svg|img)\b([^>]*)>/, function (m, tag, rest) {
      if (/\bstyle="/.test(rest)) return '<' + tag + rest.replace(/\bstyle="/, 'style="' + st) + '>';
      return '<' + tag + ' style="' + st + '"' + rest + '>';
    });
  }
  if (ORIG.ic) W.ic = function (n, c) { return sized(n, custom(n, c) || builtin(n, c) || ORIG.ic(n, c)); };
  if (ORIG.icL) W.icL = function (n, c) { return sized(n, custom(n, c) || builtin(n, c) || ORIG.icL(n, c)); };
  if (ORIG.img) W.img = function (n) { var u = U.assets[n]; return (typeof u === 'string' && u) ? abs(u) : ORIG.img(n); };

  // ---------- colours ----------
  function cssBlock(sel, map) {
    var s = '';
    for (var k in map) if (typeof map[k] === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(map[k]) && /^--[a-z0-9]+$/.test(k)) s += k + ':' + map[k] + ';';
    return s ? sel + '{' + s + '}' : '';
  }
  function applyColors() {
    if (!styleEl) { styleEl = D.createElement('style'); styleEl.id = 'masary-ui-colors'; (D.head || D.documentElement).appendChild(styleEl); }
    styleEl.textContent = cssBlock(':root', U.colors) + cssBlock('body.dark', U.colorsDark);
  }

  // ---------- element styles (ui.styles) ----------
  // Optional look overrides. Each key maps to CSS rules with !important aimed at the app's own classes.
  // Missing key = the app's original look. See API.md (ui.styles).
  var styleEl2;
  var FONTS = { cairo: "'CairoApp'", tajawal: "'Tajawal'", almarai: "'Almarai'", rubik: "'RubikF'", kufi: "'KufiF'", messiri: "'MessiriF'", changa: "'ChangaF'", amiri: "'AmiriF'", readex: "'ReadexF'" };
  var SHADOWS = { none: 'none', soft: '0 2px 8px rgba(0,0,0,.06)', medium: '0 6px 16px rgba(0,0,0,.12)', strong: '0 10px 28px rgba(0,0,0,.22)' };
  function stylesCss(S) {
    var n = function (k) { var v = Number(S[k]); return S[k] !== undefined && S[k] !== null && S[k] !== '' && isFinite(v) ? v : null; };
    var hex = function (k) { return typeof S[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(S[k]) ? S[k] : null; };
    var r = [], v;
    var rule = function (sel, decl) { if (decl.length) r.push(sel + '{' + decl.join('!important;') + '!important}'); };
    var B = '.btn,.abtn,.lbtn,.lbtn2,.abig,.aout';
    var d = [];
    if ((v = n('btnRadius')) !== null) d.push('border-radius:' + v + 'px');
    if ((v = n('btnHeight')) !== null) d.push('min-height:' + v + 'px');
    if ((v = n('btnFont')) !== null) d.push('font-size:' + v + 'px');
    if ((v = n('btnWeight')) !== null) d.push('font-weight:' + v);
    rule(B, d);
    if ((v = n('fabRadius')) !== null) rule('.fab', ['border-radius:' + v + 'px']);
    d = []; if (hex('btnPrimaryBg')) d.push('background:' + S.btnPrimaryBg, 'background-image:none'); if (hex('btnPrimaryText')) d.push('color:' + S.btnPrimaryText);
    rule('.btn.sol,.abtn,.abig,.lbtn', d);
    d = []; if (hex('btnSecondaryBg')) d.push('background:' + S.btnSecondaryBg); if (hex('btnSecondaryText')) d.push('color:' + S.btnSecondaryText); if (hex('btnSecondaryBorder')) d.push('border-color:' + S.btnSecondaryBorder);
    rule('.btn:not(.sol):not(.abig),.aout,.lbtn2', d);
    var C = '.card,.wc,.wd,.list,.mcard,.tiles,.per,.curchips,.acard';
    d = []; if ((v = n('cardRadius')) !== null) d.push('border-radius:' + v + 'px'); if (SHADOWS[S.cardShadow]) d.push('box-shadow:' + SHADOWS[S.cardShadow]); if ((v = n('cardBorder')) !== null) d.push('border-width:' + v + 'px');
    rule(C, d);
    if ((v = n('balRadius')) !== null) rule('.balcard', ['border-radius:' + v + 'px']);
    if ((v = n('tileRadius')) !== null) { rule('.qtile', ['border-radius:' + v + 'px']); rule('.qtile .qi', ['border-radius:' + Math.round(v * .75) + 'px']); }
    if ((v = n('space')) !== null) {
      var p = function (x) { return Math.round(x * v * 10) / 10 + 'px'; };
      rule('.card', ['padding:' + p(12), 'margin:' + p(10) + ' ' + p(14)]);
      rule('.mcard', ['padding:' + p(14), 'margin-top:' + p(12)]);
      rule('.acard', ['padding:' + p(12)]);
      rule('.li', ['padding:' + p(13) + ' ' + p(14)]);
      rule('.tx', ['padding:' + p(11) + ' 0']); rule('.rtx', ['padding:' + p(9) + ' 0']);
      rule('.grid', ['gap:' + p(9)]); rule('.qtiles', ['gap:' + p(10)]); rule('.fl', ['margin-top:' + p(12)]);
      rule('.sh .body', ['padding:0 ' + p(16) + ' ' + p(16)]);
    }
    d = []; if ((v = n('inputRadius')) !== null) d.push('border-radius:' + v + 'px'); rule('.in,.pwrap,.aform .in', d);
    if ((v = n('inputHeight')) !== null) { rule('input.in,select.in,.pwrap', ['min-height:' + v + 'px']); }
    if ((v = n('sheetRadius')) !== null) rule('.sh', ['border-radius:' + v + 'px ' + v + 'px 0 0']);
    if ((v = n('iconCircle')) !== null) rule('.li .ic', ['width:' + v + 'px', 'height:' + v + 'px']);
    if ((v = n('supportCircle')) !== null) rule('button.ib[onclick*="openExt"]', ['width:' + v + 'px', 'height:' + v + 'px']);
    if ((v = n('socCircle')) !== null) rule('.socbtn,.soc2 button', ['width:' + v + 'px', 'height:' + v + 'px']);
    if ((v = n('avatarSize')) !== null) rule('.hb .av', ['width:' + v + 'px', 'height:' + v + 'px']);
    if ((v = n('chipRadius')) !== null) rule('.chip,.tab,.pill,.curchip,.mpill', ['border-radius:' + v + 'px']);
    if ((v = n('navHeight')) !== null) { rule('.nav', ['height:' + v + 'px']); rule('.screen', ['padding-bottom:' + (v + 32) + 'px']); rule('.dbbar', ['bottom:' + (v + 8) + 'px']); }
    if ((v = n('fontSize')) !== null) rule('html,body', ['font-size:' + v + 'px']);
    if ((v = n('titleSize')) !== null) rule('.top h1,.sh .hd', ['font-size:' + v + 'px']);
    if (FONTS[S.fontFamily]) rule('body,body input,body button,body textarea,body select', ['font-family:' + FONTS[S.fontFamily] + ',sans-serif']);
    return r.join('\n');
  }
  function applyStyles() {
    if (!styleEl2) { styleEl2 = D.createElement('style'); styleEl2.id = 'masary-ui-styles'; (D.head || D.documentElement).appendChild(styleEl2); }
    styleEl2.textContent = stylesCss(U.styles || {});
  }

  // ---------- text ----------
  var partials = [];
  function buildPartials() {
    partials = [];
    for (var k in U.strings) if (k.charAt(0) === '~' && k.length > 2 && typeof U.strings[k] === 'string') partials.push(k.slice(1));
    partials.sort(function (a, b) { return b.length - a.length; });
  }
  function mapText(t) {   // -> replaced text or null
    var tr = t.replace(/^\s+|\s+$/g, '');
    if (!tr) return null;
    var v = U.strings[tr];
    if (typeof v === 'string' && v !== '') return t.replace(tr, v);
    if (partials.length) {
      var out = t, hit = false;
      for (var i = 0; i < partials.length; i++) {
        var p = partials[i];
        if (out.indexOf(p) > -1) { var r = U.strings['~' + p]; if (r !== '') { out = out.split(p).join(r); hit = true; } }
      }
      if (hit) return out;
    }
    return null;
  }
  function eachText(root, fn) {
    var w = D.createTreeWalker(root, 4 /*SHOW_TEXT*/, null, false), n, list = [];
    while ((n = w.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName;
      if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') continue;
      list.push(n);
    }
    for (var i = 0; i < list.length; i++) fn(list[i]);
  }
  var ATTRS = ['placeholder', 'title', 'aria-label'];
  function applyStrings(root) {
    eachText(root, function (n) {
      var pb = n.parentNode, nid = pb && pb.getAttribute && pb.getAttribute('data-nav');
      if (nid && isObj(U.nav[nid]) && U.nav[nid].label) return;
      var cur = n.nodeValue, orig = textOrig && textOrig.get(n);
      var base = orig !== undefined && orig !== null ? orig.t : cur;
      // if the app re-rendered this node the text differs from our last output: treat current as original
      if (orig && cur !== orig.out) base = cur;
      var nv = mapText(base);
      if (nv !== null) { if (textOrig) textOrig.set(n, { t: base, out: nv }); if (cur !== nv) n.nodeValue = nv; }
      else if (orig) { if (cur !== base) n.nodeValue = base; textOrig.delete(n); }
    });
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    for (var i = 0; i < els.length; i++) for (var j = 0; j < ATTRS.length; j++) {
      var a = ATTRS[j]; if (!els[i].hasAttribute(a)) continue;
      var o = els[i].getAttribute('data-o-' + a), cv = els[i].getAttribute(a);
      var b = (o !== null && cv === (els[i].getAttribute('data-n-' + a))) ? o : cv;
      var m = mapText(b);
      if (m !== null) { els[i].setAttribute('data-o-' + a, b); els[i].setAttribute('data-n-' + a, m); els[i].setAttribute(a, m); }
    }
  }

  // ---------- images ----------
  function applyImages(root) {
    var imgs = root.querySelectorAll ? root.querySelectorAll('img') : [];
    for (var i = 0; i < imgs.length; i++) {
      var s = imgs[i].getAttribute('src') || '', m = /img\/([a-z_]+)\.png$/.exec(s), name = imgs[i].getAttribute('data-img');
      if (m) { name = m[1]; imgs[i].setAttribute('data-img', name); }
      else if (!name) { for (var k in U.assets) if (abs(U.assets[k]) === s) { name = k; imgs[i].setAttribute('data-img', k); } }
      if (name && typeof U.assets[name] === 'string' && U.assets[name] && abs(U.assets[name]) !== s) imgs[i].setAttribute('src', abs(U.assets[name]));
    }
  }

  // ---------- bottom navigation ----------
  function navId(btn) {
    var oc = btn.getAttribute('onclick') || '', m = /App\.tab\('(\w+)'\)/.exec(oc);
    if (m) return m[1];
    return /addTx/.test(oc) ? 'add' : null;
  }
  function applyNav(root) {
    var btns = (root.querySelectorAll ? root.querySelectorAll('.nav button') : []);
    for (var i = 0; i < btns.length; i++) {
      var id = navId(btns[i]); if (!id) continue;
      btns[i].setAttribute('data-nav', id);
      var c = U.nav[id]; if (!isObj(c)) { btns[i].style.display = ''; continue; }
      btns[i].style.display = c.visible === false ? 'none' : '';
      if (typeof c.label === 'string' && c.label) {
        var tn = null, ch = btns[i].childNodes;
        for (var j = ch.length - 1; j >= 0; j--) if (ch[j].nodeType === 3 && ch[j].nodeValue.replace(/\s+/g, '')) { tn = ch[j]; break; }
        if (tn) { var o0 = textOrig && textOrig.get(tn); if (textOrig && !(o0 && o0.nav)) textOrig.set(tn, { t: (o0 ? o0.t : tn.nodeValue), out: c.label, nav: true }); tn.nodeValue = c.label; }
      }
      if (typeof c.icon === 'string' && c.icon) {
        var ico = btns[i].querySelector('.ico');
        var spec = U.icons['nav:' + id] ? null : null;
        var html = builtin(c.icon, null);
        if (U.icons[c.icon]) html = custom(c.icon, null) || html;
        if (ico && html) ico.innerHTML = html.replace('data-ic="' + c.icon + '"', 'data-ic="nav:' + id + '"');
      }
    }
  }

  // ---------- run ----------
  function run() {
    if (busy) return; busy = true;
    try {
      if (obs) obs.disconnect();
      var root = D.body; if (!root) return;
      applyStrings(root); applyImages(root); applyNav(root);
    } catch (e) { if (W.console) console.error('MasaryUI', e); }
    finally {
      busy = false;
      if (obs && D.body) obs.observe(D.body, { childList: true, subtree: true, characterData: true });
    }
  }
  function schedule() { if (queued) return; queued = true; (W.requestAnimationFrame || W.setTimeout)(function () { queued = false; run(); }, 16); }

  M.apply = function (ui) {
    ui = isObj(ui) ? ui : {};
    var before = JSON.stringify([U.icons, U.assets]);
    U.colors = copy(ui.colors); U.colorsDark = copy(ui.colorsDark); U.assets = copy(ui.assets);
    U.strings = copy(ui.strings); U.icons = copy(ui.icons); U.nav = copy(ui.nav); U.styles = copy(ui.styles);
    M.version = Number(ui.version) || 0;
    buildPartials(); applyColors(); applyStyles();
    if (!obs && typeof W.MutationObserver === 'function') obs = new MutationObserver(schedule);
    var changed = before !== JSON.stringify([U.icons, U.assets]);
    if (D.body) { run(); if (changed && W.App && typeof W.App.render === 'function' && M.rerender !== false) { try { W.App.render(); } catch (e) {} } }
    else D.addEventListener('DOMContentLoaded', function () { run(); });
  };
  /* Selection helpers (admin preview). */
  M.originalText = function (node) { var o = textOrig && textOrig.get(node); return o ? o.t : node.nodeValue; };
  M.builtinIcon = builtin; M.iconNames = function () { var r = []; for (var k in ORIG.P) r.push(k); for (var j in ORIG.PL) r.push(j); return r; };
  M.state = function () { return U; };
  W.MasaryUI = M;
})(window);
