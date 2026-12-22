// Colours and sizes in one pure file (no React Native imports) so tests can check contrast.
// Text colours meet WCAG AA (4.5:1). `border` is for input and button outlines (3:1 or better);
// `line` is only a faint divider between list rows and carries no meaning.
export const light = {
  bg: '#f6f7f9', surface: '#ffffff', line: '#e3e6ea', border: '#858c97', ink: '#111827', text: '#1f2937', muted: '#4b5563',
  brand: '#0f766e', onBrand: '#ffffff', brandSoft: '#e6f4f2', danger: '#b91c1c', dangerSoft: '#fdecec', warn: '#92400e', warnSoft: '#fef3e2',
  disabledBg: '#e5e7eb', disabledText: '#4b5563',
};
export const dark = {
  bg: '#0d1117', surface: '#151b23', line: '#2a313c', border: '#6e7681', ink: '#f0f3f6', text: '#d5dce4', muted: '#a8b3bf',
  brand: '#2dd4bf', onBrand: '#04201d', brandSoft: '#10302d', danger: '#fca5a5', dangerSoft: '#3a1717', warn: '#fbbf24', warnSoft: '#3a2a10',
  disabledBg: '#2a313c', disabledText: '#a8b3bf',
};

// High contrast, for weak eyesight: black on white, black outlines, deep colours (text meets 7:1, WCAG AAA).
export const contrastTheme = {
  bg: '#ffffff', surface: '#ffffff', line: '#767676', border: '#000000', ink: '#000000', text: '#000000', muted: '#262626',
  brand: '#00433e', onBrand: '#ffffff', brandSoft: '#e8f3f1', danger: '#7a0000', dangerSoft: '#fff0f0', warn: '#6b3200', warnSoft: '#fff4e0',
  disabledBg: '#e0e0e0', disabledText: '#303030',
};

/** Themes the person can choose. To add one: add its colours here and its entry in CHOICES; every theme in THEMES is checked by test/a11y.test.mjs. */
export const THEMES = { light, dark, contrast: contrastTheme };
export const CHOICES = [
  { id: 'system', label: 'Same as phone', hint: 'Light or dark, following the phone\'s setting' },
  { id: 'light', label: 'Light', hint: 'White background' },
  { id: 'dark', label: 'Dark', hint: 'Dark background, easier in dim rooms' },
  { id: 'contrast', label: 'High contrast', hint: 'Black on white with strong outlines, easiest to read' },
];
export const DEFAULT_CHOICE = 'system';   // what the app always did, so nothing changes until the person picks
export const isChoice = (id) => CHOICES.some((c) => c.id === id);
/** The colours to use for a saved choice and the phone's own setting ('light' | 'dark' | null). */
export const resolveTheme = (choice, systemScheme) => (choice === 'system' || !isChoice(choice) ? (systemScheme === 'dark' ? dark : light) : THEMES[choice]);
/** What to tell the phone's own pieces (dialogs, keyboards). 'unspecified' = follow the phone; this React Native version crashes on null. */
export const nativeScheme = (choice) => (choice === 'dark' ? 'dark' : choice === 'light' || choice === 'contrast' ? 'light' : 'unspecified');
export const isDarkChoice = (choice, systemScheme) => (choice === 'dark' || ((choice === 'system' || !isChoice(choice)) && systemScheme === 'dark'));

// Text sizes (before the phone's font-size setting is applied). Nothing that matters is below 15.
export const SIZE = { body: 17, small: 15, label: 16, h2: 20, h1: 26, input: 18, tab: 13 };
export const MIN_TAP = 48;

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
