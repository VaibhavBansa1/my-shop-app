// The offline engine (shared/engine) on its own: no database needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Books } from '../shared/engine/books.js';
import { runReport } from '../shared/engine/reports.js';
import { PRIMARY_GROUPS, SUB_GROUPS, SYSTEM_LEDGERS, UNITS } from '../shared/engine/seed.js';

const NOW = new Date('2026-08-15T10:00:00');
let n = 0;
const newId = () => `id-${++n}`;
function shop(over = {}) {
  const b = Books.create({ name: 'Test Shop', gstin: '23ABCDE1234F1Z8', fyStartMonth: 4, booksFrom: '2026-04-01', ...over }, { name: 'Owner' }, { newId, now: () => NOW });
  const unit = b.listUnits().find((u) => u.symbol === 'pcs').id;
  const item = b.createItem({ name: 'Soap', unitId: unit, gstRate: '18', salePrice: '100', purchasePrice: '60', openingQty: '10', openingRate: '60' });
  const cust = b.createLedger({ name: 'Ravi', groupId: b.listGroups().find((g) => g.code === 'sundry_debtors').id, stateCode: '23' });
  const other = b.createLedger({ name: 'Delhi Mart', groupId: b.listGroups().find((g) => g.code === 'sundry_debtors').id, gstin: '07AAACR5055K1Z9' });
  return { b, unit, item, cust, other };
}

test('seed matches the server migration (groups, ledgers, units)', () => {
  const sql = readFileSync(new URL('../db/migrations/002_seed_function.sql', import.meta.url), 'utf8');
  for (const [code, name] of [...PRIMARY_GROUPS, ...SUB_GROUPS, ...SYSTEM_LEDGERS]) assert.ok(sql.includes(`'${code}'`) && sql.includes(`'${name}'`), `${code} / ${name}`);
  for (const [symbol, name, dec] of UNITS) assert.ok(new RegExp(`'${symbol}',\\s+'${name}',\\s+${dec}`).test(sql), symbol);
  assert.equal((sql.match(/\(p_org, '/g) ?? []).length, UNITS.length);
});

test('a same-state sale splits CGST/SGST, rounds to the rupee, numbers INV/26-27/1 and moves stock', () => {
  const { b, item, cust } = shop();
  const v = b.createVoucher({ type: 'sales', date: '2026-08-15', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '3', rate: '99.99' }] });
  assert.equal(v.label, 'INV/26-27/1');
  assert.equal(v.taxableTotal, 299.97);
  assert.equal(v.total, 354); // 299.97 + 53.99 tax (18% of 299.97) = 353.96 -> 354
  assert.equal(v.roundOff, 0.04);
  const sum = v.entries.reduce((a, e) => a + Math.round(e.debit * 100) - Math.round(e.credit * 100), 0);
  assert.equal(sum, 0, 'entries balance');
  assert.ok(v.entries.some((e) => e.ledgerName === 'Output CGST') && v.entries.some((e) => e.ledgerName === 'Output SGST'));
  assert.equal(b.listItems()[0].stockQty, 7);
});

test('a sale to another state uses IGST; no GSTIN means no GST at all', () => {
  const { b, item, other } = shop();
  const v = b.createVoucher({ type: 'sales', date: '2026-08-15', partyLedgerId: other.id, items: [{ stockItemId: item.id, qty: '1', rate: '100' }] });
  assert.ok(v.entries.some((e) => e.ledgerName === 'Output IGST') && !v.entries.some((e) => e.ledgerName === 'Output CGST'));
  const p = shop({ gstin: null, stateCode: null });
  const w = p.b.createVoucher({ type: 'sales', date: '2026-08-15', items: [{ stockItemId: p.item.id, qty: '1', rate: '100' }] });
  assert.equal(w.total, 100);
  assert.equal(w.entries.length, 2);
});

test('numbers are gap-free per type and financial year; a new FY restarts at 1', () => {
  const { b, item } = shop();
  const mk = (date) => b.createVoucher({ type: 'sales', date, items: [{ stockItemId: item.id, qty: '1', rate: '10' }] }).label;
  assert.equal(mk('2026-08-01'), 'INV/26-27/1');
  assert.equal(mk('2026-08-02'), 'INV/26-27/2');
  b.now = () => new Date('2027-04-02T10:00:00');
  assert.equal(mk('2027-04-01'), 'INV/27-28/1');
});

test('a failed save changes nothing (no number used, nothing stored)', () => {
  const { b, item } = shop();
  assert.throws(() => b.createVoucher({ type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '1', rate: '' }] }), /rate/);
  assert.throws(() => b.createVoucher({ type: 'sales', date: '2026-03-01', items: [{ stockItemId: item.id, qty: '1', rate: '1' }] }), /before the books start/);
  assert.equal(b.state.vouchers.length, 0);
  assert.equal(b.createVoucher({ type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '1', rate: '10' }] }).number, 1);
});

