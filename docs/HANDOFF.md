# Handoff — status and next steps

_Last updated: 2026-12-21. Branch: `feature/offline-first-mobile` (not merged)._

This file lets anyone (you on your PC, or a new Claude session) continue the work.

## Where things stand

**Web app + API (root)**
- Multi-tenant accounting/inventory/GST with Postgres RLS; migrations `001–006`.
- REST API v1 for web and mobile; nonce CSP, CSRF origin checks, rate limits.
- Invoice scanning: `POST /ocr/invoice` (photo) and `/ocr/parse` (text), shared parser, review UI on
  the New Purchase page.
- Correct a voucher (web: all types; app: sales bills) — new voucher + cancel original in one transaction.
- CSV export for every report and the voucher list (formula-injection safe); website installable (manifest).
- Email: SMTP/Resend/Mailpit; account verification (migration 008); invitation + welcome emails.
- Optional AI summaries (migration 009) via Ollama, LM Studio, Groq, OpenRouter, xAI, OpenAI — docs/AI.md.
- Field rules decided and enforced (docs/FIELDS.md); glossary (docs/GLOSSARY.md); both shown in-app at /help.
- Scale tested: 200 businesses + one with 30,000 vouchers, all reports < 0.5 s (docs/PERFORMANCE.md).
- JSON backup export per business (Settings → Download backup).
- Notifications (cancelled bills, low stock, new members, daily summary via `npm run notify:daily`) and
  payment reminders by WhatsApp/SMS/email with UPI ID — docs/NOTIFICATIONS.md. Camera permission verified.
- CSV import (items, customers/suppliers) with preview and all-or-nothing save; stock adjustments and
  physical stock count (migrations 013/014); contact details encrypted with AES-256-GCM (migration 012,
  `DATA_ENCRYPTION_KEY` required in production); one-firm auto-open and multi-firm overview.
- Operations (docs/OPERATIONS.md): JSON logs + request ids, Prometheus metrics, health/readiness,
  feature flags (`npm run flags`), security event log + device sign-out, optional Redis, BullMQ/Postgres
  job queue + worker (`npm run worker`), report cache, Dockerfile + compose stack, Kubernetes manifests.
- Item photos + business logo with sharp, local/S3 storage, signed CDN-cacheable URLs (docs/OPERATIONS.md);
  optional Kafka event stream via a transactional outbox (ADR-0009).
- Password reset by email (Resend via env, dev logs the link); `npm run db:cleanup` for a daily cron.
- Tests: `npm test` (96, incl. images, Kafka outbox (real broker test with TEST_KAFKA_BROKERS), ops/flags/queue, encryption, import, stock adjustments, notifications and reminders, role x endpoint matrix, OCR on a real image, AI with a fake model server, real SMTP delivery), `npm run smoke` (27 HTTP checks incl. the mobile flow).

- Security testing rounds 1 and 2: 24 findings fixed with tests, none crossed businesses; open items and
  accepted risks in docs/SECURITY_FINDINGS.md (migrations 020–022). Re-run: `node scripts/security/probe.mjs`,
  `probe2.mjs`, `burst.mjs` against a local server.

**Android app (`mobile/`)**
- Expo SDK 58 app: sign in/up (+ forgot password), businesses, home, sell with exact GST preview, correct a bill, add stock items, vouchers with PDF share and
  cancel, stock, receipts/expenses, parties and ledger statements, reports, invoice scanning
  (on-device ML Kit with server fallback).
- Checks: `npm test`, `npx expo-doctor` (20/20), `npx expo export --platform android` bundles.
- Not yet run on a physical phone (no Android SDK in the cloud container) — see MANUAL_TESTING.md.

**Offline phone app (branch `feature/offline-first-mobile`)**
- The Android app now works with no server (default): local SQLite books, `shared/engine/` accounting
  engine, first-run setup, backup/restore file, optional PIN lock, offline invoice-text parsing. ADR-0011.
- **Rule: any change to voucher, GST, stock or report rules in `lib/services/*.js` must also be made in
  `shared/engine/*.js`.** `test/engine-parity.test.js` (needs Postgres) fails when they disagree.
- Verified on a Windows PC: engine and parity tests, full server tests (118 of 121 pass, 2 skipped; the one
  failure, the report-cache test, uses a UTC date and fails when run in India after midnight, unrelated to
  this change), mobile tests (11), `expo-doctor` 20/20, Android bundle.
- **Verified on an Android 15 emulator (airplane mode on):** first start, create business, add item, sell with GST, restart keeps data, save backup, restore as a new business (same totals), damaged file refused, PIN lock after a minute in the background, wrong PIN refused.
- **Not yet verified:** a real phone; `npm run build` and `npm run smoke`; the status-bar spacing fix on the welcome, login and lock screens (see MANUAL_TESTING); Share / print PDF offline.
- Not built: sync with a server (optional, later), biometric unlock, encryption at rest (SQLCipher),
  reminders/photos/notifications/AI offline.
