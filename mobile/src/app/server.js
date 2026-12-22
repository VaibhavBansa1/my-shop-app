import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { getMode, setMode } from '../lib/mode.js';
import { useSession } from '../lib/session.js';
import { getServerUrl, setServerUrl, validateServerUrl } from '../lib/config.js';
import { Button, Card, ErrorNote, Field, Note, Screen, T } from '../components/ui.js';

export default function Server() {
  const session = useSession();
  const [mode, setM] = useState('local');
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);
  const [ok, setOk] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getServerUrl().then(setUrl); getMode().then(setM); }, []);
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
    if (res.url && new URL(res.url).origin !== new URL(v.url).origin) throw new Error('The server sent the app to a different address, so it was not used. Nothing was changed.');
    return v.url;
  }
  const plain = url.trim().toLowerCase().startsWith('http://');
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
            ? 'Your books are kept on this phone and work with no internet. A server is optional, for people who run their own My Shop server. It is not needed, and syncing with a server is not built yet.'
            : 'While you use a server, this app needs that server to be running. If it is down or you have no internet, tap "Work on this phone instead". The books on this phone are safe and come back at once.'}</T>
          {mode === 'server' && <Button title="Work on this phone instead" onPress={() => choose('local')} style={{ marginBottom: 4 }} />}
        </Card>
        <Card>
          <T style={{ marginBottom: 10 }}>Only if you run your own My Shop server: enter its address here. Use an https address. Plain http is accepted only for a server on your own private network.</T>
          <ErrorNote error={error} />
          {ok ? <Note kind="ok">{ok}</Note> : null}
          {plain ? <Note kind="warn">This address is not encrypted (http). Anything you send could be read by others on the same network. Use it only on a private Wi-Fi you trust.</Note> : null}
          <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://your-server.example" />
          <Button title="Save and test" onPress={save} busy={busy} disabled={!url.trim()} />
          {mode === 'local' && <Button kind="secondary" title="Use this server instead of the phone" onPress={useServer} busy={busy} disabled={!url.trim()} style={{ marginTop: 8 }} />}
        </Card>
      </ScrollView>
    </Screen>
  );
}