test('cancel, correct, and same idempotency key does not duplicate', () => {
  const { b, item } = shop();
  const body = { type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '2', rate: '50' }] };
  const v = b.createVoucher(body, { idempotencyKey: 'k1' });
  assert.equal(b.createVoucher(body, { idempotencyKey: 'k1' }).id, v.id);
  assert.equal(b.state.vouchers.length, 1);
  const fix = b.createVoucher({ ...body, items: [{ stockItemId: item.id, qty: '1', rate: '50' }], replacesVoucherId: v.id });
  assert.equal(b.getVoucher(v.id).status, 'cancelled');
  assert.match(b.getVoucher(v.id).cancelReason, /replaced by INV\/26-27\/2/);
  assert.equal(b.listItems()[0].stockQty, 9);
  assert.throws(() => b.cancelVoucher(v.id, 'x'), /already cancelled/);
  b.cancelVoucher(fix.id, 'mistake');
  assert.equal(b.listItems()[0].stockQty, 10);
});

test('receipts need cash/bank; unbalanced journals are refused; duplicate supplier bill is refused', () => {
  const { b, item, cust } = shop();
  const cash = b.listLedgers().find((l) => l.code === 'cash').id;
  assert.throws(() => b.createVoucher({ type: 'receipt', date: '2026-08-15', entries: [{ ledgerId: cust.id, debit: '5' }, { ledgerId: b.listLedgers().find((l) => l.code === 'rent').id, credit: '5' }] }), /cash or bank/);
  assert.throws(() => b.createVoucher({ type: 'journal', date: '2026-08-15', entries: [{ ledgerId: cash, debit: '5' }, { ledgerId: cust.id, credit: '4' }] }), /equal/);
  const sup = b.createLedger({ name: 'Supplier', groupId: b.listGroups().find((g) => g.code === 'sundry_creditors').id });
  const buy = { type: 'purchase', date: '2026-08-15', partyLedgerId: sup.id, reference: 'B-1', items: [{ stockItemId: item.id, qty: '5', rate: '60' }] };
  b.createVoucher(buy);
  assert.throws(() => b.createVoucher(buy), /already entered/);
});

test('reports tie out: trial balance and balance sheet balance, P&L profit matches', () => {
  const { b, item, cust } = shop();
  const cash = b.listLedgers().find((l) => l.code === 'cash').id;
  const sup = b.createLedger({ name: 'Supplier', groupId: b.listGroups().find((g) => g.code === 'sundry_creditors').id });
  b.createVoucher({ type: 'purchase', date: '2026-08-01', partyLedgerId: sup.id, items: [{ stockItemId: item.id, qty: '20', rate: '60' }] });
  b.createVoucher({ type: 'sales', date: '2026-08-10', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '5', rate: '100' }] });
  b.createVoucher({ type: 'receipt', date: '2026-08-11', entries: [{ ledgerId: cash, debit: '200' }, { ledgerId: cust.id, credit: '200' }] });
  b.createVoucher({ type: 'payment', date: '2026-08-12', entries: [{ ledgerId: b.listLedgers().find((l) => l.code === 'rent').id, debit: '50' }, { ledgerId: cash, credit: '50' }] });
  const tb = runReport(b, 'trial-balance');
  // Opening stock (10 x 60) is a debit with no capital ledger entered, shown as the opening difference, like the server.
  assert.equal(tb.differenceInOpening, 600);
  assert.equal(Math.round((tb.totalDebit - tb.totalCredit) * 100), 60000);
  const bs = runReport(b, 'balance-sheet');
  assert.equal(bs.totalAssets, bs.totalLiabilities);
  const pl = runReport(b, 'profit-loss');
  assert.equal(bs.netProfit, pl.netProfit);
  assert.equal(runReport(b, 'outstanding').total, 590 - 200);
  const st = runReport(b, 'ledger', { ledger: cust.id });
  assert.equal(st.closing, 390);
  assert.equal(st.lines.length, 2);
  const g = runReport(b, 'gst-summary');
  assert.equal(g.outputTax, 90);
  assert.equal(runReport(b, 'dashboard').today.sales, 0);
  assert.equal(runReport(b, 'stock-summary').items[0].qty, 25);
});

