// Parity: the offline engine (shared/engine, used by the phone app) and the server's SQL services must
// give the same answers for the same business. If you change a rule in lib/services/*.js, change
// shared/engine/*.js too, or this test fails. (docs/ARCHITECTURE.md, "Two implementations, one test")
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupDb, makeUserOrg, closePool } from './helpers.js';
import { Books } from '../shared/engine/books.js';
import { runReport } from '../shared/engine/reports.js';

before(setupDb);
after(closePool);

const NOW = new Date();
const today = () => `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}-${String(NOW.getDate()).padStart(2, '0')}`;
const ago = (d) => { const t = new Date(NOW); t.setDate(t.getDate() - d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

// Ids differ between the two systems, so compare by content: drop every id field and any field that is only a timestamp.
const STRIP = new Set(['id', 'ledgerId', 'itemId', 'voucherId', 'stockItemId', 'partyLedgerId', 'groupId', 'createdAt', 'cancelledAt', 'unitId']);
const plain = (x) => {
  if (Array.isArray(x)) return x.map(plain);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).filter(([k]) => !STRIP.has(k)).map(([k, v]) => [k, plain(v)]));
  return x;
};

test('same business, same books: vouchers and every report match the server', async () => {
  const S = { m: await import('../lib/services/masters.js'), v: await import('../lib/services/vouchers.js'), r: await import('../lib/services/reports.js') };
  const { db } = await makeUserOrg({ booksFrom: ago(60) });
  const e = Books.create({ name: 'Parity', gstin: '23ABCDE1234F1Z8', stateCode: '23', fyStartMonth: 4, booksFrom: ago(60) }, { name: 'Test User' }, { now: () => NOW });

  // --- masters, created identically on both sides (matched by name) ---
  const groups = await S.m.listGroups(db);
  const gS = (c) => groups.find((x) => x.code === c).id;
  const gE = (c) => e.listGroups().find((x) => x.code === c).id;
  const units = await S.m.listUnits(db);
  const uS = (s) => units.find((x) => x.symbol === s).id;
  const uE = (s) => e.listUnits().find((x) => x.symbol === s).id;
  const ledS = {}; const ledE = {}; const itS = {}; const itE = {};
  const addLedger = async (key, group, extra = {}) => {
    const base = { name: key, openingBalance: 0, phone: '', email: '', address: '', isActive: true, ...extra };
    ledS[key] = (await S.m.createLedger(db, { ...base, groupId: gS(group) })).id;
    ledE[key] = e.createLedger({ ...base, groupId: gE(group) }).id;
  };
  await addLedger('Ramesh', 'sundry_debtors', { stateCode: '23', openingBalance: '1500' });
  await addLedger('Delhi Mart', 'sundry_debtors', { stateCode: '07' });
  await addLedger('Annapurna', 'sundry_creditors', { stateCode: '23', openingBalance: '-800' });
  await addLedger('HDFC', 'bank_accounts', { openingBalance: '50000' });
  const addItem = async (key, unit, extra) => {
    const base = { name: key, sku: '', hsnCode: '1006', isActive: true, ...extra };
    itS[key] = (await S.m.createItem(db, { ...base, unitId: uS(unit) })).id;
    itE[key] = e.createItem({ ...base, unitId: uE(unit) }).id;
  };
  await addItem('Rice', 'pcs', { gstRate: 5, salePrice: 510, purchasePrice: 420, reorderLevel: 5, openingQty: 10, openingRate: 400 });
  await addItem('Sugar', 'kg', { gstRate: 5, salePrice: 48, purchasePrice: 42, reorderLevel: 20, openingQty: 0, openingRate: 0 });
  await addItem('Soap', 'pcs', { gstRate: 18, salePrice: 33.33, purchasePrice: 20, reorderLevel: 100, openingQty: 3, openingRate: 0 });
  const ledgersS = await S.m.listLedgers(db);
  const codeS = (c) => ledgersS.find((l) => l.code === c).id;
  const codeE = (c) => e.listLedgers().find((l) => l.code === c).id;

  // --- vouchers ---
  const post = async (input) => {
    const toS = (x) => ({ ...x, replacesVoucherId: x.replaces?.s.id, partyLedgerId: x.party ? ledS[x.party] : null,
      items: (x.items ?? []).map((i) => ({ ...i, stockItemId: itS[i.item] })),
      entries: (x.entries ?? []).map((l) => ({ ...l, ledgerId: l.code ? codeS(l.code) : ledS[l.led] })) });
    const toE = (x) => ({ ...x, replacesVoucherId: x.replaces?.e.id, partyLedgerId: x.party ? ledE[x.party] : null,
      items: (x.items ?? []).map((i) => ({ ...i, stockItemId: itE[i.item] })),
      entries: (x.entries ?? []).map((l) => ({ ...l, ledgerId: l.code ? codeE(l.code) : ledE[l.led] })) });
    const clean = (o) => { const c = { reference: '', narration: '', roundOff: true, items: [], entries: [], ...o }; delete c.party; delete c.replaces; if (c.replacesVoucherId === undefined) delete c.replacesVoucherId; for (const i of c.items) delete i.item; for (const l of c.entries) { delete l.code; delete l.led; } return c; };
    const a = await S.v.createVoucher(db, clean(toS(input)));
    const b = e.createVoucher(clean(toE(input)));
    assert.deepEqual(plain(b), plain(a), `voucher ${a.label}`);
    return { s: a, e: b };
  };
  await post({ type: 'sales', date: ago(30), party: 'Ramesh', items: [{ item: 'Rice', qty: '3', rate: '510', discount: '10' }, { item: 'Soap', qty: '2', rate: '33.33' }] });
  await post({ type: 'sales', date: ago(25), party: 'Delhi Mart', items: [{ item: 'Rice', qty: '2', rate: '499.99' }] });
  await post({ type: 'sales', date: ago(20), items: [{ item: 'Soap', qty: '1', rate: '33.33', gstRate: '12' }] });
  await post({ type: 'purchase', date: ago(18), party: 'Annapurna', reference: 'AB-1', items: [{ item: 'Sugar', qty: '50.5', rate: '41.1' }, { item: 'Rice', qty: '10', rate: '415' }] });
  const bad = await post({ type: 'sales', date: ago(10), party: 'Ramesh', items: [{ item: 'Rice', qty: '1', rate: '500' }] });
  await post({ type: 'credit_note', date: ago(9), party: 'Ramesh', items: [{ item: 'Rice', qty: '1', rate: '500' }] });
  await post({ type: 'debit_note', date: ago(8), party: 'Annapurna', items: [{ item: 'Sugar', qty: '1.5', rate: '41.1' }] });
  await post({ type: 'receipt', date: ago(7), entries: [{ code: 'cash', debit: '1000' }, { led: 'Ramesh', credit: '1000' }] });
  await post({ type: 'payment', date: ago(6), entries: [{ led: 'Annapurna', debit: '400' }, { led: 'HDFC', credit: '400' }] });
  await post({ type: 'payment', date: ago(5), entries: [{ code: 'rent', debit: '2500' }, { code: 'cash', credit: '2500' }] });
  await post({ type: 'contra', date: ago(4), entries: [{ led: 'HDFC', debit: '300' }, { code: 'cash', credit: '300' }] });
  await post({ type: 'journal', date: ago(3), entries: [{ code: 'salary', debit: '700' }, { led: 'Ramesh', credit: '700' }] });
  await post({ type: 'stock_adjustment', date: ago(2), narration: 'damaged', items: [{ item: 'Soap', qty: '1', direction: 'out' }] });
  // Cash or UPI on a sale with no customer: the bank ledger is made on the first UPI sale, on both sides
  const upi1 = await post({ type: 'sales', date: ago(12), payMode: 'upi', items: [{ item: 'Rice', qty: '1', rate: '500' }] });
  assert.equal(upi1.e.paidBy, 'upi');
  await post({ type: 'sales', date: ago(11), payMode: 'cash', items: [{ item: 'Soap', qty: '1', rate: '33.33' }] });
  await post({ type: 'sales', date: ago(12), payMode: 'cash', replaces: upi1, items: [{ item: 'Rice', qty: '1', rate: '500' }] });
  const upi2 = await post({ type: 'sales', date: ago(2), payMode: 'upi', items: [{ item: 'Rice', qty: '2', rate: '500' }] });
  await S.v.cancelVoucher(db, upi2.s.id, 'test'); e.cancelVoucher(upi2.e.id, 'test');
  // a correction (replaces the sale above) and a plain cancellation
  await post({ type: 'sales', date: ago(10), party: 'Ramesh', replaces: bad, items: [{ item: 'Rice', qty: '2', rate: '500' }] });
  const dn = await post({ type: 'debit_note', date: ago(1), party: 'Annapurna', items: [{ item: 'Sugar', qty: '1', rate: '41.1' }] });
  await S.v.cancelVoucher(db, dn.s.id, 'test'); e.cancelVoucher(dn.e.id, 'test');

  // --- compare lists, single vouchers and all reports ---
  assert.deepEqual(plain(e.listVouchers({ limit: 500 }).map((v) => ({ ...v, createdBy: null }))),
    plain((await S.v.listVouchers(db, { limit: 500 })).map((v) => ({ ...v, createdBy: null }))), 'voucher list');
  assert.deepEqual(plain(e.listItems()), plain(await S.m.listItems(db)).map((i) => ({ ...i })), 'items with stock');
  const t = today();
  const cases = [
    ['dashboard', {}, () => S.r.dashboard(db)],
    ['trial-balance', { to: t }, () => S.r.trialBalance(db, { to: t })],
    ['profit-loss', {}, () => S.r.profitLoss(db, {})],
    ['profit-loss', { from: ago(20), to: t }, () => S.r.profitLoss(db, { from: ago(20), to: t })],
    ['balance-sheet', { to: t }, () => S.r.balanceSheet(db, { to: t })],
    ['day-book', { from: ago(30), to: t }, () => S.r.dayBook(db, { from: ago(30), to: t })],
    ['stock-summary', { to: t }, () => S.r.stockSummary(db, { to: t })],
    ['gst-summary', {}, () => S.r.gstSummary(db, {})],
    ['outstanding', { kind: 'receivable' }, () => S.r.outstanding(db, { kind: 'receivable' })],
    ['outstanding', { kind: 'payable' }, () => S.r.outstanding(db, { kind: 'payable' })],
  ];
  for (const [name, q, server] of cases) assert.deepEqual(plain(runReport(e, name, q)), plain(await server()), `${name} ${JSON.stringify(q)}`);
  for (const k of ['Ramesh', 'Annapurna', 'HDFC']) {
    assert.deepEqual(plain(runReport(e, 'ledger', { ledger: ledE[k] })), plain(await S.r.ledgerStatement(db, ledS[k], {})), `ledger ${k}`);
  }
});