- Windows note: `scripts/migrate.mjs` now uses `fileURLToPath` so migrations run on Windows.

**Readable for weak eyesight (branch `feature/mobile-accessibility`, not merged):** text bigger (body 17, small 15), all text colours meet WCAG AA in light and dark (`mobile/src/components/theme.js`, tested in `mobile/test/a11y.test.mjs`), outlines 3:1, taps at least 48dp, errors marked with a warning sign and the word Problem, side-by-side boxes stack at large phone text size, TalkBack labels on shared components and billing screens. Checked on the emulator at normal and largest text; real phone and TalkBack checks are in MANUAL_TESTING.

**Docs:** ARCHITECTURE, DATABASE, SECURITY, API, MOBILE, OCR, MANUAL_TESTING, ADRs 0001–0007.
**CI:** `.github/workflows/ci.yml` runs server tests + audit + build, and mobile tests + doctor + bundle.

## Recent changes
- Cash or UPI (branch feature/cash-or-upi-sales): a sale with no customer asks Cash or UPI (default Cash) on the phone and the website. UPI books to a system bank ledger "Bank (UPI)" made on first use in both engines (no migration); vouchers answer with `paidBy`; the bill, PDF and correct-bill follow the choice; old bills are unchanged. Tests: test/cash-or-upi.test.js plus UPI cases in test/engine-parity.test.js.
- Phone fixes round 3 (branch feature/phone-fixes-round3, on top of parity round 2): shared bill PDF is named after the bill number (INV-26-27-2.pdf, shared safeFileName); Money in/out lists customers (in) or suppliers and expenses (out) first, with an "Other accounts" button for capital, loans and refunds, same list on the website (shared/moneyEntry.js); Total shows a dash while a quantity, rate or discount message shows (phone and website). Test: test/phone-fixes-round3.test.js.
- Website/phone parity round 2 (branch feature/web-phone-parity-round2): website Money in/out hides sales, purchase and tax accounts and presets Cash; empty item lines are ignored; Customers & suppliers opens on customers and suppliers with an All accounts chip; voucher detail and ledger list are rows at phone width (tables on wide screens and in print); phone Save bill is grey while a line shows a message (shared lineError in shared/fields.js). Test: test/parity-round2.test.js.
- Phone app (feature/offline-first-mobile): scanned bills are read by the phone alone (no server). Item lines are rebuilt from the reader's text blocks and only trusted when qty x rate = amount and the amounts add up to a printed total (shared/invoiceItems.js). The scan screen shows each line, the bill's own amount, needs "I checked every line" before Save, and has "Enter the purchase by hand instead". Release builds needed ML Kit keep rules (SECURITY_FINDINGS 3.6, 3.7).
- Phone app: "Delete this business" (More, Business and settings; backup offered, exact name typed). New sale and Enter a purchase can add a customer, supplier or item without leaving the bill.
- Phone app: a debug build installs next to the real app as "My Shop Test" (app id in.lintlab.myshop.test, own data) through mobile/plugins/debug-test-app.js. Use `npx expo start --dev-client` and `adb reverse tcp:8081 tcp:8081`.
- Scan benchmark (made-up bills, scripts/ocr-bench.mjs, fixtures in test/fixtures/ocr-bench): see OCR.md. Honest counts on bills the parser was NOT tuned on are low; the confirm step is what protects the books.
- Bills keep the item name, HSN and unit from the day they were made (migration 025 adds item_name, hsn_code, unit_symbol to voucher_items and fills old rows from the current item; the phone engine stores the same fields and falls back to the current item for bills saved before this). Tests: test/engine.test.js and test/vouchers.test.js.
- Browser walkthroughs: correct-walk passes. scan-walk and inventory-walk time out on this PC both with and without this change (checked by stashing it), so they need a look on their own.
- Not done by choice: sync, SQLCipher, backup to a PC, and the native fix for POST redirects (SECURITY_FINDINGS 3.4).

## Resume on your PC
1. `git fetch origin && git checkout claude/zealous-hamilton-jccxrq`
2. `npm install` then `docker compose up -d` then `npm run db:setup`
3. `npm test` then `npm run dev` → http://localhost:3000
4. Mobile: `cd mobile && npm install && npx expo run:android` (see docs/MOBILE.md)

To keep going with Claude Code locally: *"Read docs/HANDOFF.md and continue with the backlog."*

