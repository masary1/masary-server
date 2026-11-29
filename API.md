# Masary API (app side contract)

Base URL: the deployed server (for example `https://masary.onrender.com`). JSON in, JSON out, UTF-8.
Errors: `{"error":{"code","message", ...extra}}`. Auth: `Authorization: Bearer <token>`. App tokens last 30 days.
Timestamps are ISO 8601 UTC strings. Money is a number in the plan's `currency`.
`null` in a plan limit means unlimited. Key names below are locked: do not rename them.

## Endpoints
| Method | Path | Body / notes |
|---|---|---|
| GET | /api/health | `{status:"ok", db, persistent}`. No auth. |
| POST | /api/v1/auth/register | `{name, phone?, email?, password(min 8), device:{appVersion, versionCode(int), platform}}` -> 201 `{token, account}`. One of phone/email is required. 409 taken, 403 `registration_closed`, 503 `maintenance`, 429 `rate_limited`. If the trial is enabled the new account starts on the trial plan with `isTrial:true`. |
| POST | /api/v1/auth/login | `{identifier (phone or email), password, device}` -> `{token, account}`. 401 `invalid_credentials`, 403 `account_suspended` (with `reason`), 429 `rate_limited`. |
| GET | /api/v1/app/config?versionCode=18&versionName=2.6.3&platform=android | Call on every launch. Token optional. See shape below. |
| GET | /api/v1/me | `{account}` |
| PATCH | /api/v1/me | `{name?, phone?, email?}` -> `{account}` |
| POST | /api/v1/me/password | `{currentPassword, newPassword}` -> `{token}` (old tokens stop working) |
| POST | /api/v1/codes/validate | `{code, planId}` -> `{valid:true, code, type:"percent"\|"fixed", value, planId, currency, originalPrice, discount, finalPrice}`. 400 `invalid_code` (message in Arabic: unknown, expired, used up, wrong plan). |
| POST | /api/v1/me/plan | `{planId, discountCode?}` -> `{account}`. If the final price is above 0 and flag `allow_self_upgrade` is false (default) -> **402 `payment_required`** with `{price, currency}`; the owner activates paid plans manually after payment. Free plans (final price 0) switch immediately. |
| POST | /api/v1/notices/:id/read | -> `{ok:true}`. Idempotent. |
| DELETE | /api/v1/me | `{password}` -> `{deleted:true}`. Owner cannot. |

## account
```
{id, name, phone, email, role:"owner"|"admin"|"user", status:"active"|"suspended", planId,
 isTrial, trialEndsAt, planExpiresAt, expiresAt, tags:[string], notes, devicePlatform, appVersion,
 versionCode, createdAt, updatedAt, lastActiveAt, deletedAt, suspendReason}
```
`expiresAt` is the end date of the current plan (or trial). `trialEndsAt` is set only while `isTrial`, `planExpiresAt` only when not a trial. Both null when there is no expiry.

## GET /api/v1/app/config response
```
{
 serverTime,
 content: {app_name, app_name_en, welcome_title, welcome_subtitle, about, support_phone, support_email,
           terms_url, privacy_url, suspended_message, maintenance_message, expired_message},
 flags: {enable_budgets, enable_reports, enable_export, enable_wallets, enable_dark_mode,
         allow_registration, maintenance_mode, allow_self_upgrade},        // all booleans
 theme: {primary, accent, accent2, background, muted},                      // hex strings
 announcement: null | {text, link, style:"info"|"success"|"warning"|"danger"},  // top level; null = hide
 maintenance: null | {message},
 update: {latestVersionCode, minVersionCode, forceUpdate, updateAvailable, url, message},
 trial: {enabled, days, planId},
 plans: [{id, name, nameAr, price, currency, period, features:[string], active, sort, durationDays,
          limits:{maxWallets, maxTxPerMonth, maxMembers}}],                 // active plans only; null = unlimited
 notices: [{id, title, body, level:"info"|"success"|"warning"|"danger", createdAt, expiresAt, read}],
 account: null | account,                                                    // null when signed out or suspended
 subscription: null | {planId, isTrial, expiresAt, daysLeft, expiringSoon, inGrace, graceDays,
                       limits:{maxWallets, maxTxPerMonth, maxMembers}},
 suspended: null | {message, reason},
 adminPanelUrl: null | string                                               // only for owner/admin
}
```
Notes:
- `notices` only contains notices that apply to this account (all, this account, its plan, or suspended accounts), already scheduled and not expired. `read` is per account. Newest first, max 20.
- `subscription.daysLeft` is null with no expiry, negative after expiry. `expiringSoon` is true within the warning window (default 7 days). `inGrace` is true after expiry while the account is still active (grace default 3 days); after that the server suspends it with reason `expired`.
- `forceUpdate` is true when `versionCode` < `minVersionCode`. `updateAvailable` when `versionCode` < `latestVersionCode`. Both false when the app sends no versionCode.
- There is no `account.suspended`. A suspended account gets `account: null` and `suspended: {message, reason}` (`reason`: `admin` or `expired`).

