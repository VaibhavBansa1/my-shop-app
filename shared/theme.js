// The colours of the website and the phone app, in one place so the two always match.
// Pure data (no React, no DOM). The phone imports it through mobile/src/components/theme.js;
// the website's app/theme.css is generated from it by `node scripts/gen-theme-css.mjs` (a test fails if they differ).
//
// Text colours meet WCAG AA (4.5:1) on the backgrounds they sit on.
// `border` is the outline of a text box (3:1, WCAG 1.4.11: a box you type in must be visible).
// `outline` is the soft line round cards, chips and secondary buttons: those are recognised by their words and
// a tinted `fill`, so WCAG 1.4.11 does not ask their edge to reach 3:1. `line` is a faint divider and carries no meaning.
export const light = {
  bg: '#f6f7f9', surface: '#ffffff', line: '#e3e6ea', outline: '#d3d8df', fill: '#eef1f4', border: '#858c97',
  ink: '#111827', text: '#1f2937', muted: '#4b5563',
  brand: '#0f766e', brandStrong: '#115e59', onBrand: '#ffffff', brandSoft: '#e6f4f2',
  danger: '#b91c1c', dangerSoft: '#fdecec', ok: '#15803d', warn: '#92400e', warnSoft: '#fef3e2',
  disabledBg: '#e5e7eb', disabledText: '#4b5563',
};
export const dark = {
  bg: '#0d1117', surface: '#151b23', line: '#2a313c', outline: '#37404c', fill: '#1f2833', border: '#6e7681',
  ink: '#f0f3f6', text: '#d5dce4', muted: '#a8b3bf',
  brand: '#2dd4bf', brandStrong: '#5eead4', onBrand: '#04201d', brandSoft: '#10302d',
  danger: '#fca5a5', dangerSoft: '#3a1717', ok: '#4ade80', warn: '#fbbf24', warnSoft: '#3a2a10',
  disabledBg: '#2a313c', disabledText: '#a8b3bf',
};
// High contrast, for weak eyesight: black on white, black outlines everywhere, deep colours (text meets 7:1, WCAG AAA).
export const contrast = {
  bg: '#ffffff', surface: '#ffffff', line: '#767676', outline: '#000000', fill: '#ffffff', border: '#000000',
  ink: '#000000', text: '#000000', muted: '#262626',
  brand: '#00433e', brandStrong: '#00433e', onBrand: '#ffffff', brandSoft: '#e8f3f1',
  danger: '#7a0000', dangerSoft: '#fff0f0', ok: '#0b4f1f', warn: '#6b3200', warnSoft: '#fff4e0',
  disabledBg: '#e0e0e0', disabledText: '#303030',
};
export const THEMES = { light, dark, contrast };

/** The choices a person can make, the same words on the website and the phone. */
export const CHOICES = [
  { id: 'system', label: 'Same as phone', hint: 'Light or dark, following the phone\'s setting' },
  { id: 'light', label: 'Light', hint: 'White background' },
  { id: 'dark', label: 'Dark', hint: 'Dark background, easier in dim rooms' },
  { id: 'contrast', label: 'High contrast', hint: 'Black on white with strong outlines, easiest to read' },
];
export const DEFAULT_CHOICE = 'system';
export const isChoice = (id) => CHOICES.some((c) => c.id === id);

const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const vars = (t) => Object.entries(t).map(([k, v]) => `--${kebab(k)}: ${v};`).join(' ');

/** The text of app/theme.css: colour variables for every theme. Light is the base, "Same as phone" follows prefers-color-scheme. */
export function themeCss() {
  return `/* GENERATED from shared/theme.js by scripts/gen-theme-css.mjs. Do not edit by hand. */
:root { ${vars(light)} color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme]), :root[data-theme="system"] { ${vars(dark)} color-scheme: dark; } }
:root[data-theme="light"] { ${vars(light)} color-scheme: light; }
:root[data-theme="dark"] { ${vars(dark)} color-scheme: dark; }
:root[data-theme="contrast"] { ${vars(contrast)} color-scheme: light; }
`;
}