## Backlog (suggested order)
1. Owner decisions in docs/MANUAL_TESTING.md (package id, server URL, open sign-up, legal pages).
2. Configure real email (docs/EMAIL.md) and test AI with your Ollama (docs/AI.md).
4. Mobile: edit stock items, date picker, CSV share. (Offline books are done; optional sync with a server is next.)
5. Tally XML export; importing data from Tally/Excel (CSV and JSON backup exports are done).
6. Done: e-invoice JSON (schema 1.1) per bill and per period. Next: live IRP/GSP connection for IRN + signed QR
   (needs the business's GSP credentials), e-way bill.
7. Done: two-step login + recovery codes, account settings (name, email change, delete), devices on the phone.
8. Optional cloud OCR for low-confidence scans (needs owner consent + data agreement).

## Gotchas
- `DATABASE_URL` must use `shop_app`, never the owner/superuser, or RLS is bypassed.
- Never edit an applied migration; add `007_*.sql`.
- Membership queries must filter `org_id = app_org_id()` (the policy also shows your own rows in other orgs).
- `zod` 4: use `patchOf()` from `lib/validation.js` for PATCH schemas (`.partial()` keeps defaults).
- `shared/` must stay pure JS (runs in Node and Hermes).
- In `mobile/`, install packages with `npx expo install`, not plain npm.
- After the cloud container restarts, Postgres must be started again (`service postgresql start`), and Redis
  (`redis-server --daemonize yes`) and Docker (`dockerd &`) if you use them.
- `next.config.mjs` uses `output: 'standalone'` for Docker; `npm start` still works locally.

- **Server screen (More ? Server, optional):** "Use this server instead of the phone" now first checks that a My Shop server answers at the address (8 second wait). If it does not answer, nothing is saved and the app stays on this phone. The sign-in and sign-up screens always have "Work on this phone instead (no server)", and the books on the phone are never touched by switching.

- **Scan purchase invoice works with no internet (2026-12-22):** the default text reader downloaded its model from Google on first use, which failed offline. A small config plugin (`mobile/plugins/mlkit-bundled.js`) now builds the model into the app. Phone OCR returns a table in separate columns, so `shared/invoiceParser.js` rebuilds item lines when the normal pass finds none (test `test/invoice-columns.test.js`). If no lines are found the screen shows "What the phone read". Needs a new app build (`expo prebuild` was run). Verified on the emulator in airplane mode.
- **More screen** has named sections; list rows draw lines only between rows (`Rows` in `components/ui.js`).
- **Server screen:** reworded; http only on private networks with a warning; no default server address; "Work on this phone instead" always available.

**Home layout and app lock (branch `feature/mobile-home-layout`, from `feature/offline-first-mobile`, not merged):** Home now shows today's sales and the month's figures first, then big New sale and New purchase (typed by hand) buttons, then Receipt, Expense, Scan bill, Customers & suppliers and Reports. All screens use one icon set (`@expo/vector-icons`, Ionicons), the bill screens keep the total and Save at the bottom, and lists have icons (vouchers by type, low stock flagged with a warning sign). App lock can use Android's fingerprint / phone screen lock (new package `expo-local-authentication`, so the phone app needs a new build) or the old app PIN; existing PINs keep working and gain a fingerprint button. If the phone's screen lock is removed later, the app opens rather than locking the owner out (the books are not encrypted at rest anyway). Checked on the emulator with a phone PIN; real fingerprint not yet tried (MANUAL_TESTING 9a).

**Review fixes and Appearance (branches `feature/mobile-ui-review-fixes`, then `feature/mobile-appearance`, 2026-12-22):** More no longer repeats the Home buttons (backup and app lock are near the top); one name per action everywhere (New sale, New purchase, Money in, Money out, Scan bill); softer outlines (still 3:1); disabled Save is solid grey; the voucher chip row scrolls sideways; a friendly date chooser replaces typing YYYY-MM-DD; items without a photo get a tinted monogram. More, Appearance lets the person pick Same as phone (starting choice, same as before), Light, Dark or High contrast; it applies at once and is kept; PDFs stay white. Add a theme by adding its colours to `THEMES` and an entry to `CHOICES` in `mobile/src/components/theme.js` (tests check every theme's contrast).

**Website and phone made to match (branch `feature/match-web-and-mobile-design`, from `fix/appearance-startup-crash`, 2026-12-22):**
- One colour file, `shared/theme.js` (light, dark, high contrast). The phone imports it; the website's `app/theme.css` is generated from it with `node scripts/gen-theme-css.mjs` (a test fails if they differ). New tokens: `outline` (soft edge of cards, chips and secondary buttons), `fill` (tint of secondary buttons and chips), `border` (3:1, only text boxes). WCAG 1.4.11 asks 3:1 for what is needed to find a control; a button or chip is found by its words and tint, a text box is not, so only text boxes keep the strong edge. High contrast keeps strong edges everywhere.
- One word file, `shared/labels.js`: action names (New sale, New purchase, Money in, Money out, Scan bill, Customers & suppliers), plural voucher filters, "22 Dec 2026" dates, "1 pc", "0 entries". Both `format.js` files re-export it.
- Website: same four Appearance choices (Settings, saved in the browser), same names, soft outlines, solid grey disabled buttons, a one-line scrolling filter row.
- Fixes: ".5" and "5." are accepted (phone engine, server); a discount larger than the line gives a reason; if the saved theme cannot load, the phone opens in Light.
- Not run in the cloud (no npm registry there): build, smoke and screen checks were done on the PC only after the go-ahead; see the pull request.
