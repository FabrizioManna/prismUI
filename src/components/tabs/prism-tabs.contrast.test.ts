/**
 * QA contrast — prism-tabs (ux-spec v0.5 §5.1: variant line|pill|segmented), light and dark: active and inactive tab
 * labels >= 4.5:1; the active indicator >= 3:1 against the tablist (non-text, WCAG 1.4.11).
 * STATUS: not executable until src/components/tabs/define.ts exists.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, part, partMaybe } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['line', 'pill', 'segmented'] as const;
const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES)
  describe(`prism-tabs contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const variant of VARIANTS) {
      const render = () =>
        fixture(html`<prism-tabs label="Impostazioni" value="a" variant=${variant}>
          <prism-tab name="a">Profilo</prism-tab><prism-tab name="b">Sicurezza</prism-tab>
          <prism-tab-panel name="a">A</prism-tab-panel><prism-tab-panel name="b">B</prism-tab-panel>
        </prism-tabs>`);
      it(`TABS-CONTRAST [${theme}] ${variant}: active and inactive labels >= 4.5:1; indicator >= 3:1`, async () => {
        setTheme(theme);
        const t = await render();
        for (const n of ['a', 'b']) {
          const tabEl = t.querySelector(`prism-tab[name="${n}"]`)!;
          const m = measureText(part(tabEl, 'base'), { backdrops: backdrops(), label: `${variant} tab ${n}` });
          expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
        }
        const ind = partMaybe(t.querySelector('prism-tab[name="a"]')!, 'indicator');
        if (ind) {
          const cs = getComputedStyle(ind);
          const colour = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : cs.borderBottomColor;
          const i = measureNonText(ind, colour, { backdrops: backdrops(), label: `${variant} indicator` });
          expect(i.ratio, fmt(i)).toBeGreaterThanOrEqual(3);
        }
      });
      it(`TABS-CONTRAST [${theme}] ${variant}: axe color-contrast`, async (ctx) => {
        setTheme(theme);
        const t = await render();
        const r = await axeColorContrast(t);
        expect(r.violations, r.violations.join('\n')).toEqual([]);
        if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
      });
    }
  });
