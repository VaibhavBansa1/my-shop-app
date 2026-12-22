// The chosen look (system / light / dark / contrast), kept on the phone. Not sensitive, so a plain value in SecureStore like the other small settings.
import * as SecureStore from 'expo-secure-store';
import { DEFAULT_CHOICE, isChoice } from '../components/theme.js';

const KEY = 'myshop.theme';

export async function loadChoice() {
  try { const v = await SecureStore.getItemAsync(KEY); return isChoice(v) ? v : DEFAULT_CHOICE; } catch { return DEFAULT_CHOICE; }
}
export async function saveChoice(id) {
  if (!isChoice(id)) return;
  await SecureStore.setItemAsync(KEY, id);
}
