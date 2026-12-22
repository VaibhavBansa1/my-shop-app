// Cash or UPI on a sale with no customer: UPI books to the system bank ledger (made on first use), cash stays the default.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupDb, makeUserOrg, closePool } from './helpers.js';
import { Books } from '../shared/engine/books.js';

before(setupDb);
after(closePool);

const base = { reference: '', narration: '', roundOff: true, items: [], entries: [] };
const day = new Date().toISOString().slice(0, 10);

async function shop(db) {
  const m = await import('../lib/services/masters.js');
  const units = await m.listUnits(db);
  const rice = await m.createItem(db, { name: 'Rice', sku: '', unitId: units.find((u) => u.symbol === 'pcs').id, hsnCode: '1006', gstRate: 5,
    salePrice: 100, purchasePrice: 80, reorderLevel: 0, openingQty: 20, openingRate: 80, isActive: true });
  const groups = await m.listGroups(db);
  const cust = await m.createLedger(db, { name: 'Ramesh', groupId: groups.find((g) => g.code === 'sundry_debtors').id, openingBalance: 0,
    phone: '', email: '', address: '', isActive: true });
  return { m, rice, cust };
}

test('server: UPI sale books to the bank ledger, cash sale to cash, old bills unchanged', async () => {
  const { createVoucher, cancelVoucher, getVoucher } = await import('../lib/services/vouchers.js');
  const { dashboard } = await import('../lib/services/reports.js');
  const { db } = await makeUserOrg();
  const { m, rice, cust } = await shop(db);
  assert.equal((await m.listLedgers(db)).some((l) => l.code === 'bank'), false, 'no bank ledger until a UPI sale');
  const items = [{ stockItemId: rice.id, qty: 1, rate: '100', discount: 0 }];

  const cash = await createVoucher(db, { ...base, type: 'sales', date: day, items });                   // no payMode = cash, as before
  assert.equal(cash.paidBy, 'cash');
  assert.equal(cash.partyName, 'Cash');
  const upi = await createVoucher(db, { ...base, type: 'sales', date: day, payMode: 'upi', items });
  assert.equal(upi.paidBy, 'upi');
  const bank = (await m.listLedgers(db)).find((l) => l.code === 'bank');
  assert.ok(bank, 'bank ledger made');
  assert.equal(upi.partyLedgerId, bank.id);
  assert.equal(upi.total, 105);
  // a second UPI sale reuses it
  await createVoucher(db, { ...base, type: 'sales', date: day, payMode: 'upi', items });
  assert.equal((await m.listLedgers(db)).filter((l) => l.code === 'bank').length, 1);
  // cash and UPI both count in "cash & bank", and the bank ledger is not a customer
  const d = await dashboard(db);
  assert.equal(d.cashAndBank, 315, 'cash 105 + bank 210');
  assert.equal((await getVoucher(db, cash.id)).paidBy, 'cash');
  // cancelling a UPI bill takes it out of the bank again
  await cancelVoucher(db, upi.id, 'test');
  const d2 = await dashboard(db);
  assert.equal(d2.cashAndBank, 210);
  // a customer sale is not cash or UPI
  assert.equal((await createVoucher(db, { ...base, type: 'sales', date: day, partyLedgerId: cust.id, items })).paidBy, null);
});

test('server: Cash or UPI is refused with a customer, on purchases, and a name clash is handled', async () => {
  const { createVoucher } = await import('../lib/services/vouchers.js');
  const { db } = await makeUserOrg();
  const { m, rice, cust } = await shop(db);
  const items = [{ stockItemId: rice.id, qty: 1, rate: '100', discount: 0 }];
  await assert.rejects(createVoucher(db, { ...base, type: 'sales', date: day, partyLedgerId: cust.id, payMode: 'upi', items }), /only when no customer/);
  await assert.rejects(createVoucher(db, { ...base, type: 'purchase', date: day, payMode: 'upi', items }), /only to a sale/);
  const groups = await m.listGroups(db);
  await m.createLedger(db, { name: 'Bank (UPI)', groupId: groups.find((g) => g.code === 'sundry_debtors').id, openingBalance: 0, phone: '', email: '', address: '', isActive: true });
  const v = await createVoucher(db, { ...base, type: 'sales', date: day, payMode: 'upi', items });
  assert.equal(v.paidBy, 'upi');
  assert.equal((await m.listLedgers(db)).find((l) => l.code === 'bank').name, 'Bank (UPI) - system');
});

test('phone engine: same rules', () => {
  const e = Books.create({ name: 'Shop', fyStartMonth: 4, booksFrom: '2026-01-01' }, { name: 'T' });
  const unitId = e.listUnits().find((u) => u.symbol === 'pcs').id;
  const item = e.createItem({ name: 'Rice', sku: '', unitId, hsnCode: '', gstRate: 0, salePrice: 100, purchasePrice: 80, reorderLevel: 0, openingQty: 20, openingRate: 80, isActive: true });
  const items = [{ stockItemId: item.id, qty: '1', rate: '100', discount: '0' }];
  assert.equal(e.listLedgers().some((l) => l.code === 'bank'), false);
  const cash = e.createVoucher({ ...base, type: 'sales', date: day, items });
  assert.equal(cash.paidBy, 'cash');
  const upi = e.createVoucher({ ...base, type: 'sales', date: day, payMode: 'upi', items });
  assert.equal(upi.paidBy, 'upi');
  assert.equal(e.listLedgers().filter((l) => l.code === 'bank').length, 1);
  assert.throws(() => e.createVoucher({ ...base, type: 'purchase', date: day, payMode: 'upi', items }), /only to a sale/);
  assert.equal(e.getVoucher(cash.id).paidBy, 'cash');
});

