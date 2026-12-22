// Shared field rules (shared/fields.js) and that the offline engine and the server schemas enforce them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanInput, emailError, nameError, numberError, phoneError } from '../shared/fields.js';
import { Books } from '../shared/engine/books.js';
import { orgCreateSchema, ledgerSchema } from '../lib/validation.js';

test('phone: empty is fine; real numbers pass; junk, too short and too long do not', () => {
  for (const ok of ['', '9876543210', '+91 98765 43210', '098765 43210', '0755-2345678', '(0755) 2345678', '0751-123456']) assert.equal(phoneError(ok), null, ok);
  for (const bad of ['12345', '98765432101234567', 'abcdefghij', '5876543210', '1111111111', '98765+43210', '++919876543210', '9876543210; drop table'])
    assert.ok(phoneError(bad), bad);
});

test('email, name and number rules', () => {
  assert.equal(emailError(''), null);
  assert.equal(emailError('a@b.in'), null);
  for (const bad of ['a', 'a@', 'a@b', 'a b@c.in', '@c.in', 'a@b..in']) assert.ok(emailError(bad), bad);
  assert.equal(nameError('Asha Stores'), null);
  for (const bad of ['', '   ', '---', 'a\nb']) assert.ok(nameError(bad), JSON.stringify(bad));
  assert.ok(nameError('x'.repeat(121)));
  assert.equal(numberError('12.50', 'Rate'), null);
  for (const bad of ['1.234', '12e5', '-3', 'abc', '.', '1'.repeat(10)]) assert.ok(numberError(bad, 'Rate'), bad);
  assert.ok(numberError('0', 'Amount', { positive: true }));
  assert.equal(cleanInput('phone', '98a76-5 43210x'), '9876-5 43210');
  assert.equal(cleanInput('decimal', '1.2.3abc'), '1.23');
});

test('the offline engine refuses a bad phone or email on business and customer', () => {
  const mk = (over) => Books.create({ name: 'Shop', booksFrom: '2026-04-01', ...over }, { name: 'Owner' });
  assert.throws(() => mk({ phone: '123' }), /too short/);
  assert.throws(() => mk({ email: 'nope' }), /valid email/);
  const b = mk({ phone: '9876543210', email: 'Shop@Example.com' });
  assert.equal(b.org.email, 'shop@example.com');
  const group = b.listGroups().find((g) => g.code === 'sundry_debtors').id;
  assert.throws(() => b.createLedger({ name: 'Ravi', groupId: group, phone: '98765432101234567' }), /too long/);
  assert.throws(() => b.createLedger({ name: 'Ravi\nKumar', groupId: group }), /line breaks/);
  const l = b.createLedger({ name: 'Ravi', groupId: group, phone: '+91 98765 43210' });
  assert.throws(() => b.updateLedger(l.id, { phone: 'abc' }), /digits/);
  assert.throws(() => b.updateOrg({ phone: '1' }), /too short/);
});

test('the server schemas apply the same phone rule', () => {
  assert.equal(orgCreateSchema.safeParse({ name: 'Shop', phone: '9876543210' }).success, true);
  assert.equal(orgCreateSchema.safeParse({ name: 'Shop', phone: '12345678901234567890' }).success, false);
  const gid = '3f6c1a3e-8b7a-4f43-9c0f-1b2d3e4f5a6b';
  assert.equal(ledgerSchema.safeParse({ name: 'Ravi', groupId: gid, phone: 'call me' }).success, false);
  assert.equal(ledgerSchema.safeParse({ name: 'Ravi', groupId: gid, phone: '9876543210' }).success, true);
});
