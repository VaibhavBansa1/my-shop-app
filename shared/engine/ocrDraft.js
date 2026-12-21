// Match OCR text of a supplier invoice to this business's supplier ledgers and stock items.
// Same logic as draftFromText() in lib/services/ocr.js, without a database.
import { parseInvoiceText } from '../invoiceParser.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (s) => new Set(norm(s).split(' ').filter((t) => t.length > 1));
export function similarity(a, b) {
  const A = tokens(a); const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0; for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export function draftFromText(books, text, meta = {}) {
  const parsed = parseInvoiceText(text, { ownGstin: books.org.gstin });
  let supplier = null;
  if (parsed.supplierGstin) {
    const l = books.state.ledgers.find((x) => x.gstin === parsed.supplierGstin && x.isActive);
    supplier = l ? { ledgerId: l.id, name: l.name, stateCode: l.stateCode } : null;
  }
  const items = books.state.items.filter((i) => i.isActive);
  const lines = parsed.items.map((l) => {
    const scored = items.map((it) => ({ it, score: similarity(l.description, it.name) + (l.hsn && it.hsnCode === l.hsn ? 0.25 : 0) }))
      .filter((x) => x.score >= 0.3).sort((a, b) => b.score - a.score).slice(0, 3);
    return { ...l,
      match: scored[0] && scored[0].score >= 0.5 ? { stockItemId: scored[0].it.id, name: scored[0].it.name, score: Math.round(scored[0].score * 100) / 100 } : null,
      candidates: scored.map((x) => ({ stockItemId: x.it.id, name: x.it.name, score: Math.round(x.score * 100) / 100 })) };
  });
  return { ...parsed, items: lines, supplier, supplierStateCode: parsed.supplierGstin ? parsed.supplierGstin.slice(0, 2) : null,
    ocr: { engine: meta.engine ?? 'device' }, rawText: String(text).slice(0, 20000) };
}
