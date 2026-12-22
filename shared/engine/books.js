// The accounting engine: one business's books held as plain data, with the same rules as
// lib/services/*.js on the server (double entry, gap-free numbering per type and financial year,
// GST split, stock movement). Pure JavaScript with no database: the phone app persists the state in
// SQLite, tests keep it in memory. Money is integer paise, quantities integer milli-units; values
// returned to callers are rupees/units as numbers, exactly like the REST API.
import { toPaise, toMilli } from '../money.js';
import { computeInvoice } from '../gst.js';
import { isValidGstin } from '../gstin.js';
import { emailError, phoneError } from '../fields.js';
import { voucherNumberLabel } from '../voucherLabel.js';
import { badRequest, conflict, invalid, notFound } from './errors.js';
import { PRIMARY_GROUPS, SUB_GROUPS, SYSTEM_LEDGERS, UNITS } from './seed.js';

export const ITEM_TYPES = new Set(['sales', 'purchase', 'credit_note', 'debit_note']);
export const VOUCHER_TYPES = new Set(['sales', 'purchase', 'receipt', 'payment', 'contra', 'journal', 'credit_note', 'debit_note', 'stock_adjustment']);
const CASH_BANK_GROUPS = new Set(['cash_in_hand', 'bank_accounts', 'bank_od']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const rupees = (paise) => paise / 100;
export const units3 = (milli) => milli / 1000;

/** Financial year start (YYYY-MM-DD) containing `date`, for a year that starts in month m. */
export function fyStart(date, m) {
  const [y, mo] = date.split('-').map(Number);
  return `${mo >= m ? y : y - 1}-${String(m).padStart(2, '0')}-01`;
}

export function defaultNewId() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const h = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${h(3)}-${h(12)}`;
}

export function localDateString(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function needText(v, label, max) {
  const s = String(v ?? '').trim();
  if (!s) throw invalid(`${label} is required.`);
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(s)) throw invalid(`${label} cannot have line breaks.`);
  if (s.length > max) throw invalid(`${label} must be at most ${max} characters.`);
  return s;
}
function optText(v, max, label) {
  const s = String(v ?? '').trim();
  if (s.length > max) throw invalid(`${label} must be at most ${max} characters.`);
  return s;
}
function optPhone(v) {
  const s = optText(v, 40, 'Phone'); const e = phoneError(s);
  if (e) throw invalid(e);
  return s;
}
function optEmail(v) {
  const s = optText(v, 254, 'Email').toLowerCase(); const e = emailError(s);
  if (e) throw invalid(e);
  return s;
}
function checkGstin(g) {
  if (!g) return null;
  const v = String(g).trim().toUpperCase();
  if (!isValidGstin(v)) throw invalid('That GSTIN is not valid. Check the 15 characters.');
  return v;
}
function money(v, label) {
  try { return toPaise(v ?? 0, label); } catch (e) { throw invalid(e.message); }
}
function qty(v, label) {
  try { return toMilli(v ?? 0, label); } catch (e) { throw invalid(e.message); }
}

export class Books {
  /**
   * @param {object} state  see Books.create for the shape
   * @param {{newId?:()=>string, now?:()=>Date, onChange?:(ops:Array)=>void}} opts
   *   onChange receives [{kind, id, data}] after each successful change (data null = deleted).
   */
  constructor(state, { newId = defaultNewId, now = () => new Date(), onChange = () => {} } = {}) {
    this.state = state;
    this.newId = newId;
    this.now = now;
    this.onChange = onChange;
    this._ops = null;
  }

  static create(orgInput, user, opts = {}) {
    const newId = opts.newId ?? defaultNewId;
    const now = opts.now ?? (() => new Date());
    const today = localDateString(now());
    const org = {
      id: newId(), name: needText(orgInput.name, 'Business name', 120), legalName: optText(orgInput.legalName, 200, 'Legal name'),
      gstin: checkGstin(orgInput.gstin), stateCode: orgInput.stateCode || null, country: 'IN', currency: 'INR',
      address: optText(orgInput.address, 500, 'Address'), phone: optPhone(orgInput.phone),
      email: optEmail(orgInput.email), fyStartMonth: Number(orgInput.fyStartMonth ?? 4),
      booksFrom: orgInput.booksFrom || today, upiId: orgInput.upiId ?? null, aiEnabled: false, createdAt: now().toISOString(),
    };
    if (org.gstin && !org.stateCode) org.stateCode = org.gstin.slice(0, 2);
    if (org.gstin && org.stateCode && org.gstin.slice(0, 2) !== org.stateCode) throw badRequest(`State code ${org.stateCode} does not match the GSTIN (which starts with ${org.gstin.slice(0, 2)}).`);
    if (!(org.fyStartMonth >= 1 && org.fyStartMonth <= 12)) throw invalid('Financial year start month must be 1 to 12.');
    if (!DATE_RE.test(org.booksFrom)) throw invalid('Books start date must look like 2026-04-01.');
    const state = { org, user, groups: [], ledgers: [], units: [], items: [], vouchers: [], seq: {}, idem: {} };
    const byCode = {};
    for (const [code, name, nature, gp] of PRIMARY_GROUPS) {
      const g = { id: newId(), name, code, parentId: null, nature, affectsGrossProfit: gp, isSystem: true };
      state.groups.push(g); byCode[code] = g;
    }
    for (const [code, name, parent] of SUB_GROUPS) {
      const p = byCode[parent];
      const g = { id: newId(), name, code, parentId: p.id, nature: p.nature, affectsGrossProfit: p.affectsGrossProfit, isSystem: true };
      state.groups.push(g); byCode[code] = g;
    }
    for (const [code, name, grp] of SYSTEM_LEDGERS) {
      state.ledgers.push({ id: newId(), name, code, groupId: byCode[grp].id, openingPaise: 0, gstin: null, stateCode: null,
        phone: '', email: '', address: '', isSystem: true, isActive: true });
    }
    for (const [symbol, name, decimals] of UNITS) state.units.push({ id: newId(), symbol, name, decimals });
    const b = new Books(state, opts);
    return b;
  }

  // ----- change tracking -----
  _begin() { this._ops = []; this._snapshot = null; }
  _put(kind, data) { this._ops.push({ kind, id: data.id ?? kind, data }); }
  _commit() { const ops = this._ops; this._ops = null; if (ops.length) this.onChange(ops); }

  /** Run fn as one atomic change: on any error the in-memory state is restored, nothing is saved. */
  _tx(fn) {
    const saved = { seq: JSON.stringify(this.state.seq), vLen: this.state.vouchers.length,
      cancelled: this.state.vouchers.map((v) => [v.id, v.status, v.cancelReason, v.cancelledAt]),
      ledgers: JSON.stringify(this.state.ledgers), items: JSON.stringify(this.state.items),
      groups: JSON.stringify(this.state.groups), units: JSON.stringify(this.state.units), org: JSON.stringify(this.state.org),
      idem: JSON.stringify(this.state.idem) };
    this._begin();
    try { const r = fn(); this._commit(); return r; } catch (e) {
      const s = this.state;
      s.seq = JSON.parse(saved.seq); s.vouchers.length = saved.vLen;
      const byId = new Map(s.vouchers.map((v) => [v.id, v]));
      for (const [id, st, reason, at] of saved.cancelled) { const v = byId.get(id); if (v) { v.status = st; v.cancelReason = reason; v.cancelledAt = at; } }
      s.ledgers = JSON.parse(saved.ledgers); s.items = JSON.parse(saved.items); s.groups = JSON.parse(saved.groups);
      s.units = JSON.parse(saved.units); s.org = JSON.parse(saved.org); s.idem = JSON.parse(saved.idem);
      this._ops = null;
      throw e;
    }
  }

  // ----- lookups -----
  get org() { return this.state.org; }
  groupById(id) { return this.state.groups.find((g) => g.id === id); }
  ledgerById(id) { return this.state.ledgers.find((l) => l.id === id); }
  itemById(id) { return this.state.items.find((i) => i.id === id); }
  unitById(id) { return this.state.units.find((u) => u.id === id); }
  ledgerCode(code) { return this.state.ledgers.find((l) => l.code === code)?.id; }
  /** The system bank ledger that holds UPI money. Older books do not have one, so it is made the first time a UPI sale is saved. */
  ensureBankLedger() {
    const have = this.ledgerCode('bank');
    if (have) return have;
    const g = this.state.groups.find((x) => x.code === 'bank_accounts');
    if (!g) throw invalid('This business has no bank accounts group.');
    let name = 'Bank (UPI)';
    if (this.state.ledgers.some((l) => l.name === name)) name = 'Bank (UPI) - system';
    const l = { id: this.newId(), name, code: 'bank', groupId: g.id, openingPaise: 0, gstin: null, stateCode: null,
      phone: '', email: '', address: '', isSystem: true, isActive: true };
    this.state.ledgers.push(l); this._put('ledger', l);
    return l.id;
  }
  /** Group codes of a ledger: its group and that group's parent (for sub-groups). */
  groupCodes(ledger) {
    const g = this.groupById(ledger.groupId);
    const p = g?.parentId ? this.groupById(g.parentId) : null;
    return { group: g?.code, parent: p?.code, g };
  }

  // ----- organization -----
  mapOrg() {
    const o = this.state.org;
    return { id: o.id, name: o.name, legalName: o.legalName, gstin: o.gstin, stateCode: o.stateCode, country: o.country,
      currency: o.currency, address: o.address, phone: o.phone, email: o.email, fyStartMonth: o.fyStartMonth,
      booksFrom: o.booksFrom, aiEnabled: false, upiId: o.upiId, logoImageId: null, logo: null, createdAt: o.createdAt, role: 'owner' };
  }

  updateOrg(input) {
    return this._tx(() => {
      const o = { ...this.state.org };
      for (const k of ['name', 'legalName', 'address', 'phone', 'email', 'upiId']) if (input[k] !== undefined) o[k] = input[k] === null ? null : String(input[k]).trim();
      if (input.name !== undefined) o.name = needText(input.name, 'Business name', 120);
      if (input.phone !== undefined) o.phone = optPhone(input.phone);
      if (input.email !== undefined) o.email = optEmail(input.email);
      if (input.upiId) { o.upiId = String(input.upiId).trim(); if (!/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$/.test(o.upiId)) throw invalid('UPI ID looks like name@bank.'); }
      if (input.gstin !== undefined) o.gstin = checkGstin(input.gstin);
      if (input.stateCode !== undefined) o.stateCode = input.stateCode || null;
      if (o.gstin && o.stateCode && o.gstin.slice(0, 2) !== o.stateCode) throw badRequest(`State code ${o.stateCode} does not match the GSTIN (which starts with ${o.gstin.slice(0, 2)}).`);
      const used = this.state.vouchers.length > 0;
      if (input.booksFrom !== undefined) {
        const first = this.state.vouchers.map((v) => v.date).sort()[0];
        if (first && input.booksFrom > first) throw badRequest(`Books cannot start after your first voucher (${first}).`);
        o.booksFrom = input.booksFrom;
      }
      if (input.fyStartMonth !== undefined) {
        if (used && o.fyStartMonth !== input.fyStartMonth) throw badRequest('The financial year start cannot change after vouchers are entered (invoice numbers would repeat).');
        o.fyStartMonth = input.fyStartMonth;
      }
      this.state.org = o; this._put('org', o);
      return this.mapOrg();
    });
  }

  // ----- groups -----
  listGroups() { return [...this.state.groups].sort((a, b) => a.name.localeCompare(b.name)).map((g) => ({ ...g })); }

  createGroup({ name, parentId }) {
    return this._tx(() => {
      const p = this.groupById(parentId);
      if (!p) throw notFound('Parent group not found.');
      const n = needText(name, 'Group name', 100);
      if (this.state.groups.some((g) => g.name.toLowerCase() === n.toLowerCase())) throw conflict('A group with this name already exists.');
      const g = { id: this.newId(), name: n, code: null, parentId, nature: p.nature, affectsGrossProfit: p.affectsGrossProfit, isSystem: false };
      this.state.groups.push(g); this._put('group', g);
      return { ...g };
    });
  }

  // ----- ledgers -----
  mapLedger(l) {
    const { g } = this.groupCodes(l);
    return { id: l.id, name: l.name, code: l.code, groupId: l.groupId, groupName: g?.name, groupCode: g?.code, nature: g?.nature,
      openingBalance: rupees(l.openingPaise), gstin: l.gstin, stateCode: l.stateCode, phone: l.phone, email: l.email,
      address: l.address, isSystem: l.isSystem, isActive: l.isActive };
  }

  listLedgers({ q, group } = {}) {
    const needle = q ? String(q).toLowerCase() : null;
    const out = this.state.ledgers.filter((l) => {
      if (needle && !l.name.toLowerCase().includes(needle)) return false;
      if (group) { const c = this.groupCodes(l); if (c.group !== group && c.parent !== group) return false; }
      return true;
    });
    return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 1000).map((l) => this.mapLedger(l));
  }

  getLedger(id) {
    const l = this.ledgerById(id);
    if (!l) throw notFound('Ledger not found.');
    return this.mapLedger(l);
  }

  createLedger(input) {
    return this._tx(() => {
      const g = this.groupById(input.groupId);
      if (!g) throw notFound('Group not found.');
      const name = needText(input.name, 'Name', 120);
      if (this.state.ledgers.some((l) => l.name.toLowerCase() === name.toLowerCase())) throw conflict('A ledger with this name already exists.');
      const gstin = checkGstin(input.gstin);
      const stateCode = input.stateCode || (gstin ? gstin.slice(0, 2) : null);
      if (gstin && stateCode && gstin.slice(0, 2) !== stateCode) throw badRequest(`State code ${stateCode} does not match the GSTIN (which starts with ${gstin.slice(0, 2)}).`);
      const l = { id: this.newId(), name, code: null, groupId: g.id, openingPaise: money(input.openingBalance ?? 0, 'opening balance'),
        gstin, stateCode, phone: optPhone(input.phone), email: optEmail(input.email),
        address: optText(input.address, 500, 'Address'), isSystem: false, isActive: input.isActive ?? true };
      this.state.ledgers.push(l); this._put('ledger', l);
      return this.mapLedger(l);
    });
  }

  updateLedger(id, input) {
    return this._tx(() => {
      const idx = this.state.ledgers.findIndex((l) => l.id === id);
      if (idx < 0) throw notFound('Ledger not found.');
      const l = { ...this.state.ledgers[idx] };
      const gstin = input.gstin !== undefined ? checkGstin(input.gstin) : l.gstin;
      const state = input.stateCode !== undefined ? input.stateCode : l.stateCode;
      if (gstin && state && gstin.slice(0, 2) !== state) throw badRequest(`State code ${state} does not match the GSTIN (which starts with ${gstin.slice(0, 2)}).`);
      if (l.isSystem && (input.groupId !== undefined || input.name !== undefined || input.isActive === false)) throw badRequest('Built-in ledgers cannot be renamed, moved or deactivated.');
      if (input.name !== undefined) {
        l.name = needText(input.name, 'Name', 120);
        if (this.state.ledgers.some((x) => x.id !== id && x.name.toLowerCase() === l.name.toLowerCase())) throw conflict('A ledger with this name already exists.');
      }
      if (input.groupId !== undefined) { if (!this.groupById(input.groupId)) throw notFound('Group not found.'); l.groupId = input.groupId; }
      l.gstin = gstin; l.stateCode = state;
      if (input.phone !== undefined) l.phone = optPhone(input.phone);
      if (input.email !== undefined) l.email = optEmail(input.email);
      if (input.address !== undefined) l.address = optText(input.address, 500, 'Address');
      if (input.isActive !== undefined) l.isActive = Boolean(input.isActive);
      if (input.openingBalance !== undefined) l.openingPaise = money(input.openingBalance, 'opening balance');
      this.state.ledgers[idx] = l; this._put('ledger', l);
      return this.mapLedger(l);
    });
  }

  // ----- units -----
  listUnits() { return [...this.state.units].sort((a, b) => a.symbol.localeCompare(b.symbol)).map((u) => ({ ...u })); }
  createUnit(input) {
    return this._tx(() => {
      const symbol = needText(input.symbol, 'Symbol', 12);
      if (this.state.units.some((u) => u.symbol.toLowerCase() === symbol.toLowerCase())) throw conflict('A unit with this symbol already exists.');
      const decimals = Number(input.decimals ?? 0);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 3) throw invalid('Decimals must be 0 to 3.');
      const u = { id: this.newId(), symbol, name: needText(input.name, 'Unit name', 60), decimals };
      this.state.units.push(u); this._put('unit', u);
      return { ...u };
    });
  }

  // ----- stock items -----
  /** Current stock (milli-units) per item id from opening stock plus posted vouchers. */
  stockMilli() {
    const m = new Map(this.state.items.map((i) => [i.id, i.openingQtyMilli]));
    for (const v of this.state.vouchers) {
      if (v.status !== 'posted') continue;
      for (const it of v.items) m.set(it.stockItemId, (m.get(it.stockItemId) ?? 0) + it.stockQtyMilli);
    }
    return m;
  }

  mapItem(i, stock) {
    const u = this.unitById(i.unitId);
    return { id: i.id, name: i.name, sku: i.sku, unitId: i.unitId, unitSymbol: u?.symbol, unitDecimals: u?.decimals, hsnCode: i.hsnCode,
      gstRate: i.gstRateBp / 100, salePrice: rupees(i.salePricePaise), purchasePrice: rupees(i.purchasePricePaise),
      reorderLevel: units3(i.reorderMilli), openingQty: units3(i.openingQtyMilli), openingRate: rupees(i.openingRatePaise),
      isActive: i.isActive, stockQty: stock === undefined ? undefined : units3(stock), imageId: null, image: null };
  }

  listItems({ q } = {}) {
    const stock = this.stockMilli();
    const needle = q ? String(q).toLowerCase() : null;
    return this.state.items
      .filter((i) => !needle || i.name.toLowerCase().includes(needle) || i.sku.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 2000).map((i) => this.mapItem(i, stock.get(i.id) ?? 0));
  }

  _itemFields(input, cur = {}) {
    const merged = { ...cur, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
    let openingRate = merged.openingRate;
    // Opening stock without a cost would be valued at zero and distort profit; default to purchase price.
    if (Number(merged.openingQty || 0) > 0 && Number(openingRate || 0) === 0 && Number(merged.purchasePrice || 0) > 0) openingRate = merged.purchasePrice;
    const gstRateBp = money(merged.gstRate ?? 0, 'GST rate');
    if (gstRateBp < 0 || gstRateBp > 10000) throw invalid('GST rate must be between 0 and 100.');
    const hsn = String(merged.hsnCode ?? '').trim();
    if (!/^\d{0,8}$/.test(hsn)) throw invalid('HSN code must be up to 8 digits.');
    const f = { gstRateBp, salePricePaise: money(merged.salePrice, 'sale price'), purchasePricePaise: money(merged.purchasePrice, 'purchase price'),
      reorderMilli: qty(merged.reorderLevel, 'reorder level'), openingQtyMilli: qty(merged.openingQty, 'opening quantity'),
      openingRatePaise: money(openingRate, 'opening rate'), hsnCode: hsn };
    if (f.salePricePaise < 0 || f.purchasePricePaise < 0 || f.openingRatePaise < 0) throw invalid('Prices cannot be negative.');
    if (f.reorderMilli < 0 || f.openingQtyMilli < 0) throw invalid('Quantities cannot be negative.');
    return f;
  }

  createItem(input) {
    return this._tx(() => {
      const name = needText(input.name, 'Item name', 160);
      if (!this.unitById(input.unitId)) throw notFound('Unit not found.');
      if (this.state.items.some((i) => i.name.toLowerCase() === name.toLowerCase())) throw conflict('An item with this name already exists.');
      const sku = optText(input.sku, 60, 'SKU');
      if (sku && this.state.items.some((i) => i.sku && i.sku.toLowerCase() === sku.toLowerCase())) throw conflict('An item with this SKU already exists.');
      const i = { id: this.newId(), name, sku, unitId: input.unitId, isActive: input.isActive ?? true, ...this._itemFields(input) };
      this.state.items.push(i); this._put('item', i);
      return this.mapItem(i, i.openingQtyMilli);
    });
  }

  updateItem(id, input) {
    return this._tx(() => {
      const idx = this.state.items.findIndex((i) => i.id === id);
      if (idx < 0) throw notFound('Item not found.');
      const cur = this.state.items[idx];
      const curIn = { gstRate: cur.gstRateBp / 100, salePrice: rupees(cur.salePricePaise), purchasePrice: rupees(cur.purchasePricePaise),
        reorderLevel: units3(cur.reorderMilli), openingQty: units3(cur.openingQtyMilli), openingRate: rupees(cur.openingRatePaise), hsnCode: cur.hsnCode };
      const i = { ...cur, ...this._itemFields(input, curIn) };
      if (input.name !== undefined) {
        i.name = needText(input.name, 'Item name', 160);
        if (this.state.items.some((x) => x.id !== id && x.name.toLowerCase() === i.name.toLowerCase())) throw conflict('An item with this name already exists.');
      }
      if (input.sku !== undefined) {
        i.sku = optText(input.sku, 60, 'SKU');
        if (i.sku && this.state.items.some((x) => x.id !== id && x.sku && x.sku.toLowerCase() === i.sku.toLowerCase())) throw conflict('An item with this SKU already exists.');
      }
      if (input.unitId !== undefined) { if (!this.unitById(input.unitId)) throw notFound('Unit not found.'); i.unitId = input.unitId; }
      if (input.isActive !== undefined) i.isActive = Boolean(input.isActive);
      this.state.items[idx] = i; this._put('item', i);
      return this.mapItem(i, this.stockMilli().get(id) ?? 0);
    });
  }

  // ----- vouchers -----
  _buildItemVoucher(input) {
    if (!input.items?.length) throw invalid('Add at least one item.');
    const org = this.state.org;
    if (input.payMode && input.partyLedgerId) throw invalid('Cash or UPI applies only when no customer is chosen.');
    if (input.payMode && input.type !== 'sales') throw invalid('Cash or UPI applies only to a sale.');
    const partyId = input.partyLedgerId || (input.payMode === 'upi' ? this.ensureBankLedger() : this.ledgerCode('cash'));
    const party = this.ledgerById(partyId);
    if (!party) throw notFound('Party ledger not found.');
    if (!party.isActive) throw invalid('That party ledger is inactive.');
    const isSalesSide = input.type === 'sales' || input.type === 'credit_note';
    const accountId = input.accountLedgerId || this.ledgerCode(isSalesSide ? 'sales' : 'purchase');
    const account = this.ledgerById(accountId);
    if (!account) throw notFound('Sales/Purchase ledger not found.');
    const want = isSalesSide ? 'sales_accounts' : 'purchase_accounts';
    const ac = this.groupCodes(account);
    if (ac.group !== want && ac.parent !== want) throw invalid(`Choose a ledger under ${isSalesSide ? 'Sales Accounts' : 'Purchase Accounts'} for this bill.`);
    if (!account.isActive) throw invalid(`${account.name} is inactive.`);

    const registered = Boolean(org.gstin);
    const pos = input.placeOfSupply || party.stateCode || org.stateCode || null;
    const interState = registered && Boolean(org.stateCode && pos && org.stateCode !== pos);
    const lines = input.items.map((l, idx) => {
      const it = this.itemById(l.stockItemId);
      if (!it) throw notFound(`Item on line ${idx + 1} not found.`);
      if (!it.isActive) throw invalid(`${it.name} is inactive.`);
      const qtyMilli = qty(l.qty, `quantity on line ${idx + 1}`);
      if (qtyMilli <= 0) throw invalid(`Quantity on line ${idx + 1} must be more than 0.`);
      const dec = this.unitById(it.unitId)?.decimals ?? 0;
      if (qtyMilli % 10 ** (3 - dec) !== 0) throw invalid(`${it.name} allows ${dec} decimal places in quantity.`);
      if (l.rate === undefined || l.rate === null || l.rate === '') throw invalid(`Enter a rate on line ${idx + 1}.`);
      const ratePaise = money(l.rate, `rate on line ${idx + 1}`);
      const discountPaise = money(l.discount ?? 0, `discount on line ${idx + 1}`);
      if (ratePaise < 0 || discountPaise < 0) throw invalid('Rate and discount cannot be negative.');
      const gstRateBp = registered ? (l.gstRate != null ? money(l.gstRate, 'GST rate') : it.gstRateBp) : 0;
      if (gstRateBp < 0 || gstRateBp > 10000) throw invalid('GST rate must be between 0 and 100.');
      return { stockItemId: it.id, itemName: it.name, hsnCode: it.hsnCode ?? null, unitSymbol: this.unitById(it.unitId)?.symbol ?? null,
        description: String(l.description ?? '').slice(0, 300), qtyMilli, ratePaise, discountPaise, gstRateBp };
    });
    let inv;
    try { inv = computeInvoice(lines, { interState, roundToRupee: input.roundOff !== false }); } catch (e) { throw invalid(e.message); }
    if (inv.total <= 0) throw invalid('Invoice total must be more than zero.');
    const s = { sales: -1, credit_note: 1, purchase: 1, debit_note: -1 }[input.type];
    const taxCodes = isSalesSide ? { cgst: 'output_cgst', sgst: 'output_sgst', igst: 'output_igst' } : { cgst: 'input_cgst', sgst: 'input_sgst', igst: 'input_igst' };
    const entries = [{ ledgerId: partyId, amount: -s * inv.total }, { ledgerId: accountId, amount: s * inv.taxable }];
    for (const k of ['cgst', 'sgst', 'igst']) if (inv[k]) entries.push({ ledgerId: this.ledgerCode(taxCodes[k]), amount: s * inv[k] });
    if (inv.roundOff) entries.push({ ledgerId: this.ledgerCode('round_off'), amount: s * inv.roundOff });
    const stockSign = { sales: -1, credit_note: 1, purchase: 1, debit_note: -1 }[input.type];
    const items = lines.map((l, i) => ({ ...l, taxable: inv.lines[i].taxable, cgst: inv.lines[i].cgst, sgst: inv.lines[i].sgst, igst: inv.lines[i].igst,
      stockQtyMilli: stockSign * l.qtyMilli }));
    return { partyLedgerId: partyId, placeOfSupply: pos, entries: entries.filter((e) => e.amount !== 0), items,
      totals: { taxable: inv.taxable, tax: inv.tax, roundOff: inv.roundOff, total: inv.total } };
  }

  _buildAdjustment(input) {
    if (!input.items?.length) throw invalid('Add at least one item.');
    if (input.entries?.length) throw invalid('A stock adjustment has no ledger lines.');
    if (!String(input.narration ?? '').trim()) throw invalid('Give a reason (e.g. damaged, expired, stock count).');
    const items = input.items.map((l, idx) => {
      const it = this.itemById(l.stockItemId);
      if (!it) throw notFound(`Item on line ${idx + 1} not found.`);
      if (!l.direction) throw invalid(`Choose in or out on line ${idx + 1}.`);
      const qtyMilli = qty(l.qty, `quantity on line ${idx + 1}`);
      if (qtyMilli <= 0) throw invalid(`Quantity on line ${idx + 1} must be more than 0.`);
      const dec = this.unitById(it.unitId)?.decimals ?? 0;
      if (qtyMilli % 10 ** (3 - dec) !== 0) throw invalid(`${it.name} allows ${dec} decimal places in quantity.`);
      const ratePaise = money(l.rate ?? ((it.purchasePricePaise || it.openingRatePaise || 0) / 100), 'rate');
      return { stockItemId: it.id, itemName: it.name, hsnCode: it.hsnCode ?? null, unitSymbol: this.unitById(it.unitId)?.symbol ?? null,
        description: String(l.description ?? '').slice(0, 300), qtyMilli, ratePaise, discountPaise: 0, gstRateBp: 0,
        taxable: 0, cgst: 0, sgst: 0, igst: 0, stockQtyMilli: l.direction === 'out' ? -qtyMilli : qtyMilli };
    });
    return { partyLedgerId: null, placeOfSupply: null, entries: [], items, totals: { taxable: 0, tax: 0, roundOff: 0, total: 0 } };
  }

  _buildAccountVoucher(input) {
    if (input.items?.length) throw invalid('Items are only allowed on sales, purchase and note vouchers.');
    if ((input.entries?.length ?? 0) < 2) throw invalid('Add at least one debit and one credit line.');
    const isCb = (l) => { const c = this.groupCodes(l); return CASH_BANK_GROUPS.has(c.group) || CASH_BANK_GROUPS.has(c.parent); };
    const entries = input.entries.map((e, i) => {
      const amt = e.debit != null ? money(e.debit, `debit on line ${i + 1}`) : -money(e.credit, `credit on line ${i + 1}`);
      if (amt === 0 || (e.debit != null && amt < 0) || (e.credit != null && amt > 0)) throw invalid(`Amount on line ${i + 1} must be more than zero.`);
      return { ledgerId: e.ledgerId, amount: amt };
    });
    const sum = entries.reduce((a, e) => a + e.amount, 0);
    if (sum !== 0) throw invalid(`Debits and credits must be equal (difference ${(Math.abs(sum) / 100).toFixed(2)}).`);
    const info = new Map();
    for (const e of entries) {
      const l = this.ledgerById(e.ledgerId);
      if (!l) throw notFound('A ledger in this voucher was not found.');
      if (!l.isActive) throw invalid(`${l.name} is inactive.`);
      info.set(e.ledgerId, l);
    }
    const dr = entries.filter((e) => e.amount > 0).map((e) => info.get(e.ledgerId));
    const cr = entries.filter((e) => e.amount < 0).map((e) => info.get(e.ledgerId));
    if (input.type === 'receipt' && !dr.some(isCb)) throw invalid('A receipt must debit a cash or bank ledger.');
    if (input.type === 'payment' && !cr.some(isCb)) throw invalid('A payment must credit a cash or bank ledger.');
    if (input.type === 'contra' && ![...dr, ...cr].every(isCb)) throw invalid('Contra is only between cash and bank ledgers.');
    const total = entries.filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
    let party = input.partyLedgerId || null;
    if (!party && (input.type === 'receipt' || input.type === 'payment')) party = (input.type === 'receipt' ? cr : dr).find((l) => !isCb(l))?.id ?? null;
    return { partyLedgerId: party, placeOfSupply: null, entries, items: [], totals: { taxable: 0, tax: 0, roundOff: 0, total } };
  }

  /**
   * @param {object} input same shape as POST /orgs/:id/vouchers
   * @param {{idempotencyKey?:string}} opts a retry with the same key returns the first result
   */
  createVoucher(input, { idempotencyKey } = {}) {
    if (idempotencyKey && this.state.idem[idempotencyKey]) {
      const v = this.state.vouchers.find((x) => x.id === this.state.idem[idempotencyKey]);
      if (v) return this.mapVoucherFull(v);
    }
    return this._tx(() => {
      if (!VOUCHER_TYPES.has(input.type)) throw invalid('Unknown voucher type.');
      if (!DATE_RE.test(String(input.date ?? ''))) throw invalid('Date must look like 2026-04-01.');
      const org = this.state.org;
      if (input.date < org.booksFrom) throw invalid(`Date is before the books start date (${org.booksFrom}).`);
      const max = localDateString(new Date(this.now().getTime() + 31 * 86400000));
      if (input.date > max) throw invalid('Date is too far in the future. Check the year.');
      const reference = optText(input.reference, 80, 'Reference');
      const narration = optText(input.narration, 1000, 'Narration');
      const built = input.type === 'stock_adjustment' ? this._buildAdjustment(input)
        : ITEM_TYPES.has(input.type) ? this._buildItemVoucher(input) : this._buildAccountVoucher(input);

      if (input.type === 'purchase' && built.partyLedgerId && reference) {
        const dup = this.state.vouchers.find((v) => v.type === 'purchase' && v.status === 'posted' && v.partyLedgerId === built.partyLedgerId
          && v.reference.trim().toLowerCase() === reference.toLowerCase() && v.id !== input.replacesVoucherId);
        if (dup) throw conflict(`This supplier bill (${reference}) is already entered as ${voucherNumberLabel(dup.type, dup.fyStart, dup.number)}.`);
      }
      const fy = fyStart(input.date, org.fyStartMonth);
      const key = `${input.type}|${fy}`;
      const number = (this.state.seq[key] ?? 0) + 1;
      this.state.seq[key] = number;
      const v = { id: this.newId(), type: input.type, fyStart: fy, number, date: input.date, partyLedgerId: built.partyLedgerId,
        placeOfSupply: built.placeOfSupply, reference, narration, taxable: built.totals.taxable, tax: built.totals.tax,
        roundOff: built.totals.roundOff, total: built.totals.total, status: 'posted', cancelReason: null, cancelledAt: null,
        createdAt: this.now().toISOString(), entries: built.entries, items: built.items };
      this.state.vouchers.push(v); this._put('voucher', v);
      if (idempotencyKey) {
        this.state.idem[idempotencyKey] = v.id;
        const keys = Object.keys(this.state.idem);
        if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete this.state.idem[k];
      }
      if (input.replacesVoucherId) {
        const old = this.state.vouchers.find((x) => x.id === input.replacesVoucherId);
        if (!old) throw notFound('The voucher being corrected was not found.');
        if (old.status !== 'posted') throw badRequest('The voucher being corrected is already cancelled.');
        if (old.type !== input.type) throw badRequest('A correction must be the same voucher type as the original.');
        old.status = 'cancelled'; old.cancelledAt = this.now().toISOString();
        old.cancelReason = `Corrected: replaced by ${voucherNumberLabel(v.type, v.fyStart, v.number)}`;
        this._put('voucher', old);
      }
      this._put('seq', { id: 'seq', value: this.state.seq });
      if (idempotencyKey) this._put('idem', { id: 'idem', value: this.state.idem });
      return this.mapVoucherFull(v);
    });
  }

  cancelVoucher(id, reason) {
    return this._tx(() => {
      const v = this.state.vouchers.find((x) => x.id === id);
      if (!v) throw notFound('Voucher not found.');
      if (v.status !== 'posted') throw badRequest('This voucher is already cancelled.');
      v.status = 'cancelled'; v.cancelledAt = this.now().toISOString(); v.cancelReason = optText(reason, 300, 'Reason');
      this._put('voucher', v);
      return this.mapVoucherFull(v);
    });
  }

  mapVoucher(v) {
    return { id: v.id, type: v.type, number: v.number, label: voucherNumberLabel(v.type, v.fyStart, v.number), date: v.date, fyStart: v.fyStart,
      partyLedgerId: v.partyLedgerId, partyName: v.partyLedgerId ? this.ledgerById(v.partyLedgerId)?.name ?? null : null,
      paidBy: this._paidBy(v.partyLedgerId),
      placeOfSupply: v.placeOfSupply, reference: v.reference, narration: v.narration, taxableTotal: rupees(v.taxable), taxTotal: rupees(v.tax),
      roundOff: rupees(v.roundOff), total: rupees(v.total), status: v.status, cancelReason: v.cancelReason, cancelledAt: v.cancelledAt,
      createdBy: this.state.user?.name ?? null, createdAt: v.createdAt };
  }

  _paidBy(partyLedgerId) {
    const code = partyLedgerId ? this.ledgerById(partyLedgerId)?.code : null;
    return code === 'bank' ? 'upi' : code === 'cash' ? 'cash' : null;
  }

  mapVoucherFull(v) {
    return { ...this.mapVoucher(v),
      entries: v.entries.map((e) => ({ ledgerId: e.ledgerId, ledgerName: this.ledgerById(e.ledgerId)?.name, debit: e.amount > 0 ? rupees(e.amount) : 0, credit: e.amount < 0 ? rupees(-e.amount) : 0 })),
      items: v.items.map((i) => { const it = this.itemById(i.stockItemId); // bills keep the name, HSN and unit from the day they were made
        return { stockItemId: i.stockItemId, name: i.itemName ?? it?.name, hsnCode: i.itemName != null ? i.hsnCode : it?.hsnCode,
        unit: i.itemName != null ? i.unitSymbol : this.unitById(it?.unitId)?.symbol, description: i.description, qty: units3(i.qtyMilli), rate: rupees(i.ratePaise), discount: rupees(i.discountPaise),
        taxableValue: rupees(i.taxable), gstRate: i.gstRateBp / 100, cgst: rupees(i.cgst), sgst: rupees(i.sgst), igst: rupees(i.igst), stockQty: units3(i.stockQtyMilli) }; }) };
  }

  getVoucher(id) {
    const v = this.state.vouchers.find((x) => x.id === id);
    if (!v) throw notFound('Voucher not found.');
    return this.mapVoucherFull(v);
  }

  listVouchers({ type, from, to, party, limit = 100, offset = 0 } = {}) {
    const idx = new Map(this.state.vouchers.map((v, i) => [v.id, i]));
    const rows = this.state.vouchers.filter((v) => (!type || v.type === type) && (!from || v.date >= from) && (!to || v.date <= to)
      && (!party || v.partyLedgerId === party));
    // Newest first; bills saved in the same instant keep their saving order (later one first), like the server.
    rows.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : idx.get(b.id) - idx.get(a.id)) : (a.date < b.date ? 1 : -1)));
    const lim = Math.min(Number(limit) || 100, 500); const off = Math.max(Number(offset) || 0, 0);
    return rows.slice(off, off + lim).map((v) => this.mapVoucher(v));
  }
}
