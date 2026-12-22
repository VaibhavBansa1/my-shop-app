// Node tests for the app's pure modules (no React Native runtime needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateServerUrl } from '../src/lib/url.js';
import { invoiceHtml, esc } from '../src/lib/invoiceHtml.js';
import { computeInvoice } from '../../shared/gst.js';

test('server address: https anywhere, http only on local network', () => {
  assert.deepEqual(validateServerUrl('https://shop.example.com/some/path'), { ok: true, url: 'https://shop.example.com' });
  assert.equal(validateServerUrl('http://192.168.1.20:3000').ok, true);
  assert.equal(validateServerUrl('http://10.0.0.5:3000').ok, true);
  assert.equal(validateServerUrl('http://example.com').ok, false, 'plain http to the internet is refused');
  assert.equal(validateServerUrl('http://192.168.1.20.evil.com').ok, false);
  assert.equal(validateServerUrl('https://user:pw@example.com').ok, false);
  assert.equal(validateServerUrl('javascript:alert(1)').ok, false);
  assert.equal(validateServerUrl('not a url').ok, false);
});

test('invoice HTML escapes every user-provided value', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = invoiceHtml({ name: evil, legalName: '', address: '"><script>x()</script>', gstin: null }, {
    type: 'sales', label: 'INV/26-27/1', date: '2026-11-01', partyName: evil, placeOfSupply: '23', status: 'posted',
    items: [{ name: evil, hsnCode: '1006', qty: 1, unit: 'pcs', rate: 10, taxableValue: 10, gstRate: 0, cgst: 0, sgst: 0, igst: 0 }],
    entries: [], taxableTotal: 10, taxTotal: 0, roundOff: 0, total: 10, narration: evil,
  });
  assert.ok(!html.includes('<img'), 'no raw tags from data');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes("default-src 'none'"), 'print view has a restrictive CSP');
  assert.equal(esc(`a&b<'"`), 'a&amp;b&lt;&#39;&quot;');
});

test('the app previews totals with the exact server GST maths', () => {
  const inv = computeInvoice([{ qtyMilli: 2000, ratePaise: 51000, gstRateBp: 500 }, { qtyMilli: 3000, ratePaise: 8900, gstRateBp: 1800 }], { interState: false });
  assert.equal(inv.total, 138600); // Rs 1,386.00 — same invoice the website produced in the browser test
});

test('invoice logo URL is escaped and allowed only from its own origin', () => {
  const html = invoiceHtml({ name: 'S', gstin: null }, { type: 'sales', label: 'INV/1', date: '2026-11-01', status: 'posted', items: [], entries: [], total: 1, taxableTotal: 1, taxTotal: 0, roundOff: 0 },
    { logoUrl: 'https://shop.example.in/api/img/org/x/y.webp?e=1&s="><script>' });
  assert.ok(html.includes("img-src https://shop.example.in"));
  assert.ok(!html.includes('"><script>'));
});

test('http is accepted only on the private ranges a home or office network uses', () => {
  for (const ok of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://10.1.2.3', 'http://192.168.0.1:3000', 'http://192.168.255.254',
    'http://172.16.0.1', 'http://172.20.4.4', 'http://172.31.255.1']) assert.equal(validateServerUrl(ok).ok, true, ok);
  for (const bad of ['http://172.15.0.1', 'http://172.32.0.1', 'http://8.8.8.8', 'http://192.169.1.1', 'http://11.0.0.1', 'http://100.64.0.1',
    'http://192.168.1.5.evil.com', 'http://localhost.evil.com', 'http://10.0.0.1.nip.io', 'http://[::1]:3000', 'http://mypc.local:3000', 'ftp://192.168.1.5']) assert.equal(validateServerUrl(bad).ok, false, bad);
  assert.equal(validateServerUrl('https://8.8.8.8').ok, true, 'https is fine anywhere');
});

