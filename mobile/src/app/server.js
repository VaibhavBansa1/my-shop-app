import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { getMode, setMode } from '../lib/mode.js';
import { useSession } from '../lib/session.js';
import { getServerUrl, setServerUrl, validateServerUrl, DEFAULT_URL } from '../lib/config.js';
import { Button, Card, ErrorNote, Field, Note, Screen, T } from '../components/ui.js';

export default function Server() {
  const session = useSession();
  const [mode, setM] = useState('local');
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);
  const [ok, setOk] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getServerUrl().then((u) => setUrl(/your-domain/i.test(u) ? '' : u)); getMode().then(setM); }, []);   // the built-in placeholder is not a real address
  async function choose(m) { await setMode(m); setM(m); await session.refresh(); router.replace('/'); }

  // Checks the address and that a My Shop server really answers there. Nothing is saved or switched unless it does.
  async function test() {
    const v = validateServerUrl(url);
    if (!v.ok) throw new Error(v.error);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    let res = null;
    try { res = await fetch(`${v.url}/api/health`, { signal: ctl.signal }); } catch { res = null; } finally { clearTimeout(timer); }
    if (!res?.ok) throw new Error('The server did not answer at this address. Check the address and your internet. Nothing was changed.');
    return v.url;
  }
  async function save() {
    setBusy(true); setError(null); setOk(null);
    try { const u = await test(); await setServerUrl(u); setUrl(u); setOk('Saved. The server answered.'); } catch (e) { setError(e); }
    setBusy(false);
  }
  async function useServer() {
    setBusy(true); setError(null); setOk(null);
    try { const u = await test(); await setServerUrl(u); await choose('server'); } catch (e) { setError(e); }
    setBusy(false);
  }
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Card>
          <T bold>{mode === 'local' ? 'Working on this phone (no server).' : 'Using a My Shop server.'}</T>
          <T muted small style={{ marginVertical: 6 }}>{mode === 'local'
            ? 'Your books are stored on this phone and work without internet. A server is only needed if you want to share data across devices; it is not set up yet in this version.'
            : 'Books on the server are separate from the books on this phone. Your books on this phone are safe and come back when you switch.'}</T>
          {mode === 'server' && <Button title="Work on this phone instead" onPress={() => choose('local')} style={{ marginBottom: 4 }} />}
        </Card>
        <Card>
          <T style={{ marginBottom: 10 }}>The address of your My Shop server. Use https. For testing with a computer on your own Wi-Fi, http://192.168.x.x:3000 also works.</T>
          <ErrorNote error={error} />
          {ok ? <Note kind="ok">{ok}</Note> : null}
          <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={DEFAULT_URL} />
          <Button title="Save and test" onPress={save} busy={busy} disabled={!url.trim()} />
          {mode === 'local' && <Button kind="secondary" title="Use this server instead of the phone" onPress={useServer} busy={busy} disabled={!url.trim()} style={{ marginTop: 8 }} />}
        </Card>
      </ScrollView>
    </Screen>
  );
}