## Suspended accounts
Any authenticated call from a suspended account returns **403** `{"error":{"code":"account_suspended","message","reason"}}`. The token stays valid, so when the owner unsuspends, the app works again with no re-login. `/app/config` still answers 200 for them (with `suspended` set).

## What the app must do
1. On launch call `/app/config` with the saved token. Cache the whole JSON. Offline: use the cache.
2. `suspended` set or any 403 `account_suspended`: show `suspended.message`, block the app.
3. `update.forceUpdate`: block and open `update.url`. `maintenance` set: show its message.
4. Apply `flags`, `theme`, `content`. Show `announcement` as a bar if not null (open `link` on tap if non-empty).
5. Show unread `notices` (`read:false`), then POST `/notices/:id/read`.
6. Use `subscription` for the plan screen: warn when `expiringSoon`, show grace state, enforce `limits` (null = no limit).
7. Plan picker: validate codes via `/codes/validate`, then `/me/plan`. On 402 show "contact us to activate" with the price.
8. `account.role` owner/admin: show an admin row that opens `adminPanelUrl` in the browser.
9. 401 means sign in again.

## Admin API (panel only, not for the app)
Under `/api/admin/*` with panel tokens (`POST /api/admin/login`). Covers stats, accounts (list, create, edit, suspend, reset password, soft delete, restore, extend, manual activate, history, CSV export), plans, discount codes, payments, settings groups (`content, flags, theme, update, billing, announcement`), notices (targeting, scheduling, read counts) and the audit log. The panel at `/` is the reference client.

## App customization (`config.ui`)
`GET /api/v1/app/config` returns a top-level `ui` object. Every key is optional; a missing key or empty object means the app keeps its own built-in value. Edited by the owner in the panel (`#/customize`), stored via `PUT /api/admin/settings/ui`.
```
ui: {
  version: int,                       // +1 on every save, use as cache key
  colors:     {"--g":"#hex", ...},    // CSS variables: --g --gd --mint --bg --card --tx --sub --line --red --redbg --acc --accbg --navy --lemon
  colorsDark: {"--card":"#hex", ...}, // overrides when body.dark
  strings:    {"<original Arabic text>": "<replacement>"},  // exact whole-text-node match; key starting "~" = substring replace
  icons:      {"<icon key>": {use:"<builtin key>"} | {d:"<24x24 path>"} | {svg:"<inner markup>"} | {url:"<asset url>"}, plus optional size:8-96 (integer px, applied to the <svg>/<img> width+height by MasaryUI; may be used alone or with use/d/svg/url)},
  styles:     {btnRadius 0-40, btnHeight 32-72, btnFont 10-22, btnWeight 400|500|600|700|800, btnPrimaryBg|btnPrimaryText|btnSecondaryBg|btnSecondaryText|btnSecondaryBorder "#RRGGBB", fabRadius 0-40,
                cardRadius 0-40, cardShadow none|soft|medium|strong, cardBorder 0-3, balRadius 0-40, tileRadius 0-30, space 0.6-1.6 (scale), inputRadius 0-30, inputHeight 36-64,
                sheetRadius 0-40, iconCircle 28-72, supportCircle 32-80, socCircle 36-80 (login social circles), avatarSize 28-64 (reserved, no markup uses it yet), chipRadius 0-30, navHeight 48-90, fontSize 11-18, titleSize 14-28,
                fontFamily cairo|tajawal|almarai|rubik|kufi|messiri|changa|amiri|readex}   // all optional px numbers; missing = app's own look. ui-engine.js injects !important CSS overrides on the app's classes
  nav:        {"wallets|add|home|reports|settings": {label?, icon?, visible?:false}},
  assets:     {"lockup_h|login_logo|login_wallet|card_art": "/api/v1/assets/<id>" | "https://..."}
}
```
Apply with `public/preview/app/ui-engine.js` (ES5): include after ui5.js and before `App.boot()`, set `MasaryUI.base` to the server URL, call `MasaryUI.apply(cfg.ui)` after each config fetch and at launch from the cached config.
Assets: `POST /api/admin/assets` (owner, `{name,mime,data(base64)}`, PNG/JPEG/WebP/SVG up to 700KB), `GET /api/admin/assets`, `DELETE /api/admin/assets/:id`, public `GET /api/v1/assets/:id` (immutable cache).
Not remote-configurable: the launcher icon (native), fonts, hardcoded gradients and SVG fills.

## Support contacts (`config.content`)
`content.support_phone`, `content.support_email` (as typed), plus `content.support_whatsapp` (`"https://wa.me/<digits>"`) and `content.support_telegram` (`"https://t.me/<username>"`). All keys are always present; an empty string means "show no button". The server normalises what the owner types (01xxxxxxxxx becomes 20xxxxxxxxx, @user or t.me links become https://t.me/user).
Public pages: `/terms` and `/privacy` (set `content.terms_url` / `privacy_url` to these full URLs).