test('every change is reported to onChange once, and a failed change reports nothing', () => {
  const ops = [];
  const b = Books.create({ name: 'S', booksFrom: '2026-04-01' }, { name: 'O' }, { newId, now: () => NOW, onChange: (o) => ops.push(o) });
  const unit = b.listUnits()[0].id;
  b.createItem({ name: 'A', unitId: unit });
  assert.equal(ops.length, 1);
  assert.throws(() => b.createItem({ name: 'A', unitId: unit }), /already exists/);
  assert.equal(ops.length, 1);
});

test('backup round trip keeps the books identical; a damaged backup is refused', async () => {
  const { makeBackup, readBackup } = await import('../shared/engine/backup.js');
  const { b, item, cust } = shop();
  b.createVoucher({ type: 'sales', date: '2026-08-15', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '2', rate: '100' }] });
  const text = JSON.stringify(makeBackup(b.state, NOW));
  const back = new Books(readBackup(text), { newId, now: () => NOW });
  assert.deepEqual(runReport(back, 'trial-balance'), runReport(b, 'trial-balance'));
  assert.equal(back.createVoucher({ type: 'sales', date: '2026-08-16', items: [{ stockItemId: item.id, qty: '1', rate: '10' }] }).number, 2);
  assert.throws(() => readBackup('nope'), /not a My Shop backup/);
  const bad = JSON.parse(text); bad.state.vouchers[0].entries[0].amount += 1;
  assert.throws(() => readBackup(JSON.stringify(bad)), /does not balance/);
});

test('invoice text becomes a purchase draft matched to your items', async () => {
  const { draftFromText } = await import('../shared/engine/ocrDraft.js');
  const { b } = shop();
  const d = draftFromText(b, 'TAX INVOICE\nInvoice No: AB-12\nSoap 3401 2 pcs 60.00 120.00\nTotal 141.60');
  assert.ok(Array.isArray(d.items));
  assert.equal(d.ocr.engine, 'device');
});

test('renaming an item does not change bills already made (name, HSN and unit are kept on the bill)', () => {
  const { b, item, cust } = shop();
  b.updateItem(item.id, { hsnCode: '3401' });
  const v = b.createVoucher({ type: 'sales', date: '2026-08-15', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '1', rate: '100' }] });
  b.updateItem(item.id, { name: 'Soap Premium', hsnCode: '9999' });
  const old = b.getVoucher(v.id).items[0];
  assert.equal(old.name, 'Soap');
  assert.equal(old.hsnCode, '3401');
  assert.equal(old.unit, 'pcs');
  const v2 = b.createVoucher({ type: 'sales', date: '2026-08-16', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '1', rate: '100' }] });
  assert.equal(b.getVoucher(v2.id).items[0].name, 'Soap Premium');
});

test('a bill saved before bills kept item names still shows the item (falls back to the current name)', () => {
  const { b, item, cust } = shop();
  const v = b.createVoucher({ type: 'sales', date: '2026-08-15', partyLedgerId: cust.id, items: [{ stockItemId: item.id, qty: '1', rate: '100' }] });
  for (const i of b.state.vouchers.find((x) => x.id === v.id).items) { delete i.itemName; delete i.hsnCode; delete i.unitSymbol; }
  assert.equal(b.getVoucher(v.id).items[0].name, 'Soap');
});
