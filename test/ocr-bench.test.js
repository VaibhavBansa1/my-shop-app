// Regression test on text the phone's reader (ML Kit) returned for 20 made-up invoice pictures:
// 4 layouts x clean / blurred / tilted / shadowed / dark. Run `node scripts/ocr-bench.mjs` for the full table.
// The floors below are set just under today's counts; a change that makes reading worse fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoreAll } from '../scripts/ocr-bench.mjs';
import { parseInvoiceText } from '../shared/invoiceParser.js';

const DIR = new URL('./fixtures/ocr-bench', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const fields = (s) => s.invoiceNumber + s.date + s.gstin + s.total;

test('invoice reading stays at or above the counted level on the saved pictures', () => {
  const r = scoreAll(DIR);
  assert.ok(fields(r.all) >= 62, `fields right ${fields(r.all)}/80`);
  assert.ok(r.all.lines >= 50, `item lines right ${r.all.lines}/75`);
  assert.ok(r.all.numbersOnly >= 60, `lines with right numbers ${r.all.numbersOnly}/75`);
  assert.ok(r.byCondition.clean.lines >= 13, 'clean pictures keep working');
});

test('every line the parser rebuilds has quantity x rate equal to its amount (less discount)', () => {
  const raw = JSON.parse(readFileSync(`${DIR}/raw.json`, 'utf8'));
  for (const [name, text] of Object.entries(raw)) {
    if (text == null) continue;
    const d = parseInvoiceText(text);
    for (const it of d.items) {
      const gap = Math.abs(it.qty * it.rate - it.discount - it.amount);
      assert.ok(gap <= Math.max(0.51, it.amount * 0.001), `${name}: ${it.description} ${it.qty} x ${it.rate} is not ${it.amount}`);
    }
    if (d.itemsRebuilt) assert.ok(d.warnings.some((w) => /separate columns/.test(w)), `${name}: the person is told to check the lines`);
  }
});

test('a few unreadable or empty readings give no invented lines', () => {
  for (const t of ['', 'Total 100', 'Item\nRice\nSugar\nGrand Total 500.00', 'Qty\n1\n2\n3\nRate\n5\n6\n7\nAmount\n5\n12\n21']) {
    assert.deepEqual(parseInvoiceText(t).items.filter((i) => i.amount > 0 && Math.abs(i.qty * i.rate - i.amount) > 1), []);
  }
  assert.equal(parseInvoiceText('Item\nRice\nSugar\nGrand Total 500.00').items.length, 0);
});

test('a quantity that was not read is worked out from amount / rate, and the person is told', () => {
  const text = ['Demo Shop', 'GSTIN: 23LMNOP9012Q1Z6', 'Description', 'Oil Tin', 'Flour 5kg', 'Qty', '12', 'Rate', '2250.00', '380.00', 'Amount', '9000.00', '4560.00',
    'Total Taxable: 13560.00', 'Invoice Total: 14238.00'].join('\n');
  const d = parseInvoiceText(text);
  assert.deepEqual(d.items.map((i) => [i.qty, i.rate, i.amount]), [[4, 2250, 9000], [12, 380, 4560]]);
  assert.ok(d.warnings.some((w) => /worked out/.test(w)));
});

test('OCR look-alike mistakes in a GSTIN are repaired only when exactly one fix passes the checksum', async () => {
  const { repairGstin } = await import('../shared/gstin.js');
  assert.equal(repairGstin('23UVWXY3456ZIZT'), '23UVWXY3456Z1ZT'); // 1 read as I
  assert.equal(repairGstin('23PORSX5678K1Z6'), '23PQRSX5678K1Z6'); // Q read as O
  assert.equal(repairGstin('23PQRSX5678K1Z7'), null);              // wrong check character is not "fixed" blindly
});
