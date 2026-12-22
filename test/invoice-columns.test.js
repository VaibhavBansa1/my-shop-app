// Phone OCR returns a table's columns as separate lines in a different order (seen on a real run).
// The parser must still put the item lines back together, and must not touch the normal row-by-row case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInvoiceText } from '../shared/invoiceParser.js';

const COLUMNS = ['TAX INVOICE', 'Sample Traders', 'GSTIN: 23ABCDE1234F1Z8', 'Invoice No: INV-1042', 'Date: 20/12/2026',
  'Item', 'Rice 25kg', 'HSN Qty Rate Amount', 'Sugar 1kg 1701', 'Total Taxable Value', 'CGST 2.5%', '1006 10 1200 12000',
  'SGST 2.5%', 'Grand Total', '20 45 900', '12900', '322.50', '322.50', '13545.00'].join('\n');

test('item lines are rebuilt when the phone reads table columns separately', () => {
  const d = parseInvoiceText(COLUMNS);
  assert.equal(d.invoiceNumber, 'INV-1042');
  assert.equal(d.invoiceDate, '2026-12-20');
  assert.equal(d.items.length, 2);
  assert.deepEqual(d.items.map((i) => [i.description, i.hsn, i.qty, i.rate, i.amount]),
    [['Rice 25kg', '1006', 10, 1200, 12000], ['Sugar 1kg', '1701', 20, 45, 900]]);
  assert.ok(d.warnings.some((w) => /separate columns/.test(w)), 'the user is told to check the lines');
});

test('a normal one-line-per-row invoice is read as before', () => {
  const d = parseInvoiceText('Shop\nInvoice No: A-7\nDate: 01/04/2026\nItem HSN Qty Rate Amount\nRice 1006 10 1200 12000\nSugar 1701 20 45 900\nTotal 12900');
  assert.equal(d.items.length, 2);
  assert.ok(!d.warnings.some((w) => /separate columns/.test(w)));
});

test('nothing is invented when there are no amount rows', () => {
  const d = parseInvoiceText('Shop\nItem\nRice 25kg\nSugar 1kg\nGrand Total');
  assert.equal(d.items.length, 0);
});