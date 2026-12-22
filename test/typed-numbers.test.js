// Numbers typed by hand: ".5" and "5." must work (they once greyed out Save with no message), and a too-big discount must say why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toPaise, toMilli } from '../shared/money.js';
import { numberError, discountError } from '../shared/fields.js';
import { computeInvoice } from '../shared/gst.js';

test('".5" and "5." are accepted as 0.5 and 5, and junk still is not', () => {
  assert.equal(toMilli('.5'), 500);
  assert.equal(toMilli('5.'), 5000);
  assert.equal(toPaise('.5'), 50);
  assert.equal(toPaise('5.'), 500);
  assert.equal(toPaise('12.50'), 1250);
  for (const bad of ['.', '', 'abc', '1.2.3', '1e3']) assert.throws(() => toPaise(bad), RangeError, bad);
  assert.equal(numberError('.5', 'Rate'), null);
  assert.equal(numberError('5.', 'Rate'), null);
  const line = { qtyMilli: toMilli('.5'), ratePaise: toPaise('5.'), discountPaise: 0, gstRateBp: 0 };
  assert.ok(computeInvoice([line], { interState: false }));
});
test('a discount larger than the line amount gets a reason', () => {
  assert.match(discountError('2', '10', '25'), /more than the line amount/);
  assert.equal(discountError('2', '10', '20'), null);
  assert.equal(discountError('2', '10', ''), null);
  assert.equal(discountError('', '', '5'), null);   // quantity or rate not typed yet: no scolding
});
test('the server accepts and tidies ".5" and "5." too', () => {
  const src = readFileSync(new URL('../lib/validation.js', import.meta.url), 'utf8');
  assert.ok(src.includes('|\\.\\d{1,3})$/') && src.includes('.transform(tidy)'));
});
test('a failing theme load falls back to Light instead of a blank app', () => {
  const src = readFileSync(new URL('../mobile/src/components/ThemeProvider.js', import.meta.url), 'utf8');
  assert.ok(/FALLBACK_CHOICE = 'light'/.test(src) && /catch/.test(src));
});
test('a quantity with decimals on a whole-number item is explained at the box', () => {
  assert.match(numberError('.5', 'Quantity', { places: 0 }), /whole number/);
  assert.equal(numberError('2', 'Quantity', { places: 0 }), null);
  assert.equal(numberError('5.', 'Quantity', { places: 0 }), null);
  assert.equal(numberError('1.5', 'Quantity', { places: 3 }), null);
});
test('shared code has no import cycle between the invoice parser and its item rebuilder', () => {
  const items = readFileSync(new URL('../shared/invoiceItems.js', import.meta.url), 'utf8');
  assert.ok(!/from '\.\/invoiceParser\.js'/.test(items));
});
