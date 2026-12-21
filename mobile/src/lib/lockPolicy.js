// Pure helper (no native imports) so it can be unit-tested in Node.
/** After each wrong PIN: first 4 tries free, then 30s, 1m, 2m, 4m ... up to 15 minutes. */
export function nextLockout(fails, now) {
  const f = fails + 1;
  const wait = f <= 4 ? 0 : Math.min(15 * 60, 30 * 2 ** (f - 5));
  return { fails: f, until: now + wait * 1000 };
}
