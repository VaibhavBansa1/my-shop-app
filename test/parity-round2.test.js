// Website and phone must agree on the money-in/out lists, empty bill lines and the Save button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lineError } from '../shared/fields.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('lineError: empty lines are ignored, bad numbers are reported', () => {
  assert.equal(lineError({ stockItemId: '', qty: '1.5', rate: 'x', discount: '' }, null), null);
  assert.equal(lineError({ stockItemId: 'a', qty: '2', rate: '10', discount: '' }, { unitDecimals: 0 }), null);
  assert.match(lineError({ stockItemId: 'a', qty: '0.5', rate: '10', discount: '' }, { unitDecimals: 0 }), /whole number/);
  assert.ok(lineError({ stockItemId: 'a', qty: '1', rate: '10', discount: '50' }, { unitDecimals: 0 }));
});

test('phone Save is greyed while a line shows a message', () => {
  for (const f of ['mobile/src/app/(tabs)/sell.js', 'mobile/src/app/purchase.js']) {
    const s = read(f);
    assert.match(s, /badLine/, f);
    assert.match(s, /disabled=\{[^}]*badLine/, f);
  }
});

test('website money in/out hides sales, purchase and tax accounts and presets Cash', () => {
  const s = read('app/o/[orgId]/vouchers/new/page.js');
  assert.match(read('shared/moneyEntry.js'), /HIDDEN_FOR_MONEY = \['sales_accounts', 'purchase_accounts', 'duties_taxes'\]/);
  assert.match(s, /ledgerOptions\(moneyList\)/);
  assert.match(s, /code === 'cash'/);
});

test('website ignores empty item lines like the phone', () => {
  const s = read('app/o/[orgId]/vouchers/new/page.js');
  assert.doesNotMatch(s, /<select required value=\{l\.stockItemId\}/);
  assert.match(s, /Choose at least one item/);
});

test('website customers list starts on customers and suppliers, with All accounts one tap away', () => {
  const s = read('app/o/[orgId]/ledgers/page.js');
  assert.match(s, /useState\('parties'\)/);
  assert.match(s, /'All accounts'/);
  assert.match(s, /only-narrow/);
});

test('printed voucher gets the full table, not phone cards', () => {
  assert.match(read('app/globals.css'), /@media print \{[^]*?\.only-narrow \{ display: none !important; \}/);
});
