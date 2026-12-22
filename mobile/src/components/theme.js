// Colours and sizes in one pure file (no React Native imports) so tests can check contrast.
// The colours themselves live in shared/theme.js so the website uses exactly the same ones.
import { light, dark, contrast as contrastTheme, THEMES, CHOICES, DEFAULT_CHOICE, isChoice } from '../../../shared/theme.js';
export { light, dark, contrastTheme, THEMES, CHOICES, DEFAULT_CHOICE, isChoice };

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
