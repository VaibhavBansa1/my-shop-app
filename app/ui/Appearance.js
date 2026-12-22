'use client';
import { useEffect, useState } from 'react';
import { CHOICES, DEFAULT_CHOICE, isChoice } from '../../shared/theme.js';

const KEY = 'myshop.theme';   // not secret: only the look is stored, in this browser
const read = () => { try { const v = localStorage.getItem(KEY); return isChoice(v) ? v : DEFAULT_CHOICE; } catch { return DEFAULT_CHOICE; } };
const apply = (c) => { if (c === DEFAULT_CHOICE) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', c); };

/** Put the saved look on the page as soon as it loads. If anything fails the page keeps the default look (follows the device). */
export function ThemeApply() {
  useEffect(() => { try { apply(read()); } catch { /* keep the default look */ } }, []);
  return null;
}

/** The same four choices, with the same words, as the phone app's Appearance screen. */
export function AppearanceCard() {
  const [choice, setChoice] = useState(DEFAULT_CHOICE);
  useEffect(() => { setChoice(read()); }, []);
  const pick = (c) => { setChoice(c); try { localStorage.setItem(KEY, c); apply(c); } catch { /* cannot save here; the choice still applies until the page closes */ apply(c); } };
  return (
    <section className="card" aria-labelledby="appearance-h">
      <h2 id="appearance-h">Appearance</h2>
      <p className="muted" style={{ marginBottom: 10 }}>Chosen on this browser only.</p>
      <div className="grid grid-2" role="radiogroup" aria-labelledby="appearance-h">
        {CHOICES.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={choice === c.id} className={`choice ${choice === c.id ? 'on' : ''}`} onClick={() => pick(c.id)}>
            <b>{choice === c.id ? '✓ ' : ''}{c.label}</b><span className="muted">{c.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
