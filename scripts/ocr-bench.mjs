// Scores the invoice parser on saved phone-reader text of made-up invoice pictures.
//   node scripts/ocr-bench.mjs [fixtures-dir]        (default: test/fixtures/ocr-bench)
// A fixtures dir holds raw.json (picture name -> text the phone read, or null if nothing was read) and
// truth.json (layout letter -> the right answers). Picture names start with the layout letter, e.g. A_classic_blur.
// Counts: fields (invoice number, date, supplier GSTIN, total: 4 per picture) and item lines.
// A line is "right" only when quantity, rate and amount are all right AND the name is close to the real one.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseInvoiceText } from '../shared/invoiceParser.js';

const bigrams = (s) => { const t = s.toLowerCase().replace(/[^a-z0-9]/g, ''); const o = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); o.set(g, (o.get(g) ?? 0) + 1); } return o; };
export function nameSimilarity(a, b) {
  const A = bigrams(a); const B = bigrams(b);
  let inter = 0; let sa = 0; let sb = 0;
  for (const [g, n] of A) { sa += n; inter += Math.min(n, B.get(g) ?? 0); }
  for (const n of B.values()) sb += n;
  return sa + sb ? (2 * inter) / (sa + sb) : 0;
}
const same = (a, b) => a != null && Math.abs(a - b) < 0.011;

export function scoreOne(text, truth, { ownGstin = null } = {}) {
  const r = { read: text != null, invoiceNumber: 0, date: 0, gstin: 0, total: 0, lines: 0, numbersOnly: 0, wrong: 0, extracted: 0, truth: truth.items.length };
  if (text == null) return r;
  const p = parseInvoiceText(text, { ownGstin });
  r.invoiceNumber = p.invoiceNumber === truth.invoiceNumber ? 1 : 0;
  r.date = p.invoiceDate === truth.date ? 1 : 0;
  r.gstin = p.supplierGstin === truth.supplierGstin ? 1 : 0;
  r.total = same(p.totals.total, truth.total) ? 1 : 0;
  r.extracted = p.items.length;
  const used = new Set();
  for (const it of p.items) {
    const k = truth.items.findIndex((t, i) => !used.has(i) && same(it.qty, t.qty) && same(it.rate, t.rate) && same(it.amount, t.amount));
    if (k < 0) { r.wrong++; continue; }
    used.add(k); r.numbersOnly++;
    if (nameSimilarity(it.description, truth.items[k].description) >= 0.6) r.lines++;
    else r.wrong++;
  }
  return r;
}

export function scoreAll(dir) {
  const raw = JSON.parse(readFileSync(`${dir}/raw.json`, 'utf8'));
  const truth = JSON.parse(readFileSync(`${dir}/truth.json`, 'utf8'));
  const rows = {};
  for (const [name, text] of Object.entries(raw)) rows[name] = scoreOne(text, truth[name[0]]);
  const sum = (names) => names.reduce((a, n) => { const r = rows[n]; for (const k of ['invoiceNumber', 'date', 'gstin', 'total', 'lines', 'numbersOnly', 'wrong', 'extracted', 'truth']) a[k] = (a[k] ?? 0) + r[k]; a.read = (a.read ?? 0) + (r.read ? 1 : 0); a.n = (a.n ?? 0) + 1; return a; }, {});
  const names = Object.keys(rows);
  const group = (f) => { const o = {}; for (const n of names) (o[f(n)] ??= []).push(n); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sum(v)])); };
  return { rows, all: sum(names), byCondition: group((n) => n.split('_').pop()), byLayout: group((n) => n[0]) };
}

const fields = (s) => s.invoiceNumber + s.date + s.gstin + s.total;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? fileURLToPath(new URL('../test/fixtures/ocr-bench', import.meta.url));
  const res = scoreAll(dir);
  console.log('picture'.padEnd(18), 'inv date gst tot  lines(right) numbers-only wrong  truth');
  for (const [n, r] of Object.entries(res.rows)) console.log(n.padEnd(18), r.read ? `${r.invoiceNumber}   ${r.date}    ${r.gstin}   ${r.total}   ${r.lines}            ${r.numbersOnly}            ${r.wrong}      ${r.truth}` : '(nothing was read)');
  const line = (k, s) => console.log(`${k.padEnd(12)} fields ${fields(s)}/${s.n * 4}  lines right ${s.lines}/${s.truth}  numbers right ${s.numbersOnly}/${s.truth}  wrong lines ${s.wrong}  (${s.read}/${s.n} read)`);
  for (const [k, s] of Object.entries(res.byCondition)) line(k, s);
  for (const [k, s] of Object.entries(res.byLayout)) line(`layout ${k}`, s);
  line('ALL', res.all);
}
