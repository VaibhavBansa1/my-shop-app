// Flat "records" view of a business's state: one row per master/voucher, used for storage on the phone.
// Each row: { kind, id, data }. Changes are applied one row at a time, so saving one bill writes a few rows,
// not the whole business.
const LISTS = { group: 'groups', ledger: 'ledgers', unit: 'units', item: 'items', voucher: 'vouchers' };

export function recordsFromState(state) {
  const rows = [{ kind: 'org', id: state.org.id, data: state.org }];
  for (const [kind, key] of Object.entries(LISTS)) for (const d of state[key]) rows.push({ kind, id: d.id, data: d });
  rows.push({ kind: 'seq', id: 'seq', data: { id: 'seq', value: state.seq } });
  rows.push({ kind: 'idem', id: 'idem', data: { id: 'idem', value: state.idem } });
  return rows;
}

export function stateFromRecords(rows, user) {
  const state = { org: null, user, groups: [], ledgers: [], units: [], items: [], vouchers: [], seq: {}, idem: {} };
  for (const r of rows) {
    if (r.kind === 'org') state.org = r.data;
    else if (r.kind === 'seq') state.seq = r.data.value;
    else if (r.kind === 'idem') state.idem = r.data.value;
    else if (LISTS[r.kind]) state[LISTS[r.kind]].push(r.data);
  }
  if (!state.org) return null;
  state.vouchers.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  return state;
}
