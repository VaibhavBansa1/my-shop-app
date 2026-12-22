# Invoice scanning (OCR)

See [ADR-0007](adr/0007-hybrid-invoice-ocr.md) for the decision.

## Flow
```
 phone camera / web upload
        │
        ├─ phone with ML Kit ──► text ──► POST /orgs/{org}/ocr/parse   {text}
        │
        └─ otherwise ──► JPEG ≤2000px ──► POST /orgs/{org}/ocr/invoice  (image/jpeg|png body)
                                              │ checks: type sniff, ≤8 MB, ≤40 MP, ≥200 px
                                              │ Tesseract (PSM 4, offline eng data), 45 s timeout
                                              ▼
                         shared/invoiceParser.js  →  draft + warnings
                                              │
                         match supplier (GSTIN) and items (name + HSN) under RLS
                                              ▼
                     user reviews → create supplier/items → save purchase voucher
```

## What the parser extracts
Supplier GSTIN (checksum-validated, repairs O/0, S/5, I/1, Z/2/7 confusions), a supplier-name guess,
invoice number, date (day-first; numeric and month-name formats), taxable value, CGST, SGST/UTGST, IGST,
round-off, grand total, and item lines (description, HSN, qty, rate, amount, discount, GST %).

Warnings: total ≠ taxable + tax; item lines ≠ taxable; CGST ≠ SGST; missing GSTIN/date/items; your own
GSTIN not on the invoice.

## Limits
- On the phone (offline reader), blurry photos give almost no item lines, and bills with a discount column or two-line items are read poorly. The scan screen never saves unconfirmed: each line is shown with the bill's own amount, and "Enter the purchase by hand instead" is one tap away.
- Benchmark (made-up bills, `node scripts/ocr-bench.mjs <folder>`, folder holds raw.json and truth.json). Tuned set of 20 pictures: fields 41 to 63 of 80, item lines 0 to 52 of 75. A second set of 20 (new layouts) scored fields 59 of 80, lines 40 of 100 on its first run, before fixes. A third set of 15 made after those fixes: fields 40 of 60, lines 21 of 80 (delivery-note layout 21 of 35, discount-column 0 of 20, two-line POS 0 of 25 with the numbers right but names unmatched). Only the first set's pictures are in the repo (test/fixtures/ocr-bench).
- Printed invoices work well; handwriting and very skewed or dark photos do not.
- Multi-page invoices: scan each page as a separate purchase or enter manually.
- English only (Hindi text is ignored; numbers and GSTINs still read).

## Configuration
- `OCR_LANG_PATH` — folder with `eng.traineddata.gz` (default: `node_modules/@tesseract.js-data/eng/4.0.0_best_int`).
- One OCR job runs at a time per server process (CPU-bound); scale by adding processes.
