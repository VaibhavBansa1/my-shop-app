# Android app (Expo)

Folder: `mobile/`. Expo SDK 58, React Native 0.88, Expo Router.

**Works offline by default.** The books are stored on the phone (SQLite) and every screen below works with no
internet and no server. A My Shop server is optional (More → Server) and is not needed. See
[ADR-0011](adr/0011-offline-first-phone-app.md). Sync between phone and server is not built yet.

## Offline mode
- First start: enter your name, then create your business. No account, email or password.
- **Backup & restore** (More): saves one JSON file with the whole business (share it to a pen drive, WhatsApp,
  email). Restoring adds it as a *new* business and never overwrites; a damaged or edited file is refused.
- **App lock** (More): optional 4 to 8 digit PIN, asked at start and after a minute in the background; wrong
  tries wait 30 s, 1 min, 2 min… up to 15 min. Forgot the PIN: reinstall and restore from a backup.
- Scanning: with the installed app (not Expo Go) the text is read on the phone and parsed on the phone.
- Needs a server, so shows "needs a server" offline: reminders, item photos, notifications, AI summary.
- Code: `mobile/src/data/` (local backend and SQLite store), `shared/engine/` (accounting rules).
- Storage is private to the app (`allowBackup: false`), not encrypted at rest yet (SQLCipher is a possible next step).

## What it does
- Sign in / create account (server mode), choose or create a business (all businesses you belong to).
- **Home:** today's and this month's sales, cash & bank, stock value, low stock.
- **Sell:** pick customer (or cash), add items, live GST total computed with the *same* code as the
  server (`shared/gst.js`), save, then share the bill as a PDF (WhatsApp, email, print).
- **Vouchers:** list and filter, open any voucher, share PDF, cancel with a reason (accountants+).
- **Stock:** search, low-stock filter.
- **More:** receive money, pay/expense, scan purchase invoice, customers & suppliers (with ledger
  statements and balances), reports (P&L, receivables, payables, GST, stock), switch business,
  server address, sign out.
- Team management, settings, full masters and the balance sheet stay on the website.

## Run it on your phone (development)
On-device OCR is a native module, so it needs a **development build** (Expo Go works for everything
except on-phone OCR; scanning then falls back to the server automatically).

1. Install Node 22.13+ (the Expo SDK 58 build tools need it), Android Studio (SDK + an emulator, or a phone with USB debugging).
2. Start the web server on your PC (see the root README) and note your PC's Wi-Fi IP, e.g. `192.168.1.20`.
   Start it with `npm run dev -- -H 0.0.0.0` so the phone can reach it. (`APP_ORIGIN` does not matter for the app: it uses bearer tokens.)
3. In `mobile/`:

```bash
npm install
```

```bash
npx expo run:android
```

4. In the app, tap **Server** on the sign-in screen and enter `http://192.168.1.20:3000`.

## Build an installable APK
Using EAS (Expo's build service; free tier is enough):

```bash
npx eas-cli@latest build --profile preview --platform android
```

For Play Store: `--profile production` makes an `.aab`. Before that, set `extra.apiUrl` in
`mobile/app.json` to your real https server address and bump `android.versionCode`.

Or locally with Android Studio: `npx expo prebuild --platform android`, then open `mobile/android`.

## Permissions (checked by generating the Android project)
| Permission | Why | Where it comes from |
|---|---|---|
| Internet | talk to your server | always |
| Camera | scan supplier invoices; asked the first time you tap **Take photo**, with the message "My Shop uses the camera to scan supplier invoices. Photos are not stored." If refused permanently, the app offers to open phone Settings | merged from `expo-image-picker` (configured in `app.json`) |
| Vibrate | haptic feedback (no prompt) | React Native |
| Notifications (Android 13+) | only if you turn on alerts on the phone (see docs/NOTIFICATIONS.md) | asked when enabling |

Blocked on purpose: microphone, storage read/write (the system photo picker needs no permission), and
"draw over other apps". `mobile/test/config.test.mjs` fails if this setup changes.

## Security notes
- Token in SecureStore (Android Keystore), `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; never cookies (`credentials: 'omit'`).
- Server address must be `https://`; `http://` only for private LAN addresses during testing.
  Release builds block cleartext HTTP by default on Android anyway.
- `allowBackup: false` so app data is not copied to cloud backups; microphone and storage permissions blocked.
- Printed/shared invoices are generated from escaped HTML with a deny-all CSP.
- A 401 from the server clears the token and returns to sign-in.

## Tests and checks
```bash
cd mobile && npm test
```
```bash
cd mobile && npx expo-doctor
```
```bash
cd mobile && npx expo export --platform android
```
The root `npm run smoke` also replays the app's API calls (bearer sign-up, sale, expense, both OCR paths).

## Known limits
- `npm audit` in `mobile/` reports moderate issues in Expo's **build tooling** (minimatch via the CLI),
  not in code shipped inside the app. Re-check after Expo patch releases.
- Offline books are loaded into memory when a business is opened; not yet measured on a real phone with very large books.
- No sync yet (planned, optional): vouchers are append-only, which keeps it simple.
- Dates are typed as YYYY-MM-DD in two screens; a date picker is a planned polish item.
- Scanning: offline reader quality drops on blurry, tilted or dark photos and on discount-column or two-line bills (see OCR.md). Check every line before saving, or type the purchase in.
- A debug build can be installed next to the real app as My Shop Test for trying changes (see HANDOFF.md).
