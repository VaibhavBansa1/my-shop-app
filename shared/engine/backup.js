// Backup file for the offline app: the whole business as one JSON document, restorable on any phone.
// (Different from the website's "Download backup" export, which is a server-side report dump.)
export const BACKUP_FORMAT = 'myshop-offline-backup';
export const BACKUP_VERSION = 1;

export function makeBackup(state, now = new Date()) {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), business: state.org.name, state };
}

/** Returns the state inside a backup, or throws an Error with a plain-language reason. */
export function readBackup(text) {
  let doc;
  try { doc = JSON.parse(text); } catch { throw new Error('This file is not a My Shop backup (it is not readable).'); }
  if (doc?.format !== BACKUP_FORMAT) throw new Error('This file is not a My Shop backup.');
  if (doc.version > BACKUP_VERSION) throw new Error('This backup was made by a newer version of the app. Update the app first.');
  const s = doc.state;
  const need = ['org', 'groups', 'ledgers', 'units', 'items', 'vouchers', 'seq'];
  for (const k of need) if (!s || s[k] === undefined) throw new Error(`The backup is incomplete (missing ${k}).`);
  // Every voucher must still balance: refuse a damaged or edited file rather than load wrong books.
  for (const v of s.vouchers) {
    if (v.entries.reduce((a, e) => a + e.amount, 0) !== 0) throw new Error('The backup has a voucher that does not balance. It may be damaged.');
  }
  return { ...s, idem: s.idem ?? {} };
}
