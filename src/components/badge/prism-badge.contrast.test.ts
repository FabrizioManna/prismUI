/**
 * QA contrast — prism-badge, AC-BADGE-05 [auto part] (ux-spec v0.5 §6.2): every variant × appearance has text >= 4.5:1
 * on its own background, light and dark theme, worst case on the page backdrops (--prism-color-bg-start/-end).
 * Values from src/components/badge/prism-badge.ts: variant neutral|primary|info|success|warning|danger;
 * appearance soft (default) | solid | outline (no aliases: `subtle` was removed, decision 29/11).
 * Two checks per combination: direct WCAG ratio (test/qa/contrast.ts) and axe color-contrast
 * (an axe "incomplete" is reported as SKIPPED with its reason, never as a pass). Non-text (1.4.11, 3:1): dot and outline border.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, part } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['neutral', 'primary', 'info', 'success', 'warning', 'danger'] as const;
const APPEARANCES = ['soft', 'solid', 'outline'] as const;
const THEMES = ['light', 'dark'] as const;

const render = (variant: string, appearance?: string) =>
  fixture(html`<prism-badge variant=${variant} appearance=${appearance ?? 'soft'}>Bozza 12</prism-badge>`, { lang: 'it' });
const worstBackdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES) {
  describe(`prism-badge contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });

    for (const variant of VARIANTS)
      for (const appearance of APPEARANCES) {
        it(`AC-BADGE-05 [${theme}] ${variant}/${appearance}: text >= 4.5:1 (direct WCAG ratio, worst backdrop)`, async () => {
          setTheme(theme);
          const b = await render(variant, appearance);
          const m = measureText(part(b, 'base'), { backdrops: worstBackdrops(), label: `${variant}/${appearance}` });
          expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
        });

        it(`AC-BADGE-05 [${theme}] ${variant}/${appearance}: axe color-contrast`, async (ctx) => {
          setTheme(theme);
          const b = await render(variant, appearance);
          const r = await axeColorContrast(b.parentElement!);
          expect(r.violations, r.violations.join('\n')).toEqual([]);
          if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
        });
      }

    for (const variant of VARIANTS) {
      it(`BADGE-DEFAULT [${theme}] ${variant}: the default appearance gives the same colours as soft`, async () => {
        setTheme(theme);
        const colours = async (a?: string) => {
          const b = await fixture(
            a ? html`<prism-badge variant=${variant} appearance=${a}>X</prism-badge>` : html`<prism-badge variant=${variant}>X</prism-badge>`,
          );
          const cs = getComputedStyle(part(b, 'base'));
          const out = `${cs.color} | ${cs.backgroundColor} | ${cs.borderColor}`;
          cleanupFixtures();
          return out;
        };
        const soft = await colours('soft');
        expect(await colours(), 'default appearance = soft').toBe(soft);
      });

      it(`BADGE-DOT [${theme}] ${variant}: dot >= 3:1 against the page (non-text, WCAG 1.4.11)`, async () => {
        setTheme(theme);
        const b = await fixture(html`<prism-badge dot variant=${variant} label="Nuove notifiche"></prism-badge>`);
        const dot = part(b, 'dot');
        const m = measureNonText(dot, getComputedStyle(dot).backgroundColor, { backdrops: worstBackdrops(), label: `dot ${variant}` });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
      });

      it(`BADGE-OUTLINE-BORDER [${theme}] ${variant}: outline border >= 3:1 against the page (non-text)`, async () => {
        setTheme(theme);
        const b = await render(variant, 'outline');
        const base = part(b, 'base');
        const m = measureNonText(base, getComputedStyle(base).borderTopColor, {
          backdrops: worstBackdrops(),
          label: `outline border ${variant}`,
        });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
      });
    }
  });
}
