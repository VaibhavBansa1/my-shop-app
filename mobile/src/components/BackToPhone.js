import { router } from 'expo-router';
import { setMode } from '../lib/mode.js';
import { useSession } from '../lib/session.js';
import { Button } from './ui.js';

/** Always-available way out of server mode: the books on this phone are untouched and need no sign-in. */
export default function BackToPhone() {
  const session = useSession();
  async function go() { await setMode('local'); await session.refresh(); router.replace('/'); }
  return <Button kind="secondary" title="Work on this phone instead (no server)" onPress={go} style={{ marginTop: 12 }} />;
}
