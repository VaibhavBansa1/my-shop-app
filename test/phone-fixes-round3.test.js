// Round 3 phone fixes: PDF file name, Money in/out account lists, Total dash while a line shows a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { safeFileName } from '../shared/labels.js';
import { moneyParties } from '../shared/moneyEntry.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('safeFileName turns a bill number into a file name', () => {
  assert.equal(safeFileName('INV/26-27/2'), 'INV-26-27-2');
  assert.equal(safeFileName('RCT\\26-27: 1?'), 'RCT-26-27-1');
  assert.equal(safeFileName('../../etc/passwd'), 'etc-passwd');
  assert.equal(safeFileName(''), 'bill');
  assert.equal(safeFileName('x'.repeat(200)).length, 60);
});

const L = (name, groupCode) => ({ id: name, name, groupCode });
const ledgers = [L('Rent', 'indirect_expenses'), L('Capital', 'capital_account'), L('Zed Customer', 'sundry_debtors'), L('Amit', 'sundry_debtors'),
  L('Sales', 'sales_accounts'), L('Input CGST', 'duties_taxes'), L('Cash', 'cash_in_hand'), L('Shree Supplier', 'sundry_creditors'), L('Bank Loan', 'loans')];

test('money in lists customers by default; Other accounts adds capital and loans, customers first', () => {
  assert.deepEqual(moneyParties('receipt', ledgers).map((l) => l.name), ['Amit', 'Zed Customer']);
  const all = moneyParties('receipt', ledgers, true).map((l) => l.name);
  assert.deepEqual(all.slice(0, 2), ['Amit', 'Zed Customer']);
  assert.ok(all.includes('Capital') && all.includes('Bank Loan') && all.includes('Shree Supplier'));
  assert.ok(!all.includes('Sales') && !all.includes('Input CGST') && !all.includes('Cash'));
});

test('money out lists suppliers and expenses by default', () => {
  assert.deepEqual(moneyParties('payment', ledgers).map((l) => l.name), ['Rent', 'Shree Supplier']);
  assert.ok(moneyParties('payment', ledgers, true).some((l) => l.name === 'Capital'));
});

test('phone and website both use the shared list and keep a way to other accounts', () => {
  assert.match(read('mobile/src/app/entry.js'), /moneyParties\(type, all, showOther\)/);
  assert.match(read('app/o/[orgId]/vouchers/new/page.js'), /moneyParties\(type, ledgers, showOther\)/);
});

test('Total shows a dash while a line shows a message', () => {
  for (const f of ['mobile/src/app/(tabs)/sell.js', 'mobile/src/app/purchase.js']) assert.match(read(f), /total=\{inv && !badLine \?/, f);
  assert.match(read('app/o/[orgId]/vouchers/new/page.js'), /badLine \? '—'/);
});

test('shared PDF is named after the bill number', () => {
  const s = read('mobile/src/app/voucher/[id].js');
  assert.match(s, /safeFileName\(v\.data\.label\)/);
  assert.match(s, /\.pdf`/);
});
