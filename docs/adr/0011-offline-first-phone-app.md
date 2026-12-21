# ADR-0011: The phone app works offline on its own; the server is optional

**Status:** Accepted
**Date:** 2026-12-21
**Deciders:** Vaibhav Bansal (owner)

## Context
A shop owner may have no server, or no internet in the shop. The phone app used to be only a window onto
the server: with no network it could not even sign in. The owner wants the phone to be fully usable by
itself, with a server (sync) as a later, optional extra.

## Decision
- The phone keeps its own books in SQLite (`expo-sqlite`), one row per master or voucher, written in a
  transaction per change.
- The accounting rules (double entry, gap-free numbering per type and financial year, GST split, stock
  movement, all reports) are written once more as plain JavaScript in `shared/engine/` and run on the phone.
- The app calls `api.get/post` exactly as before. In offline mode (the default) those calls are answered by
  `mobile/src/data/localBackend.js` instead of the network. Screens did not need rewriting.
- The server stays the reference. `test/engine-parity.test.js` builds the same business on the server
  (Postgres) and in the engine and compares every voucher and report. A rule changed on one side only
  makes that test fail.
- No account, email or cloud is needed. Backup is a file the person saves and restores themselves.
  Restoring never overwrites an existing business.

## Consequences
- Rule changes must be made twice (`lib/services/*.js` and `shared/engine/*.js`); the parity test catches a miss.
- Server-only features (reminders by WhatsApp/SMS, item photos, notifications, AI summary, team members)
  show a plain "needs a server" message in offline mode.
- The whole business is loaded in memory when opened. Fine for a shop's data; measure on a real phone
  before promising more than tens of thousands of vouchers.
- Sync (optional, later) must merge by voucher id; vouchers are append-only, which keeps this simple.
