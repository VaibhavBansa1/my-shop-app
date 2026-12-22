import { useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import { loadChoice, saveChoice } from '../lib/themeChoice.js';
import { DEFAULT_CHOICE } from './theme.js';
import { ThemeContext } from './ui.js';

// Makes the phone's own pieces (dialogs, keyboards) match the choice too.
const nativeScheme = (c) => (c === 'dark' ? 'dark' : c === 'light' || c === 'contrast' ? 'light' : null);

/** Applies the saved look straight away, remembers a new choice, and waits for the saved value so the app never flashes the wrong colours. */
export default function ThemeProvider({ children }) {
  const [choice, setChoiceState] = useState(DEFAULT_CHOICE);
  const [ready, setReady] = useState(false);
  useEffect(() => { loadChoice().then((c) => { setChoiceState(c); Appearance.setColorScheme(nativeScheme(c)); setReady(true); }); }, []);
  const setChoice = useCallback((c) => { setChoiceState(c); Appearance.setColorScheme(nativeScheme(c)); saveChoice(c).catch(() => {}); }, []);
  const value = useMemo(() => ({ choice, setChoice }), [choice, setChoice]);
  if (!ready) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
