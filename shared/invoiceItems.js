// Puts item lines back together when the phone reader returns a table as separate blocks:
// all the names in one block, the quantities in another, the rates and amounts in others, sometimes in a
// different order. A row is only accepted when quantity x rate = amount, and the set of rows is only
// trusted when the amounts add up to a total (taxable value / sub total) printed on the same bill.
// It is always a suggestion: the app shows every line and the person confirms it.
import { parseAmount } from './invoiceParser.js';

const NUM_RE = /-?\d{1,3}(?:,\d{2,3})+(?:\.\d{1,3})?(?!\d)|-?\d+(?:\.\d{1,3})?/g;
const round2 = (n) => Math.round(n * 100) / 100;
const cents = (n) => Math.round(n * 100);

const LABEL_RE = new RegExp('\\b(?:total|cgst|sgst|igst|utgst|gstin|gst|invoice|dated?|round|bank|ifsc|phone|mob|pin|hsn|sac|qty|quantity|rate|product|products|goods|particular|details|amount|amnt|amt|items?|description|particulars|tax|taxable|value|email|disc|discount|unit|uom|mrp|sr|sno|no|nos|pcs?|net|sub|add|less|original|duplicate|bill|cash|memo|signature|terms|payable|words|rupees)\\b', 'gi');
const HSN_CLOSER = /\(\s*(?:HSN|SAC)\b[:\s-]*(\d{4,8})\s*\)?\s*$/i;
const SKIP_NUMBER_LINE = /gstin|gst\s*no|invoice|bill\s*no|\bdate|dated|phone|mob|ifsc|bank|@|a\/c|\bpan\b/i;

export function isDescriptionLine(line) {
  const l = line.replace(/\(\s*(?:HSN|SAC)\b[^)]*\)?/gi, ' ');
  const letters = l.replace(/[^A-Za-z]/g, '').length;
  const compact = l.replace(/\s/g, '').length;
  if (letters < 3 || letters / compact <= 0.5) return false;
  return l.replace(LABEL_RE, ' ').replace(/[^A-Za-z]/g, '').length >= 3;
}

function numberTokens(lines) {
  const toks = [];
  lines.forEach((raw, li) => {
    if (SKIP_NUMBER_LINE.test(raw)) return;
    const letters = raw.replace(/[^A-Za-z]/g, '').length;
    if (letters > 5) return;
    const l = raw.replace(/\d+(?:\.\d+)?\s*%/g, ' ');
    for (const m of l.matchAll(NUM_RE)) {
      const v = parseAmount(m[0]);
      if (v != null && v > 0) toks.push({ v, li, i: toks.length, dec: m[0].includes('.'), raw: m[0] });
    }
  });
  return toks;
}

function findTriples(toks) {
  const out = [];
  const seen = new Set();
  for (const q of toks) {
    if (q.v >= 100000) continue;
    for (const r of toks) {
      if (r === q || r.i < q.i) continue; // quantity is the number printed first (rate x qty gives the same row)
      const gross = q.v * r.v;
      const tol = gross >= 100 ? Math.max(0.51, gross * 0.001) : 0.011; // a bill rounded to the rupee can differ by up to 50 paise
      for (const a of toks) {
        if (a === q || a === r || Math.abs(a.v - gross) > tol) continue;
        const key = `${q.i}|${r.i}|${a.i}`;
        if (!seen.has(key)) { seen.add(key); out.push({ q, r, a }); }
      }
    }
  }
  return out;
}

// Pick k rows that do not share a number and whose amounts add up to a printed number.
// strict: each column keeps its own order, so quantities and amounts must both run down the page in order.
function choose(triples, k, targets, minSum = 0, strict = true, cap = 200000) {
  const sorted = [...triples].sort((x, y) => x.q.i - y.q.i);
  const maxT = Math.max(0, ...targets.keys());
  let nodes = 0; let best = null;
  const used = new Set();
  const chosen = [];
  (function go(from, sum) {
    if (nodes++ > cap) return;
    if (chosen.length === k) {
      const own = new Set(chosen.flatMap((t) => [t.q.i, t.r.i, t.a.i]));
      const hit = (targets.get(sum) ?? []).some((i) => !own.has(i));
      if (hit && sum >= minSum) {
        let order = 0;
        for (let i = 1; i < chosen.length; i++) if (chosen[i].a.i > chosen[i - 1].a.i) order++;
        if (!best || order > best.order) best = { rows: [...chosen], order };
      }
      return;
    }
    for (let x = from; x < sorted.length; x++) {
      const t = sorted[x];
      if (nodes++ > cap) return;
      if (used.has(t.q.i) || used.has(t.r.i) || used.has(t.a.i)) continue;
      if (strict && chosen.length && (t.a.i < chosen[chosen.length - 1].a.i || t.q.i < chosen[chosen.length - 1].q.i)) continue;
      const s = sum + cents(t.a.v);
      if (s > maxT + 100) continue;
      used.add(t.q.i); used.add(t.r.i); used.add(t.a.i); chosen.push(t);
      go(x + 1, s);
      chosen.pop(); used.delete(t.q.i); used.delete(t.r.i); used.delete(t.a.i);
    }
  })(0, 0);
  return best;
}

