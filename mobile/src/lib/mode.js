// Where the app keeps its books. "local" (default): on this phone, no server needed.
// "server": the original behaviour, talking to a My Shop server. Chosen in More → Server (optional).
import * as SecureStore from 'expo-secure-store';

const KEY = 'myshop.mode';
let cached = null;

export async function getMode() {
  if (cached) return cached;
  cached = (await SecureStore.getItemAsync(KEY)) === 'server' ? 'server' : 'local';
  return cached;
}
export async function setMode(mode) {
  cached = mode === 'server' ? 'server' : 'local';
  await SecureStore.setItemAsync(KEY, cached);
  return cached;
}
