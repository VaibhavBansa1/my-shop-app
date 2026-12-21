// Reports computed from a Books instance. Mirrors lib/services/reports.js (the server's SQL version)
// field for field; test/engine-parity.test.js runs both on the same data and compares the results.
import { voucherNumberLabel } from '../voucherLabel.js';
import { notFound } from './errors.js';
import { localDateString } from './books.js';

const r2 = (x) => Math.round(x * 100) / 100;
const rup = (p) => p / 100;

export function reports(books) {
  const S = books.state;
  const today = () => localDateString(books.now());
  const posted = () => S.vouchers.filter((v) => v.status === 'posted');

  function groupTree() {
    const byId = new Map(S.groups.map((g) => [g.id, g]));
    const primary = (id) => { let g = byId.get(id); while (g.parentId) g = byId.get(g.parentId); return g; };
    return { byId, primary };
  }

  /** Ledger balances: opening + posted entries up to `to` (and split at `from`). Dr positive, rupees. */
  function ledgerBalances({ from = null, to }) {
    const before = new Map(); const period = new Map();
    for (const v of posted()) {
      if (v.date > to) continue;
      const bucket = from && v.date < from ? before : period;
      for (const e of v.entries) bucket.set(e.ledgerId, (bucket.get(e.ledgerId) ?? 0) + e.amount);
    }
    const { byId } = groupTree();
    return S.ledgers.map((l) => {
      const g = byId.get(l.groupId);
      const b = rup(before.get(l.id) ?? 0); const p = rup(period.get(l.id) ?? 0); const o = rup(l.openingPaise);
      return { id: l.id, name: l.name, groupId: l.groupId, groupName: g.name, groupCode: g.code, nature: g.nature,
        opening: o + b, period: p, closing: o + b + p };
    }).sort((a, b) => a.groupName.localeCompare(b.groupName) || a.name.localeCompare(b.name));
  }

  function stockValuation(date) {
    const moved = new Map(); const inQty = new Map(); const inVal = new Map();
    for (const v of posted()) {
      if (v.date > date) continue;
      for (const it of v.items) {
        moved.set(it.stockItemId, (moved.get(it.stockItemId) ?? 0) + it.stockQtyMilli);
        if (v.type === 'purchase') {
          inQty.set(it.stockItemId, (inQty.get(it.stockItemId) ?? 0) + it.qtyMilli);
          inVal.set(it.stockItemId, (inVal.get(it.stockItemId) ?? 0) + it.taxable);
        }
      }
    }
    return [...S.items].sort((a, b) => a.name.localeCompare(b.name)).map((i) => {
      const openQty = i.openingQtyMilli / 1000; const openRate = rup(i.openingRatePaise);
      const qty = openQty + (moved.get(i.id) ?? 0) / 1000;
      const costQty = openQty + (inQty.get(i.id) ?? 0) / 1000;
      const costVal = openQty * openRate + rup(inVal.get(i.id) ?? 0);
      const avg = costQty > 0 ? costVal / costQty : rup(i.purchasePricePaise);
      return { itemId: i.id, name: i.name, sku: i.sku, unit: books.unitById(i.unitId)?.symbol, qty: Math.round(qty * 1000) / 1000,
        avgCost: r2(avg), value: r2(Math.max(qty, 0) * avg), reorderLevel: i.reorderMilli / 1000,
        low: qty <= i.reorderMilli / 1000, openingValue: r2(openQty * openRate) };
    });
  }

  function trialBalance({ to = today() } = {}) {
    const rows = ledgerBalances({ to }).filter((l) => r2(l.closing) !== 0);
    const out = rows.map((l) => ({ ledgerId: l.id, ledger: l.name, group: l.groupName,
      debit: l.closing > 0 ? r2(l.closing) : 0, credit: l.closing < 0 ? r2(-l.closing) : 0 }));
    const openingStock = r2(S.items.reduce((a, i) => a + (i.openingQtyMilli / 1000) * rup(i.openingRatePaise), 0));
    if (openingStock) out.unshift({ ledgerId: null, ledger: 'Opening Stock', group: 'Stock-in-Hand', debit: openingStock, credit: 0 });
    const totalDebit = r2(out.reduce((a, x) => a + x.debit, 0));
    const totalCredit = r2(out.reduce((a, x) => a + x.credit, 0));
    return { asOf: to, rows: out, totalDebit, totalCredit, differenceInOpening: r2(totalDebit - totalCredit) };
  }

  function stockSummary({ to = today() } = {}) {
    const items = stockValuation(to);
    return { asOf: to, items, totalValue: r2(items.reduce((a, i) => a + i.value, 0)), lowCount: items.filter((i) => i.low).length };
  }

  function dayBefore(d) {
    const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10);
  }

  function computePL(from, to, pre = {}) {
    const org = S.org;
    const { byId, primary } = pre.tree ?? groupTree();
    const startsAtBooks = from <= String(org.booksFrom);
    const bal = pre.bal && startsAtBooks ? pre.bal : ledgerBalances({ from, to });
    const openingItems = startsAtBooks ? null : stockValuation(dayBefore(from));
    const closingItems = pre.closingItems ?? stockValuation(to);
    const openingStock = startsAtBooks ? r2(closingItems.reduce((a, i) => a + i.openingValue, 0)) : r2(openingItems.reduce((a, i) => a + i.value, 0));
    const closingStock = r2(closingItems.reduce((a, i) => a + i.value, 0));
    const sections = {};
    for (const l of bal) {
      if (l.nature !== 'income' && l.nature !== 'expense') continue;
      const amt = l.period + (startsAtBooks ? l.opening : 0);
      const value = l.nature === 'income' ? -amt : amt;
      if (r2(value) === 0) continue;
      const p = primary(l.groupId);
      sections[p.name] ??= { group: p.name, nature: p.nature, gross: byId.get(p.id).affectsGrossProfit, amount: 0, ledgers: [] };
      sections[p.name].amount = r2(sections[p.name].amount + value);
      sections[p.name].ledgers.push({ ledgerId: l.id, ledger: l.name, amount: r2(value) });
    }
    const list = Object.values(sections);
    const sum = (f) => r2(list.filter(f).reduce((a, s) => a + s.amount, 0));
    const directIncome = sum((s) => s.gross && s.nature === 'income');
    const directExpense = sum((s) => s.gross && s.nature === 'expense');
    const indirectIncome = sum((s) => !s.gross && s.nature === 'income');
    const indirectExpense = sum((s) => !s.gross && s.nature === 'expense');
    const grossProfit = r2(directIncome + closingStock - openingStock - directExpense);
    const netProfit = r2(grossProfit + indirectIncome - indirectExpense);
    return { from, to, openingStock, closingStock, sections: list, directIncome, directExpense, indirectIncome, indirectExpense, grossProfit, netProfit };
  }

  function profitLoss({ from, to = today() } = {}) { return computePL(from || String(S.org.booksFrom), to); }

  function balanceSheet({ to = today() } = {}) {
    const tree = groupTree(); const { primary } = tree;
    const bal = ledgerBalances({ to });
    const items = stockValuation(to);
    const pl = computePL(String(S.org.booksFrom), to, { tree, bal, closingItems: items });
    const openingStockValue = r2(items.reduce((a, i) => a + i.openingValue, 0));
    const assets = {}; const liabilities = {};
    for (const l of bal) {
      if (l.nature === 'income' || l.nature === 'expense') continue;
      if (r2(l.closing) === 0) continue;
      const p = primary(l.groupId);
      const side = l.nature === 'asset' ? assets : liabilities;
      const value = l.nature === 'asset' ? l.closing : -l.closing;
      side[p.name] ??= { group: p.name, amount: 0, ledgers: [] };
      side[p.name].amount = r2(side[p.name].amount + value);
      side[p.name].ledgers.push({ ledgerId: l.id, ledger: l.name, amount: r2(value) });
    }
    const openingDiff = r2(rup(S.ledgers.reduce((a, l) => a + l.openingPaise, 0)) + openingStockValue);
    if (pl.closingStock) {
      assets['Current Assets'] ??= { group: 'Current Assets', amount: 0, ledgers: [] };
      assets['Current Assets'].amount = r2(assets['Current Assets'].amount + pl.closingStock);
      assets['Current Assets'].ledgers.push({ ledgerId: null, ledger: 'Closing Stock', amount: pl.closingStock });
    }
    const liabilityList = Object.values(liabilities);
    liabilityList.push({ group: 'Profit & Loss A/c', amount: pl.netProfit, ledgers: [] });
    if (openingDiff) liabilityList.push({ group: 'Difference in opening balances', amount: openingDiff, ledgers: [] });
    const assetList = Object.values(assets);
    return { asOf: to, assets: assetList, liabilities: liabilityList, totalAssets: r2(assetList.reduce((a, s) => a + s.amount, 0)),
      totalLiabilities: r2(liabilityList.reduce((a, s) => a + s.amount, 0)), netProfit: pl.netProfit };
  }

  function ledgerStatement(ledgerId, { from, to = today() } = {}) {
    from ||= String(S.org.booksFrom);
    const l = books.ledgerById(ledgerId);
    if (!l) throw notFound('Ledger not found.');
    const rows = [];
    let before = 0;
    const ordered = [...posted()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    for (const v of ordered) {
      for (const e of v.entries) {
        if (e.ledgerId !== ledgerId) continue;
        if (v.date < from) before += e.amount;
        else if (v.date <= to) rows.push({ v, e });
      }
    }
    const opening = rup(l.openingPaise + before);
    let running = opening;
    const lines = rows.map(({ v, e }) => {
      const amount = rup(e.amount);
      running += amount;
      const against = v.entries.filter((x) => x.ledgerId !== ledgerId).map((x) => books.ledgerById(x.ledgerId)?.name).join(', ');
      return { voucherId: v.id, date: v.date, type: v.type, label: voucherNumberLabel(v.type, v.fyStart, v.number),
        particulars: against || null, narration: v.narration, debit: amount > 0 ? amount : 0, credit: amount < 0 ? -amount : 0, balance: r2(running) };
    });
    return { ledgerId, ledger: l.name, from, to, opening: r2(opening), closing: r2(running), lines };
  }

  function dayBook({ from = today(), to = today() } = {}) {
    const list = S.vouchers.filter((v) => v.date >= from && v.date <= to)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1))
      .map((v) => ({ voucherId: v.id, date: v.date, type: v.type, label: voucherNumberLabel(v.type, v.fyStart, v.number),
        party: v.partyLedgerId ? books.ledgerById(v.partyLedgerId)?.name ?? null : null, total: rup(v.total), status: v.status, narration: v.narration }));
    const totals = {};
    for (const v of list) if (v.status === 'posted') totals[v.type] = r2((totals[v.type] ?? 0) + v.total);
    return { from, to, vouchers: list, totals };
  }

  function gstSummary({ from, to = today() } = {}) {
    from ||= String(S.org.booksFrom);
    const groups = new Map();
    for (const v of posted()) {
      if (v.date < from || v.date > to || !['sales', 'purchase', 'credit_note', 'debit_note'].includes(v.type)) continue;
      for (const it of v.items) {
        const k = `${v.type}|${it.gstRateBp}`;
        const g = groups.get(k) ?? { type: v.type, rate: it.gstRateBp / 100, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
        g.taxable += it.taxable; g.cgst += it.cgst; g.sgst += it.sgst; g.igst += it.igst;
        groups.set(k, g);
      }
    }
    const outward = {}; const inward = {};
    for (const g of [...groups.values()].sort((a, b) => a.rate - b.rate)) {
      const side = g.type === 'sales' || g.type === 'credit_note' ? outward : inward;
      const sign = g.type === 'credit_note' || g.type === 'debit_note' ? -1 : 1;
      const k = String(g.rate);
      side[k] ??= { rate: g.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      for (const f of ['taxable', 'cgst', 'sgst', 'igst']) side[k][f] = r2(side[k][f] + sign * rup(g[f]));
    }
    const tot = (side) => Object.values(side).reduce((a, x) => ({ taxable: r2(a.taxable + x.taxable), cgst: r2(a.cgst + x.cgst),
      sgst: r2(a.sgst + x.sgst), igst: r2(a.igst + x.igst) }), { taxable: 0, cgst: 0, sgst: 0, igst: 0 });
    const o = tot(outward); const i = tot(inward);
    const outTax = r2(o.cgst + o.sgst + o.igst); const inTax = r2(i.cgst + i.sgst + i.igst);
    return { from, to, outward: Object.values(outward), inward: Object.values(inward), outwardTotal: o, inwardTotal: i,
      outputTax: outTax, inputTax: inTax, netPayable: r2(outTax - inTax) };
  }

  function outstanding({ kind = 'receivable', to = today() } = {}) {
    const code = kind === 'payable' ? 'sundry_creditors' : 'sundry_debtors';
    const root = S.groups.find((g) => g.code === code);
    const ids = new Set([root.id]);
    for (let grew = true; grew;) { grew = false; for (const g of S.groups) if (g.parentId && ids.has(g.parentId) && !ids.has(g.id)) { ids.add(g.id); grew = true; } }
    const bal = ledgerBalances({ to }).filter((l) => ids.has(l.groupId) && r2(l.closing) !== 0);
    const list = bal.map((l) => ({ ledgerId: l.id, ledger: l.name, amount: r2(kind === 'payable' ? -l.closing : l.closing) })).sort((a, b) => b.amount - a.amount);
    return { kind, asOf: to, parties: list, total: r2(list.reduce((a, x) => a + x.amount, 0)) };
  }

  function dashboard() {
    const t = today();
    const monthStart = `${t.slice(0, 8)}01`;
    const month = {};
    let sales = 0; let receipts = 0; let n = 0;
    for (const v of posted()) {
      if (v.date >= monthStart && v.date <= t) {
        month[v.type] ??= { total: 0, count: 0 };
        month[v.type].total += v.total; month[v.type].count += 1;
      }
      if (v.date === t) { n += 1; if (v.type === 'sales') sales += v.total; if (v.type === 'receipt') receipts += v.total; }
    }
    for (const k of Object.keys(month)) month[k].total = rup(month[k].total);
    const cbIds = new Set(S.ledgers.filter((l) => { const g = books.groupById(l.groupId); return ['cash_in_hand', 'bank_accounts'].includes(g.code); }).map((l) => l.id));
    let cash = S.ledgers.filter((l) => cbIds.has(l.id)).reduce((a, l) => a + l.openingPaise, 0);
    for (const v of posted()) for (const e of v.entries) if (cbIds.has(e.ledgerId)) cash += e.amount;
    const items = stockValuation(t);
    return { date: t, today: { sales: rup(sales), receipts: rup(receipts), vouchers: n }, month, cashAndBank: r2(rup(cash)),
      stockValue: r2(items.reduce((a, i) => a + i.value, 0)), lowStock: items.filter((i) => i.low).slice(0, 20) };
  }

  return { trialBalance, stockSummary, profitLoss, balanceSheet, ledgerStatement, dayBook, gstSummary, outstanding, dashboard, stockValuation, ledgerBalances };
}

export const REPORT_NAMES = ['dashboard', 'trial-balance', 'profit-loss', 'balance-sheet', 'day-book', 'stock-summary', 'gst-summary', 'outstanding', 'ledger'];

/** Run a report by its URL name, like GET /orgs/:id/reports/:name. */
export function runReport(books, name, q = {}) {
  const r = reports(books);
  const p = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  switch (name) {
    case 'dashboard': return r.dashboard();
    case 'trial-balance': return r.trialBalance(p);
    case 'profit-loss': return r.profitLoss(p);
    case 'balance-sheet': return r.balanceSheet(p);
    case 'day-book': return r.dayBook(p);
    case 'stock-summary': return r.stockSummary(p);
    case 'gst-summary': return r.gstSummary(p);
    case 'outstanding': return r.outstanding(p);
    case 'ledger': if (!p.ledger) throw notFound('Choose a ledger.'); return r.ledgerStatement(p.ledger, p);
    default: throw notFound('Unknown report.');
  }
}
