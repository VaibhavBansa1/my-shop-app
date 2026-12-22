import test from 'node:test';
import assert from 'node:assert/strict';
import { light, dark, contrast, SIZE, MIN_TAP } from '../src/components/theme.js';

for (const [name, t] of [['light', light], ['dark', dark]]) {
  test(`${name} theme: text colours reach WCAG AA (4.5:1) on every background they sit on`, () => {
    const pairs = [
      ['ink', 'bg'], ['ink', 'surface'], ['text', 'bg'], ['text', 'surface'], ['muted', 'bg'], ['muted', 'surface'],
      ['brand', 'bg'], ['brand', 'surface'], ['onBrand', 'brand'], ['danger', 'surface'], ['danger', 'bg'], ['danger', 'dangerSoft'],
      ['warn', 'warnSoft'], ['brand', 'brandSoft'], ['disabledText', 'disabledBg'], ['muted', 'brandSoft'],
    ];
    for (const [fg, bg] of pairs) assert.ok(contrast(t[fg], t[bg]) >= 4.5, `${name}: ${fg} on ${bg} is ${contrast(t[fg], t[bg]).toFixed(2)}`);
  });
  test(`${name} theme: outlines of inputs and buttons reach 3:1`, () => {
    for (const bg of ['bg', 'surface']) assert.ok(contrast(t.border, t[bg]) >= 3, `${name}: border on ${bg}`);
  });
}
test('sizes: nothing below 15, taps at least 48', () => {
  for (const [k, v] of Object.entries(SIZE)) if (k !== 'tab') assert.ok(v >= 15, k);
  assert.ok(SIZE.tab >= 13);
  assert.equal(MIN_TAP, 48);
});
