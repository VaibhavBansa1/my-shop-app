// Phone storage: SQLite file inside the app's private folder (not backed up to cloud: allowBackup is false).
// One table of records; every bill saves a handful of rows inside one transaction, so a crash or a flat
// battery never leaves half a bill behind.
import * as SQLite from 'expo-sqlite';
import { recordsFromState, stateFromRecords } from '../../../shared/engine/records.js';

export function createSqliteStore(name = 'myshop.db') {
  let dbp = null;
  let pending = [];
  const db = () => {
    dbp ??= (async () => {
      const d = await SQLite.openDatabaseAsync(name);
      await d.execAsync(`PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS records (org_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
          PRIMARY KEY (org_id, kind, id));
        CREATE INDEX IF NOT EXISTS records_kind ON records (org_id, kind);`);
      return d;
    })();
    return dbp;
  };
  const put = (d, orgId, r) => d.runAsync('INSERT OR REPLACE INTO records (org_id, kind, id, data) VALUES (?, ?, ?, ?)', orgId, r.kind, String(r.id), JSON.stringify(r.data));
  return {
    async getUser() { const r = await (await db()).getFirstAsync('SELECT value FROM kv WHERE key = ?', 'user'); return r ? JSON.parse(r.value) : null; },
    async setUser(u) { await (await db()).runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', 'user', JSON.stringify(u)); },
    async listOrgIds() { return (await (await db()).getAllAsync("SELECT DISTINCT org_id FROM records WHERE kind = 'org'")).map((r) => r.org_id); },
    async loadState(orgId, user) {
      const rows = await (await db()).getAllAsync('SELECT kind, id, data FROM records WHERE org_id = ?', orgId);
      return stateFromRecords(rows.map((r) => ({ kind: r.kind, id: r.id, data: JSON.parse(r.data) })), user);
    },
    async createOrg(state) {
      const d = await db();
      await d.withTransactionAsync(async () => { for (const r of recordsFromState(state)) await put(d, state.org.id, r); });
    },
    queue(orgId, ops) { pending.push(...ops.map((o) => ({ orgId, ...o }))); },
    async flush() {
      const ops = pending; pending = [];
      if (!ops.length) return;
      const d = await db();
      await d.withTransactionAsync(async () => {
        for (const o of ops) {
          if (o.data == null) await d.runAsync('DELETE FROM records WHERE org_id = ? AND kind = ? AND id = ?', o.orgId, o.kind, String(o.id));
          else await put(d, o.orgId, o);
        }
      });
    },
    async discard() { pending = []; },
    async removeOrg(orgId) { await (await db()).runAsync('DELETE FROM records WHERE org_id = ?', orgId); },
  };
}
