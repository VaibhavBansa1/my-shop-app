// Writes app/theme.css from shared/theme.js. Run after changing a colour: `node scripts/gen-theme-css.mjs`.
import { writeFileSync } from 'node:fs';
import { themeCss } from '../shared/theme.js';
writeFileSync(new URL('../app/theme.css', import.meta.url), themeCss());
console.log('app/theme.css written');
