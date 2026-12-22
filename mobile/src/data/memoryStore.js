// In-memory store with the same interface as sqliteStore.js. Used by tests.
import { recordsFromState, stateFromRecords } from '../../../shared/engine/records.js';

export function createMemoryStore() {
  const orgs = new Map();      // orgId -> Map("kind:id" -> row)
  let user = null;
  let pending = [];
  return {
    async getUser() { return user; },
    async setUser(u) { user = u; },
    async listOrgIds() { return [...orgs.keys()]; },
    async loadState(orgId, u) { const o = orgs.get(orgId); return o ? stateFromRecords([...o.values()].map((r) => JSON.parse(JSON.stringify(r))), u) : null; },
    async createOrg(state) { orgs.set(state.org.id, new Map(recordsFromState(state).map((r) => [`${r.kind}:${r.id}`, JSON.parse(JSON.stringify(r))]))); },
    queue(orgId, ops) { pending.push(...ops.map((o) => ({ orgId, ...o }))); },
    async flush() {
      for (const o of pending) {
        const m = orgs.get(o.orgId);
        if (o.data == null) m.delete(`${o.kind}:${o.id}`); else m.set(`${o.kind}:${o.id}`, JSON.parse(JSON.stringify({ kind: o.kind, id: o.id, data: o.data })));
      }
      pending = [];
    },
    async discard() { pending = []; },
    async removeOrg(orgId) { orgs.delete(orgId); },
  };
}
