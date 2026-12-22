// The phone's own "server": answers the same requests as /api/v1 from the books stored on the phone.
// Screens call api.get/post exactly as before; in offline mode those calls land here. No network involved.
import { Books } from '../../../shared/engine/books.js';
import { runReport } from '../../../shared/engine/reports.js';
import { draftFromText } from '../../../shared/engine/ocrDraft.js';
import { makeBackup, readBackup } from '../../../shared/engine/backup.js';
import { allowedActions } from '../../../shared/permissions.js';
import { EngineError, notFound, badRequest } from '../../../shared/engine/errors.js';

const NEEDS_SERVER = 'This needs a server, and the app is working offline. It will be available when a server is connected.';

/**
 * @param {object} store  persistence: see sqliteStore.js / memoryStore.js
 * @param {{newId?:()=>string, now?:()=>Date}} opts
 */
export function createLocalBackend(store, opts = {}) {
  const cache = new Map();   // orgId -> Books

  async function books(orgId) {
    if (cache.has(orgId)) return cache.get(orgId);
    const user = await store.getUser();
    const state = await store.loadState(orgId, user);
    if (!state) throw notFound('Business not found on this phone.');
    const b = new Books(state, { ...opts, onChange: (ops) => store.queue(orgId, ops) });
    cache.set(orgId, b);
    return b;
  }

  async function mutate(orgId, fn) {
    const b = await books(orgId);
    try {
      const r = fn(b);
      await store.flush();
      return r;
    } catch (e) { await store.discard(); throw e; }
  }

  async function me() {
    const user = await store.getUser();
    if (!user) throw new EngineError(401, 'unauthorized', 'Set up the app first.');
    const orgs = [];
    for (const id of await store.listOrgIds()) orgs.push((await books(id)).mapOrg());
    orgs.sort((a, b) => a.name.localeCompare(b.name));
    return { user: { ...user, emailVerified: true }, verification: 'off', ai: { enabled: false }, orgs, blocksDeletion: [] };
  }

  /** Handle one request. Returns the JSON body, or throws EngineError (status, code, message). */
  async function handle(method, path, { query = {}, body, headers = {} } = {}) {
    const key = headers['idempotency-key'];
    let m;
    if (method === 'GET' && path === '/me') return me();
    if (method === 'GET' && path === '/ai/status') return { enabled: false };
    if (path === '/orgs' && method === 'GET') return { orgs: (await me()).orgs };
    if (path === '/orgs' && method === 'POST') {
      const user = await store.getUser();
      const b = Books.create(body ?? {}, user, opts);
      b.onChange = (ops) => store.queue(b.org.id, ops);
      await store.createOrg(b.state);
      cache.set(b.org.id, b);
      return b.mapOrg();
    }
    if (!(m = path.match(/^\/orgs\/([^/]+)(\/.*)?$/))) throw notFound('Unknown address.');
    const orgId = m[1]; const rest = m[2] ?? '';
    const b = await books(orgId);
    const id = (re) => rest.match(re)?.[1];

    if (rest === '') {
      if (method === 'GET') return { ...b.mapOrg(), permissions: allowedActions('owner') };
      if (method === 'PATCH') return mutate(orgId, (x) => x.updateOrg(body ?? {}));
      if (method === 'DELETE') {
        if ((body?.confirmName ?? '') !== b.org.name) throw badRequest('Type the business name exactly to confirm.');
        await store.removeOrg(orgId); cache.delete(orgId); return { ok: true };
      }
    }
    if (rest === '/flags' && method === 'GET') return { ai: false };
    if (rest === '/groups') return method === 'GET' ? { groups: b.listGroups() } : mutate(orgId, (x) => x.createGroup(body ?? {}));
    if (rest === '/units') return method === 'GET' ? { units: b.listUnits() } : mutate(orgId, (x) => x.createUnit(body ?? {}));
    if (rest === '/ledgers') return method === 'GET' ? { ledgers: b.listLedgers(query) } : mutate(orgId, (x) => x.createLedger(body ?? {}));
    if ((m = rest.match(/^\/ledgers\/([^/]+)$/))) return method === 'GET' ? b.getLedger(m[1]) : mutate(orgId, (x) => x.updateLedger(m[1], body ?? {}));
    if (rest === '/items') return method === 'GET' ? { items: b.listItems(query) } : mutate(orgId, (x) => x.createItem(body ?? {}));
    if ((m = rest.match(/^\/items\/([^/]+)$/)) && method === 'PATCH') return mutate(orgId, (x) => x.updateItem(m[1], body ?? {}));
    if (rest === '/vouchers') {
      if (method === 'GET') return { vouchers: b.listVouchers({ ...query, party: query.party }) };
      return mutate(orgId, (x) => x.createVoucher(body ?? {}, { idempotencyKey: key }));
    }
    if ((m = rest.match(/^\/vouchers\/([^/]+)\/cancel$/)) && method === 'POST') return mutate(orgId, (x) => x.cancelVoucher(m[1], body?.reason));
    if ((m = rest.match(/^\/vouchers\/([^/]+)$/)) && method === 'GET') return b.getVoucher(m[1]);
    if ((m = rest.match(/^\/reports\/([^/]+)$/)) && method === 'GET') return runReport(b, m[1], query);
    if (rest === '/notifications') return { notifications: [], unread: 0 };
    if (rest === '/notifications/read') return { ok: true };
    if (rest === '/ocr/parse' && method === 'POST') return draftFromText(b, String(body?.text ?? ''), { engine: 'device' });
    if (rest === '/export/backup' && method === 'GET') return makeBackup(b.state, opts.now?.() ?? new Date());
    if (id(/^\/(ocr|reminders|ai|images)/)) throw new EngineError(501, 'needs_server', NEEDS_SERVER);
    throw notFound('Unknown address.');
  }

  /** Restore a business from backup text. Always makes a NEW business (never overwrites). */
  async function restore(text) {
    const state = readBackup(text);
    const user = await store.getUser();
    const old = state.org.id;
    const taken = (await store.listOrgIds()).includes(old);
    if (taken) {
      // Same business already on this phone: keep both, so nothing is lost. Give the copy a new id and name.
      state.org = { ...state.org, id: (opts.newId ?? (() => `${old}-copy-${Date.now()}`))(), name: `${state.org.name} (restored)` };
    }
    state.user = user;
    await store.createOrg(state);
    cache.delete(state.org.id);
    return (await books(state.org.id)).mapOrg();
  }

  return { handle, restore, me, books, cache };
}
