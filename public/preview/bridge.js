/* Preview bridge: runs inside the preview iframe. Talks to the admin panel with postMessage. */
(function (W) {
  var D = W.document, pick = true, hl = D.getElementById('pv-hl'), sel = D.getElementById('pv-sel'), known = {}, last = null;
  function box(el, node) {
    var r = el.getBoundingClientRect(); node.style.display = 'block';
    node.style.left = r.left - 2 + 'px'; node.style.top = r.top - 2 + 'px'; node.style.width = r.width + 4 + 'px'; node.style.height = r.height + 4 + 'px';
  }
  function textAt(x, y, target) {
    var n = null;
    if (D.caretRangeFromPoint) { var rg = D.caretRangeFromPoint(x, y); if (rg && rg.startContainer && rg.startContainer.nodeType === 3) n = rg.startContainer; }
    else if (D.caretPositionFromPoint) { var cp = D.caretPositionFromPoint(x, y); if (cp && cp.offsetNode && cp.offsetNode.nodeType === 3) n = cp.offsetNode; }
    if (n) { var r = D.createRange(); r.selectNodeContents(n); var rects = r.getClientRects(), ok = false; for (var i = 0; i < rects.length; i++) if (x >= rects[i].left - 3 && x <= rects[i].right + 3 && y >= rects[i].top - 3 && y <= rects[i].bottom + 3) ok = true; if (!ok) n = null; }
    if (!n) { var ch = target.childNodes; for (var j = 0; j < ch.length; j++) if (ch[j].nodeType === 3 && ch[j].nodeValue.replace(/\s+/g, '')) { n = ch[j]; break; } }
    return n;
  }
  function describe(e) {
    var t = e.target, x = e.clientX, y = e.clientY;
    var ic = t.closest && t.closest('[data-ic]');
    if (ic) { var k = ic.getAttribute('data-ic'); return { type: 'icon', key: k, el: ic }; }
    var im = t.closest && t.closest('img[data-img]');
    if (im) return { type: 'image', key: im.getAttribute('data-img'), el: im };
    var nb = t.closest && t.closest('.nav button[data-nav]');
    var tn = textAt(x, y, t);
    if (tn) {
      var o = W.MasaryUI.originalText(tn).replace(/^\s+|\s+$/g, '');
      if (nb && !tn.parentNode.closest('.ico')) return { type: 'nav', key: nb.getAttribute('data-nav'), text: o, el: nb };
      if (o) return { type: 'text', key: o, current: tn.nodeValue.trim(), el: tn.parentNode };
    }
    if (nb) return { type: 'nav', key: nb.getAttribute('data-nav'), el: nb };
    var cs = W.getComputedStyle(t);
    return { type: 'box', key: '', bg: cs.backgroundColor, color: cs.color, cls: String(t.className || ''), el: t };
  }
  function send(d, el) { try { W.parent.postMessage({ src: 'masary-preview', type: 'select', sel: { type: d.type, key: d.key, text: d.text || '', current: d.current || '', bg: d.bg || '', color: d.color || '', cls: d.cls || '' } }, '*'); } catch (e) {} }
  D.addEventListener('mousemove', function (e) { if (!pick) { hl.style.display = 'none'; return; } var d = describe(e); if (d.el) box(d.el, hl); }, true);
  D.addEventListener('click', function (e) {
    if (!pick) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    var d = describe(e); last = d.el; box(d.el, sel); send(d);
  }, true);
  D.addEventListener('submit', function (e) { if (pick) e.preventDefault(); }, true);
  W.addEventListener('message', function (e) {
    var m = e.data; if (!m || m.src !== 'masary-panel') return;
    if (m.type === 'ui') { W.MasaryUI.apply(m.ui || {}); sel.style.display = 'none'; }
    else if (m.type === 'mode') { pick = !!m.pick; D.body.classList.toggle('pv-pick', pick); if (!pick) { hl.style.display = 'none'; sel.style.display = 'none'; } }
    else if (m.type === 'sheet') {
      try { var Sh = W.Sheets, V = W.Views; if (Sh.close) Sh.close(); } catch (e) {}
      try { if (m.name === 'about') V.aboutSheet(); else if (m.name === 'support') V.planSupport('pro_monthly'); else if (m.name === 'quickadd') V.quickAdd(); else if (m.name === 'notif') V.notifCenter(); else if (m.name === 'delete') V.delAccount(); else if (m.name === 'plans') V.planSupport('pro_yearly'); } catch (e) {}
      sel.style.display = 'none';
    }
    else if (m.type === 'tab') { if (m.tab === 'add') { W.Sheets.addTx(); } else { W.App.s.stack = []; W.App.tab(m.tab); } sel.style.display = 'none'; }
    else if (m.type === 'dark') { D.body.classList.toggle('dark', !!m.on); }
  });
  D.body.classList.add('pv-pick');
  W.addEventListener('load', function () { try { W.parent.postMessage({ src: 'masary-preview', type: 'ready' }, '*'); } catch (e) {} });
})(window);
