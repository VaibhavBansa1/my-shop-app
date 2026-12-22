import { useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import { loadChoice, saveChoice } from '../lib/themeChoice.js';
import { DEFAULT_CHOICE, nativeScheme } from './theme.js';

const FALLBACK_CHOICE = 'light';
import { ThemeContext } from './ui.js';


/** Applies the saved look straight away, remembers a new choice, and waits for the saved value so the app never flashes the wrong colours. */
export default function ThemeProvider({ children }) {
  const [choice, setChoiceState] = useState(DEFAULT_CHOICE);
  const [ready, setReady] = useState(false);
  // If the saved choice cannot be read or applied, the app opens in Light rather than staying blank.
  useEffect(() => {
    let alive = true;
    (async () => {
      let c = FALLBACK_CHOICE;
      try { c = await loadChoice(); Appearance.setColorScheme(nativeScheme(c)); } catch { c = FALLBACK_CHOICE; try { Appearance.setColorScheme('light'); } catch { /* the colours still come from our own theme */ } }
      if (alive) { setChoiceState(c); setReady(true); }
    })();
    return () => { alive = false; };
  }, []);
  const setChoice = useCallback((c) => {
    setChoiceState(c);
    try { Appearance.setColorScheme(nativeScheme(c)); } catch { /* our own colours are already applied */ }
    saveChoice(c).catch(() => {});
  }, []);
  const value = useMemo(() => ({ choice, setChoice }), [choice, setChoice]);
  if (!ready) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
