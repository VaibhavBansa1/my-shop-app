// The phone's local backend: same requests as the server API, answered from stored books (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalBackend } from '../src/data/localBackend.js';
import { createMemoryStore } from '../src/data/memoryStore.js';

let n = 0;
const opts = { newId: () => `id-${++n}`, now: () => new Date('2026-08-15T10:00:00') };

async function setup() {
  const store = createMemoryStore();
  await store.setUser({ id: 'u1', name: 'Asha', email: '' });
  const be = createLocalBackend(store, opts);
  const org = await be.handle('POST', '/orgs', { body: { name: 'Asha Stores', gstin: '23ABCDE1234F1Z8', fyStartMonth: 4, booksFrom: '2026-04-01' } });
  return { store, be, org, p: (x) => `/orgs/${org.id}${x}` };
}

test('sign-in state, orgs list and permissions work with no server', async () => {
  const { be, org, p } = await setup();
  const me = await be.handle('GET', '/me');
  assert.equal(me.user.name, 'Asha');
  assert.equal(me.orgs.length, 1);
  const o = await be.handle('GET', p(''));
  assert.ok(o.permissions.includes('voucher.create.sales'));
  assert.equal(org.role, 'owner');
});

test('add stock, sell it, and reports reflect it; data survives a restart', async () => {
  const { store, be, p } = await setup();
  const units = (await be.handle('GET', p('/units'))).units;
  const item = await be.handle('POST', p('/items'), { body: { name: 'Pen', unitId: units.find((u) => u.symbol === 'pcs').id, gstRate: '12', salePrice: '10', openingQty: '50', openingRate: '6' } });
  const sale = await be.handle('POST', p('/vouchers'), { body: { type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '10', rate: '10' }] }, headers: { 'idempotency-key': 'k' } });
  assert.equal(sale.label, 'INV/26-27/1');
  const dup = await be.handle('POST', p('/vouchers'), { body: { type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '10', rate: '10' }] }, headers: { 'idempotency-key': 'k' } });
  assert.equal(dup.id, sale.id);
  // "restart": a fresh backend over the same stored data
  const be2 = createLocalBackend(store, opts);
  const orgId = (await be2.handle('GET', '/me')).orgs[0].id;
  const items = (await be2.handle('GET', `/orgs/${orgId}/items`)).items;
  assert.equal(items[0].stockQty, 40);
  const dash = await be2.handle('GET', `/orgs/${orgId}/reports/dashboard`);
  assert.equal(dash.today.sales, 112);
  const list = await be2.handle('GET', `/orgs/${orgId}/vouchers`, { query: { limit: 50 } });
  assert.equal(list.vouchers.length, 1);
});

test('a failed save stores nothing; server-only features say so plainly', async () => {
  const { store, be, p } = await setup();
  await assert.rejects(be.handle('POST', p('/vouchers'), { body: { type: 'sales', date: '2026-08-15', items: [] } }), (e) => e.status === 422);
  assert.equal((await be.handle('GET', p('/vouchers'))).vouchers.length, 0);
  await assert.rejects(be.handle('POST', p('/reminders/x'), { body: {} }), (e) => e.status === 501 && /server/.test(e.message));
  assert.equal((await be.handle('GET', p('/notifications'))).unread, 0);
  assert.ok(store);
});

test('backup then restore on a "new phone" gives the same books', async () => {
  const { be, p } = await setup();
  const units = (await be.handle('GET', p('/units'))).units;
  const item = await be.handle('POST', p('/items'), { body: { name: 'Pen', unitId: units[0].id, salePrice: '10', openingQty: '5', openingRate: '2' } });
  await be.handle('POST', p('/vouchers'), { body: { type: 'sales', date: '2026-08-15', items: [{ stockItemId: item.id, qty: '1', rate: '10' }] } });
  const backup = await be.handle('GET', p('/export/backup'));
  const store2 = createMemoryStore(); await store2.setUser({ id: 'u2', name: 'Asha' });
  const be2 = createLocalBackend(store2, opts);
  const restored = await be2.restore(JSON.stringify(backup));
  const tb = await be2.handle('GET', `/orgs/${restored.id}/reports/trial-balance`);
  const tb1 = await be.handle('GET', p('/reports/trial-balance'));
  assert.deepEqual(tb, tb1);
  // restoring the same file again onto the same phone keeps both, never overwrites
  const again = await be2.restore(JSON.stringify(backup));
  assert.match(again.name, /restored/);
});

test('app lock: first 4 wrong PINs are free, then waits grow to a 15 minute cap', async () => {
  const { nextLockout } = await import('../src/lib/lockPolicy.js');
  assert.equal(nextLockout(0, 1000).until, 1000);
  assert.equal(nextLockout(3, 1000).until, 1000);
  assert.equal(nextLockout(4, 0).until, 30_000);
  assert.equal(nextLockout(5, 0).until, 60_000);
  assert.equal(nextLockout(30, 0).until, 15 * 60 * 1000);
});

test('deleting a business needs its exact name, removes only that business, and stays removed after a restart', async () => {
  const { store, be, org } = await setup();
  const other = await be.handle('POST', '/orgs', { body: { name: 'Second Shop', fyStartMonth: 4, booksFrom: '2026-04-01' } });
  await assert.rejects(() => be.handle('DELETE', `/orgs/${org.id}`, { body: { confirmName: 'asha stores' } }), /exactly/);
  await assert.rejects(() => be.handle('DELETE', `/orgs/${org.id}`, { body: {} }), /exactly/);
  assert.equal((await be.handle('GET', '/me')).orgs.length, 2, 'a wrong name deletes nothing');
  assert.deepEqual(await be.handle('DELETE', `/orgs/${org.id}`, { body: { confirmName: 'Asha Stores' } }), { ok: true });
  const after = (await be.handle('GET', '/me')).orgs;
  assert.deepEqual(after.map((o) => o.id), [other.id]);
  const be2 = createLocalBackend(store, opts);   // restart
  assert.deepEqual((await be2.handle('GET', '/me')).orgs.map((o) => o.id), [other.id]);
  await assert.rejects(() => be2.handle('GET', `/orgs/${org.id}`), /./);
  // deleting the last one leaves an empty list (the app then shows the first-start screen)
  await be2.handle('DELETE', `/orgs/${other.id}`, { body: { confirmName: 'Second Shop' } });
  assert.equal((await be2.handle('GET', '/me')).orgs.length, 0);
});

test('the delete-business screen asks for the name, offers a backup, and is reachable from More', async () => {
  const { readFileSync } = await import('node:fs');
  const scr = readFileSync(new URL('../src/app/delete-business.js', import.meta.url), 'utf8');
  assert.match(scr, /disabled=\{!matches\}/);
  assert.match(scr, /Save a backup file/);
  assert.match(scr, /for good/);
  assert.match(readFileSync(new URL('../src/app/(tabs)/more.js', import.meta.url), 'utf8'), /Delete this business/);
  assert.match(readFileSync(new URL('../src/app/_layout.js', import.meta.url), 'utf8'), /name="delete-business"/);
});