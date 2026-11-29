/**
 * QA contrast — prism-menu-item variants (default|danger, from prism-menu-item.ts) inside an open menu, light and dark:
 * label >= 4.5:1 on the menu surface (glass solid-3), at rest and when the item is the active (focused) one.
 * Direct WCAG ratio (test/qa/contrast.ts) + axe color-contrast (axe "incomplete" → SKIPPED with the reason).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, setProps, part } from '../../../test/qa/index';
import { measureText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const THEMES = ['light', 'dark'] as const;
const VARIANTS = ['default', 'danger'] as const;
const STATES = ['rest', 'active'] as const;

async function render(variant: string, state: string) {
  const m = await fixture<HTMLElement & { open: boolean }>(html`<prism-menu label="Azioni">
    <button slot="trigger" type="button">Azioni</button>
    <prism-menu-item value="a">Apri</prism-menu-item>
    <prism-menu-item value="x" variant=${variant}>Elimina definitivamente</prism-menu-item>
  </prism-menu>`);
  await setProps(m, { open: true });
  const item = m.querySelector<HTMLElement>('prism-menu-item[value="x"]')!;
  if (state === 'active') {
    item.focus();
    await setProps(m, {});
  }
  return { m, item };
}

for (const theme of THEMES) {
  describe(`prism-menu-item contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const variant of VARIANTS)
      for (const state of STATES) {
        it(`MENU-CONTRAST [${theme}] ${variant}/${state}: label >= 4.5:1 (direct WCAG ratio)`, async () => {
          setTheme(theme);
          const { item } = await render(variant, state);
          const m = measureText(part(item, 'base'), {
            backdrops: [token('--prism-color-bg-end')].filter(Boolean),
            label: `menu-item ${variant}/${state}`,
          });
          expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
        });
        it(`MENU-CONTRAST [${theme}] ${variant}/${state}: axe color-contrast`, async (ctx) => {
          setTheme(theme);
          const { item } = await render(variant, state);
          // scoped to the item: the consumer's native trigger <button> is out of scope (UA styles)
          const r = await axeColorContrast(item);
          expect(r.violations, r.violations.join('\n')).toEqual([]);
          if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
        });
      }
  });
}
