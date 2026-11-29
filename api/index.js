'use strict';
// Vercel entry point: every /api/* request lands here (see the rewrite in vercel.json).
// The panel (public/) is served by Vercel as static files.
const { createApp } = require('../src/server');
let appPromise = null;

module.exports = async (req, res) => {
  try {
    appPromise = appPromise || createApp();
    const app = await appPromise;
    await app.maybeSweep();
    app.server.emit('request', req, res);
  } catch (e) {
    appPromise = null; // try again from scratch on the next request
    console.error('startup failed:', e && e.message);
    const own = e && /^(DATABASE_URL|JWT_SECRET|OWNER_)/.test(e.message || '');
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: { code: 'startup_failed', message: own ? e.message : 'Server could not start. Check the Vercel logs.' } }));
  }
};
