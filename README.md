# مصاري | Masary

سيرفر لوحة تحكم تطبيق مصاري: واجهة API للتطبيق ولوحة إدارة عربية كاملة (المشتركين، الباقات، أكواد الخصم، الإشعارات، الإعدادات). لوحة الإدارة بتفتح من الرابط الرئيسي للسيرفر (الجذر `/`)، ودخولها لصاحب التطبيق والمديرين بس.

# Masary server and admin panel

REST API + web admin panel (Arabic, RTL) for the Masary app. Node 22+, SQLite by default, Postgres when `DATABASE_URL` is set.

## Run locally
```bash
npm install
cp .env.example .env        # then edit OWNER_* (or export the variables)
export OWNER_NAME="Ahmed" OWNER_PHONE="+20100xxxxxxx" OWNER_PASSWORD="a-long-password"
npm start                   # http://localhost:8080  (panel at /, health at /api/health)
npm test                    # 138 end-to-end checks (57 core + 81 owner features) (SQLite; set DATABASE_URL to run them on Postgres)
node scripts/seed.js --demo # optional fake subscribers, local testing only
```
On first start the owner account is created from `OWNER_*`. If `OWNER_PASSWORD` is empty a random one is printed once.
The owner cannot be deleted, suspended or demoted through the API.

## Roles
| | owner | admin | user |
|---|---|---|---|
| Open the panel | yes | yes | no |
| Manage regular users (edit, suspend, reset password, delete, add) | yes | yes | no |
| Manage admins, change roles | yes | no | no |
| Plans, settings, content, theme, force-update | yes | read only | no |
| Send notices, view audit log | yes | yes | no |

## Layout
- `src/server.js` routes, auth, validation, static panel. `src/db.js` the only file with SQL and the SQLite/Postgres switch. `src/util.js` scrypt hashing, JWT, rate limiter.
- `public/` the panel (no build step). `scripts/` seed and tests. `API.md` the contract the Android app uses.

## Security notes
scrypt password hashes, HS256 JWT (admin tokens 8h, app tokens 30d), tokens revoked on password reset, role change and delete, rate limits on login and register, JSON size cap, CSP and no-sniff headers, audit log of every admin action. Put it behind HTTPS (Render and Fly do this for you).
Plan selection (`POST /api/v1/me/plan`) does not take payments. Do not charge for plans until a payment provider is wired in..
