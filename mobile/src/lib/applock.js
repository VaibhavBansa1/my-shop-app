// Optional app lock: a 4 to 8 digit PIN kept in SecureStore (Android Keystore). Wrong tries slow down.
import * as SecureStore from 'expo-secure-store';
import { nextLockout } from './lockPolicy.js';

const PIN = 'myshop.pin';
const TRIES = 'myshop.pinTries';
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const hasPin = async () => Boolean(await SecureStore.getItemAsync(PIN));
export async function setPin(pin) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('Use 4 to 8 digits.');
  await SecureStore.setItemAsync(PIN, pin, opts);
  await SecureStore.deleteItemAsync(TRIES);
}
export const removePin = async () => { await SecureStore.deleteItemAsync(PIN); await SecureStore.deleteItemAsync(TRIES); };

/** @returns {Promise<{ok:boolean, waitSeconds?:number}>} */
export async function checkPin(pin, now = Date.now()) {
  const t = JSON.parse((await SecureStore.getItemAsync(TRIES)) || '{"fails":0,"until":0}');
  if (t.until > now) return { ok: false, waitSeconds: Math.ceil((t.until - now) / 1000) };
  if (pin === (await SecureStore.getItemAsync(PIN))) { await SecureStore.deleteItemAsync(TRIES); return { ok: true }; }
  const next = nextLockout(t.fails, now);
  await SecureStore.setItemAsync(TRIES, JSON.stringify(next));
  return { ok: false, waitSeconds: Math.max(0, Math.ceil((next.until - now) / 1000)) };
}
