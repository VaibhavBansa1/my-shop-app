// Optional app lock. Two ways, both kept off the server:
//  - 'device' (recommended): Android's own prompt, fingerprint or the phone's screen lock. No extra PIN to remember.
//  - 'pin': the app's own 4 to 8 digit PIN in SecureStore (Android Keystore). Wrong tries slow down.
//    If the phone has a fingerprint set up, the PIN lock also offers it as a quicker way in (the PIN always works too).
import * as SecureStore from 'expo-secure-store';
import * as LocalAuth from 'expo-local-authentication';
import { nextLockout } from './lockPolicy.js';

const PIN = 'myshop.pin';
const TRIES = 'myshop.pinTries';
const MODE = 'myshop.lockMode';
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const hasPin = async () => Boolean(await SecureStore.getItemAsync(PIN));

const { SecurityLevel } = LocalAuth;
/** Does this phone have a fingerprint (or face) set up? */
export const fingerprintReady = async () => (await LocalAuth.getEnrolledLevelAsync()) >= SecurityLevel.BIOMETRIC_WEAK;
/** Does this phone have any screen lock at all (fingerprint, PIN, pattern or password)? */
export const phoneLockReady = async () => (await LocalAuth.getEnrolledLevelAsync()) > SecurityLevel.NONE;

/** @returns {Promise<'device'|'pin'|null>} which lock is on; an old app PIN keeps working as before */
export async function lockKind() {
  if (await hasPin()) return 'pin';
  return (await SecureStore.getItemAsync(MODE)) === 'device' ? 'device' : null;
}
/** Ask Android to check the person. `fingerOnly` skips the phone's PIN/pattern (used where the app's own PIN is the fallback). */
export async function askPhone({ fingerOnly = false } = {}) {
  const r = await LocalAuth.authenticateAsync({ promptMessage: 'Open My Shop', cancelLabel: 'Cancel', disableDeviceFallback: fingerOnly });
  return r.success;
}
/** Turn on the phone-based lock, after proving it works right now. Replaces an app PIN. */
export async function enableDeviceLock() {
  if (!(await phoneLockReady())) throw new Error('This phone has no screen lock yet. Set a fingerprint, PIN or pattern in the phone\'s Settings first.');
  if (!(await askPhone())) throw new Error('Not confirmed. The app lock was not turned on.');
  await SecureStore.setItemAsync(MODE, 'device', opts);
  await removePin();
}
export const disableDeviceLock = () => SecureStore.deleteItemAsync(MODE);
export async function setPin(pin) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('Use 4 to 8 digits.');
  await SecureStore.setItemAsync(PIN, pin, opts);
  await SecureStore.deleteItemAsync(MODE);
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
