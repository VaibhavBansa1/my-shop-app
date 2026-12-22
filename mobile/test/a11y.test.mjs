import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeScheme, THEMES, CHOICES, DEFAULT_CHOICE, resolveTheme, isDarkChoice, light, dark, contrast, SIZE, MIN_TAP } from '../src/components/theme.js';

// Every theme in THEMES (light, dark, high contrast, and any added later) must pass.
for (const [name, t] of Object.entries(THEMES)) {
  test(`${name} theme: text colours reach WCAG AA (4.5:1) on every background they sit on`, () => {
    const pairs = [
      ['ink', 'bg'], ['ink', 'surface'], ['text', 'bg'], ['text', 'surface'], ['muted', 'bg'], ['muted', 'surface'],
      ['brand', 'bg'], ['brand', 'surface'], ['onBrand', 'brand'], ['danger', 'surface'], ['danger', 'bg'], ['danger', 'dangerSoft'],
      ['ink', 'fill'], ['text', 'fill'], ['muted', 'fill'], ['danger', 'dangerSoft'], ['warn', 'warnSoft'], ['brand', 'brandSoft'], ['disabledText', 'disabledBg'], ['muted', 'brandSoft'],
    ];
    for (const [fg, bg] of pairs) assert.ok(contrast(t[fg], t[bg]) >= 4.5, `${name}: ${fg} on ${bg} is ${contrast(t[fg], t[bg]).toFixed(2)}`);
  });
  test(`${name} theme: outlines of inputs and buttons reach 3:1`, () => {
    for (const bg of ['bg', 'surface']) assert.ok(contrast(t.border, t[bg]) >= 3, `${name}: border on ${bg}`);
  });
  // WCAG 1.4.11 asks 3:1 for what is needed to find a control. A button or chip is found by its words (4.5:1 above) and its tinted fill, so its edge
  // may be soft; a box you type in has no words of its own, so its `border` must reach 3:1 (tested above). High contrast makes every edge strong.
  test(`${name} theme: soft outlines are never darker than the strong border, and a button fill differs from its page`, () => {
    assert.ok(contrast(t.outline, t.surface) <= contrast(t.border, t.surface) + 1e-9, `${name}: outline softer than border`);
    if (name !== 'contrast') assert.notEqual(t.fill, t.surface);
  });
}
test('sizes: nothing below 15, taps at least 48', () => {
  for (const [k, v] of Object.entries(SIZE)) if (k !== 'tab') assert.ok(v >= 15, k);
  assert.ok(SIZE.tab >= 13);
  assert.equal(MIN_TAP, 48);
});

test('high contrast theme: text reaches 7:1 (AAA) and outlines 7:1', () => {
  const t = THEMES.contrast;
  for (const [fg, bg] of [['ink', 'bg'], ['text', 'surface'], ['muted', 'surface'], ['brand', 'surface'], ['onBrand', 'brand'], ['danger', 'surface'], ['danger', 'dangerSoft'], ['warn', 'warnSoft'], ['brand', 'brandSoft'], ['muted', 'brandSoft']]) {
    assert.ok(contrast(t[fg], t[bg]) >= 7, `${fg} on ${bg} is ${contrast(t[fg], t[bg]).toFixed(2)}`);
  }
  assert.ok(contrast(t.border, t.bg) >= 7);
  assert.ok(contrast(t.outline, t.bg) >= 7, 'high contrast keeps strong outlines on buttons, chips and cards too');
});
test('every choice has a theme, the default follows the phone, and unknown saved values fall back safely', () => {
  for (const c of CHOICES) if (c.id !== 'system') assert.ok(THEMES[c.id], c.id);
  assert.equal(DEFAULT_CHOICE, 'system');
  assert.equal(resolveTheme('system', 'dark'), dark);
  assert.equal(resolveTheme('system', 'light'), light);
  assert.equal(resolveTheme('system', null), light);
  assert.equal(resolveTheme('light', 'dark'), light);
  assert.equal(resolveTheme('dark', 'light'), dark);
  assert.equal(resolveTheme('contrast', 'dark'), THEMES.contrast);
  assert.equal(resolveTheme('nonsense', 'dark'), dark);
  assert.equal(isDarkChoice('dark', 'light'), true);
  assert.equal(isDarkChoice('contrast', 'dark'), false);
});
test('shared PDF bills stay on white whatever the theme', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../src/lib/invoiceHtml.js', import.meta.url), 'utf8');
  assert.ok(!/^import .*(theme|components\/ui|ThemeProvider)/m.test(html), 'invoiceHtml must not import the theme');
  assert.ok(!/useColorScheme|useTheme/.test(html));
  assert.ok(/color:#111;margin:24px/.test(html) && !/background(-color)?\s*:\s*#(0|1|2)/i.test(html), 'dark text on the default white page, no dark page colour');
});
test('the phone colour setting is never null (null crashed the app on start when Same as phone was chosen)', () => {
  for (const c of [...CHOICES.map((x) => x.id), 'nonsense', undefined, null]) assert.ok(['light', 'dark', 'unspecified'].includes(nativeScheme(c)), String(c));
  assert.equal(nativeScheme('system'), 'unspecified');
  assert.equal(nativeScheme('dark'), 'dark');
  assert.equal(nativeScheme('contrast'), 'light');
});
