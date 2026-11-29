(function () {
  // Fills the support e-mail and app name from the app config (set in the admin panel). Falls back to the address written in the page.
  fetch('/api/v1/app/config').then(function (r) { return r.json(); }).then(function (c) {
    var ct = (c && c.content) || {};
    if (ct.support_email) document.querySelectorAll('[data-ph="email"]').forEach(function (e) {
      e.href = 'mailto:' + ct.support_email; e.textContent = ct.support_email;
    });
  }).catch(function () {});
})();