/**
 * @param {string[]} lines  cleaned OCR lines
 * @param {{gstinLine?: number, taxable?: number|null}} ctx
 * @returns {{items: object[], verified: boolean, mismatch: boolean}}
 */
export function rebuildItems(lines, ctx = {}) {
  const none = { items: [], verified: false, mismatch: false, orderUncertain: false, derivedQty: 0 };
  // The table header: a line made only of heading words, such as 'Description', 'Item', 'No Product', 'Description of Goods'.
  const HEAD = /^(sr|sl|no|s|name|of|and|description|particulars?|items?|products?|goods|details|services)$/i;
  const start = lines.findIndex((l) => { const w = l.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean); return w.length > 0 && w.length <= 5 && w.every((x) => HEAD.test(x)) && w.some((x) => /^(description|particulars?|items?|products?|goods|details)$/.test(x)); });

  // Names
  let cands = [];
  lines.forEach((l, li) => { if (li > start && isDescriptionLine(l) && !SKIP_NUMBER_LINE.test(l)) cands.push({ text: l, li }); });
  const stacked = cands.filter((c) => HSN_CLOSER.test(c.text)).length >= 2;
  let names = [];
  if (stacked) {
    let buf = [];
    for (const c of cands) {
      const m = c.text.match(HSN_CLOSER);
      buf.push(c.text.replace(HSN_CLOSER, '').trim());
      if (m) { names.push({ description: buf.join(' ').replace(/\s+/g, ' ').trim(), hsn: m[1] }); buf = []; }
    }
  } else {
    names = cands.map((c) => {
      const m = c.text.match(/^(.*?)\s+(\d{4}|\d{6}|\d{8})$/); // 'Sugar 1kg 1701': the HSN code printed after the name
      return { description: (m ? m[1] : c.text).replace(/[|:]+/g, ' ').replace(/\s+/g, ' ').trim(), hsn: m ? m[2] : null, li: c.li };
    });
  }

  // Numbers
  const toks = numberTokens(lines);
  const triples = findTriples(toks);
  if (!triples.length) return none;
  const targets = new Map();
  // Every number printed anywhere is a possible "sub total" to check the amounts against.
  const all = [];
  lines.forEach((l, li) => { for (const m of l.matchAll(NUM_RE)) { const v = parseAmount(m[0]); if (v != null && v > 0) all.push({ v, li, dec: m[0].includes('.') }); } });
  const tokIndexOf = new Map(toks.map((t) => [`${t.li}|${t.v}`, t.i]));
  all.forEach((n, idx) => {
    const k = cents(n.v);
    // Use -(idx+1) for numbers outside the item tokens so they can never collide with a row's own token.
    const id = tokIndexOf.get(`${n.li}|${n.v}`) ?? -(idx + 1);
    if (!targets.has(k)) targets.set(k, []);
    targets.get(k).push(id);
  });
  if (ctx.taxable != null && !targets.has(cents(ctx.taxable))) targets.set(cents(ctx.taxable), [-1e9]);
  // No printed sub total? Work it out from the invoice total: total less two equal tax amounts (CGST = SGST), or total / (1 + one GST rate).
  // Allow 50 paise either way for round-off.
  if (ctx.total) {
    const M = ctx.total;
    const addTarget = (v) => { const c = cents(v); for (let d = -50; d <= 50; d++) if (c + d > 0) { if (!targets.has(c + d)) targets.set(c + d, []); targets.get(c + d).push(-2e9); } };
    const seenCount = new Map();
    for (const n of all) seenCount.set(cents(n.v), (seenCount.get(cents(n.v)) ?? 0) + 1);
    for (const [k, c] of seenCount) if (c >= 2 && k / 100 >= M * 0.01 && (k / 100) * 2 < M * 0.5) addTarget(M - (k / 100) * 2);
    for (const rate of [5, 12, 18, 28]) addTarget(M / (1 + rate / 100));
  }

  // The item amounts are most of the invoice total, so a set of rows that adds up to a tiny number is a coincidence.
  const biggest = Math.max(0, ...all.filter((n) => n.dec).map((n) => n.v));
  const minSum = cents(biggest * 0.5);
  const nNames = names.length;
  const rowsFor = (sizes) => { for (const k of sizes) { const b = choose(triples, k, targets, minSum); if (b) return b.rows; } return null; };
  // Try the biggest set of rows first: a larger set that still adds up to a printed number is far less likely to be a coincidence.
  const sizes = Array.from({ length: Math.min(12, triples.length) }, (_, i) => Math.min(12, triples.length) - i);
  let rows = rowsFor(sizes);
  let derivedQty = 0;
  if (!rows) {
    // A quantity the reader dropped or misread can be worked out as amount / rate, when it comes out as a whole number
    // and the rows still add up to a printed total.
    const extra = [];
    toks.forEach((r) => {
      if (!(r.dec || r.v >= 100)) return;
      toks.forEach((a) => {
        if (a.i <= r.i || !(a.dec || a.v >= 100) || a.v <= r.v) return;
        const q = a.v / r.v;
        if (Math.abs(q - Math.round(q)) < 1e-9 && q >= 2 && q < 10000) extra.push({ q: { v: Math.round(q), i: r.i - 0.5, derived: true }, r, a });
      });
    });
    const all2 = [...triples, ...extra];
    for (const k of Array.from({ length: Math.min(12, all2.length) }, (_, i) => Math.min(12, all2.length) - i)) {
      const b = choose(all2, k, targets, minSum);
      if (b) { rows = b.rows; derivedQty = rows.filter((t) => t.q.derived).length; break; }
    }
  }
  let verified = !!rows;
  if (!rows) {
    // Not verifiable (no printed sub total, or a misread number): accept only when the numbers and the names agree one-to-one.
    const picked = []; const used = new Set();
    for (const t of [...triples].sort((x, y) => x.q.i - y.q.i)) {
      if (used.has(t.q.i) || used.has(t.r.i) || used.has(t.a.i)) continue;
      used.add(t.q.i); used.add(t.r.i); used.add(t.a.i); picked.push(t);
    }
    if (nNames > 0 && picked.length === nNames && triples.length === nNames) rows = picked; else return none;
  }
  rows = [...rows].sort((x, y) => x.q.i - y.q.i);

  // Too many names: the extra ones are the supplier's name and address lines (just above the GSTIN) or trailing labels.
  let orderUncertain = false;
  if (!stacked && names.length > rows.length) {
    const gl = ctx.gstinLine ?? lines.findIndex((l) => /gst/i.test(l) && /\d/.test(l));
    if (gl != null && gl > 0) {
      let above = 0;
      const drop = new Set();
      for (let li = gl - 1; li > start && above < 2; li--) {
        if (isDescriptionLine(lines[li])) { drop.add(li); above++; }
      }
      const kept = names.filter((n) => !drop.has(n.li));
      if (kept.length >= rows.length) {
        // If the supplier's own lines were sitting in the middle of the names, the photo mixed up the blocks.
        const lo = kept[0]?.li; const hi = kept[kept.length - 1]?.li;
        orderUncertain = [...drop].some((li) => li > lo && li < hi);
        names = kept;
      }
    }
    names = names.slice(0, rows.length);
  }

  // HSN column: lines that are only a 4/6/8 digit whole number, in order.
  const hsnCol = lines.filter((l) => /^\d{4}$|^\d{6}$|^\d{8}$/.test(l.trim())).map((l) => l.trim());
  const useCol = !stacked && hsnCol.length === rows.length;

  const items = rows.map((t, i) => {
    const n = names[i];
    // '1006 10 1200 12000': an HSN code printed in the same row, ahead of the quantity.
    const inRow = toks.find((x) => x.li === t.q.li && x.i < t.q.i && x !== t.r && x !== t.a && /^(\d{4}|\d{6}|\d{8})$/.test(x.raw))?.raw ?? null;
    return { description: (n?.description || `Item ${i + 1} (name not read)`).slice(0, 120), hsn: n?.hsn ?? inRow ?? (useCol ? hsnCol[i] : null),
      qty: t.q.v, rate: round2(t.r.v), amount: round2(t.a.v), discount: round2(Math.max(t.q.v * t.r.v - t.a.v, 0)), gstRate: null };
  });
  return { items, verified, mismatch: names.length !== rows.length, orderUncertain, derivedQty };
}
