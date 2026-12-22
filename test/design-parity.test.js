// The website and the phone app must look and read the same: shared colours, names, dates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { themeCss, THEMES, CHOICES } from '../shared/theme.js';
import { ACTION, VOUCHER_FILTERS, date, shortDate, unitLabel, entries, billsLabel } from '../shared/labels.js';

test('app/theme.css is generated from shared/theme.js (run: node scripts/gen-theme-css.mjs)', () => {
  assert.equal(readFileSync(new URL('../app/theme.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), themeCss());   // Windows may check files out with CRLF
});
test('every theme choice has colours, and the website defines a theme for each', () => {
  const css = themeCss();
  for (const c of CHOICES) if (c.id !== 'system') { assert.ok(THEMES[c.id], c.id); assert.ok(css.includes(`[data-theme="${c.id}"]`), c.id); }
});
test('the website stylesheet takes its colours only from the shared variables (no second set of hex colours for the theme)', () => {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.ok(!/^\s*--(bg|surface|ink|brand|line):\s*#/m.test(css), 'colour variables must come from theme.css');
});
test('shared words and dates', () => {
  assert.equal(date('2026-12-22'), '22 Dec 2026');
  assert.equal(shortDate('2026-12-22', '2026-12-30'), '22 Dec');
  assert.equal(shortDate('2025-12-22', '2026-12-30'), '22 Dec 2025');
  assert.equal(date(null), '');
  assert.equal(unitLabel(1, 'pcs'), 'pc');
  assert.equal(unitLabel(2, 'pcs'), 'pcs');
  assert.equal(unitLabel(1, 'kg'), 'kg');
  assert.equal(entries(0), '0 entries');
  assert.equal(entries(1), '1 entry');
  assert.equal(billsLabel(1), '1 bill');
  assert.deepEqual(VOUCHER_FILTERS.map((f) => f[1]), ['All', 'Sales', 'Purchases', 'Receipts', 'Payments']);
  assert.equal(ACTION.purchase, 'New purchase');
});
test('the website uses the shared action names', () => {
  const layout = readFileSync(new URL('../app/o/[orgId]/layout.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../app/o/[orgId]/page.js', import.meta.url), 'utf8');
  for (const k of ['ACTION.sale', 'ACTION.vouchers', 'ACTION.stock', 'ACTION.parties', 'ACTION.reports']) assert.ok(layout.includes(k), k);
  for (const k of ['ACTION.sale', 'ACTION.purchase', 'ACTION.receipt', 'ACTION.payment']) assert.ok(home.includes(k), k);
});