test('no built-in server address: the shipped placeholder is never used, redirects and outside pictures are refused', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(read('../src/lib/config.js'), /your-domain\/i\.test\(SHIPPED\) \? ''/, 'placeholder becomes an empty address');
  assert.match(read('../src/lib/api.js'), /new URL\(res\.url\)\.origin !== new URL\(base\)\.origin/, 'a redirect to another host is rejected');
  assert.match(read('../src/lib/images.js'), /u\.startsWith\(`\$\{serverUrl\}\/`\)/, 'pictures only from the saved server');
});
test('release builds keep the on-phone reader (ML Kit) from being stripped, and a purchase can be typed in by hand', async () => {
  const { readFileSync } = await import('node:fs');
  const plugin = readFileSync(new URL('../plugins/mlkit-bundled.js', import.meta.url), 'utf8');
  assert.match(plugin, /-keep class com\.google\.mlkit\.\*\* \{ \*; \}/);
  assert.match(plugin, /ComponentRegistrar/);
  const layout = readFileSync(new URL('../src/app/_layout.js', import.meta.url), 'utf8');
  assert.match(layout, /name="purchase"/);
  const home = readFileSync(new URL('../src/app/(tabs)/home.js', import.meta.url), 'utf8');
  assert.match(home, /New purchase/);   // typing a purchase in lives on Home (More no longer repeats it)
});
test('a scanned purchase cannot be saved until the person confirms every line, and can switch to typing it in', async () => {
  const { readFileSync } = await import('node:fs');
  const scan = readFileSync(new URL('../src/app/scan.js', import.meta.url), 'utf8');
  assert.match(scan, /I checked every line/);
  assert.match(scan, /disabled=\{checked !== 'yes'/);
  assert.match(scan, /Use New purchase \(type it in\) instead/);
  assert.match(scan, /On the bill: amount/);
});
test('bill screens let you add a customer, supplier or item without leaving, and the empty box reads as a prompt', async () => {
  const { readFileSync } = await import('node:fs');
  const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const ui = rd('../src/components/ui.js');
  assert.match(ui, /create\.render\(/);
  assert.match(ui, /clearLabel/);
  for (const p of ['../src/app/purchase.js', '../src/app/(tabs)/sell.js']) {
    const src = rd(p);
    assert.match(src, /QuickItem/);
    assert.match(src, /QuickParty/);
    assert.match(src, /create=\{add/);
    assert.match(src, /Choose a (supplier|customer), or leave for a cash/);
    assert.doesNotMatch(src, /Add items (under Stock|on the website)/, 'no dead-end message');
  }
  const quick = rd('../src/components/QuickCreate.js');
  assert.match(quick, /Add a new item/);
  assert.match(quick, /sundry_creditors|kind/);
});test('Home puts the daily jobs within reach: sale, purchase by hand, receipt, expense, scan, parties and reports', async () => {
  const { readFileSync } = await import('node:fs');
  const home = readFileSync(new URL('../src/app/(tabs)/home.js', import.meta.url), 'utf8');
  for (const t of ['New sale', 'New purchase', 'Money in', 'Money out', 'Scan bill', 'Customers & suppliers', 'Reports']) assert.ok(home.includes(`"${t}"`) || home.includes(t), t);
  assert.match(home, /voucher\.create\.purchase.*New purchase/, '+ Purchase is only shown to people allowed to enter purchases');
});
test('app lock offers the phone\'s fingerprint or screen lock, keeps an existing PIN working, and never locks the owner out', async () => {
  const { readFileSync } = await import('node:fs');
  const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const lib = rd('../src/lib/applock.js');
  assert.match(lib, /export async function lockKind[\s\S]*hasPin\(\)\) return 'pin'/, 'an app PIN set earlier still counts as the lock');
  assert.match(lib, /enableDeviceLock[\s\S]*phoneLockReady[\s\S]*askPhone/, 'turning it on needs a phone screen lock and proves it works first');
  const gate = rd('../src/components/LockGate.js');
  assert.match(gate, /phoneLockReady\(\)\)\) \{ setState\('open'\)/, 'screen lock removed from the phone: the app opens instead of locking out');
  assert.match(gate, /Unlock with fingerprint/);
  assert.match(gate, /Or type your PIN/, 'the app PIN stays as the fallback');
});

import { step, daysIn } from '../src/lib/dates.js';
import { shortDate, unitLabel, entries, billsLabel } from '../src/lib/format.js';
test('date picker steps stay on real dates', () => {
  assert.equal(step('2026-01-31', 'month', 1), '2026-02-28');
  assert.equal(step('2028-01-31', 'month', 1), '2028-02-29');
  assert.equal(step('2026-12-31', 'day', 1), '2027-01-01');
  assert.equal(step('2026-01-01', 'day', -1), '2025-12-31');
  assert.equal(step('2026-12-15', 'month', 1), '2027-01-15');
  assert.equal(step('2199-06-01', 'year', 5), '2199-06-01');
  assert.equal(daysIn(2026, 2), 28);
});
test('short dates, singular units and counts read naturally', () => {
  assert.equal(shortDate('2026-12-22', '2026-12-30'), '22 Dec');
  assert.match(shortDate('2025-12-22', '2026-12-30'), /22 Dec 2025/);
  assert.equal(unitLabel(1, 'pcs'), 'pc'); assert.equal(unitLabel(2, 'pcs'), 'pcs'); assert.equal(unitLabel(1, 'kg'), 'kg');
  assert.equal(entries(0), '0 entries'); assert.equal(entries(1), '1 entry'); assert.equal(billsLabel(1), '1 bill');
});
test('More no longer repeats the Home buttons, so backup and app lock sit near the top', async () => {
  const { readFileSync } = await import('node:fs');
  const more = readFileSync(new URL('../src/app/(tabs)/more.js', import.meta.url), 'utf8');
  for (const gone of ['Receive money', 'Pay / expense', 'Enter a purchase', 'Scan purchase invoice', 'Customers & suppliers', '"Reports"']) assert.ok(!more.includes(gone), gone);
  assert.ok(more.indexOf('Backup & restore') < more.indexOf('Switch business'));
});
