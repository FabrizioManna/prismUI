/**
 * QA contrast — prism-card, AC-CARD-06 [auto part] (ux-spec v0.5 §6.1): card text >= 4.5:1 on the text-bearing surface in
 * the worst case, for variant elevated|outlined|flat, interactive and selected, light and dark.
 * Subheading uses slot="subtitle" as implemented in prism-card.ts (ux-spec §6.1 says `subheading`: see BUG-CARD-01).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures } from '../../../test/qa/index';
import { measureText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['elevated', 'outlined', 'flat'] as const;
const STATES = ['rest', 'interactive', 'selected'] as const;
const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES)
  describe(`prism-card contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const variant of VARIANTS)
      for (const state of STATES) {
        const render = () =>
          fixture(html`<prism-card variant=${variant} ?interactive=${state === 'interactive'} href=${state === 'interactive' ? '#x' : ''}
            ?selectable=${state === 'selected'} ?selected=${state === 'selected'}>
            <span slot="heading" data-qa="h">Appartamento a Trastevere</span>
            <span slot="subtitle" data-qa="sub">Roma · 2 camere</span>
            <p data-qa="body">Terzo piano con ascensore, disponibile da gennaio.</p>
          </prism-card>`);
        it(`AC-CARD-06 [${theme}] ${variant}/${state}: heading, subheading and body >= 4.5:1`, async () => {
          setTheme(theme);
          const c = await render();
          for (const q of ['h', 'sub', 'body']) {
            const el = c.querySelector(`[data-qa="${q}"]`)!;
            expect(el.assignedSlot, `${q} must be slotted (rendered) to be measured`).not.toBeNull();
            const m = measureText(el, { backdrops: backdrops(), label: `${variant}/${state} ${q}` });
            expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
          }
        });
        it(`AC-CARD-06 [${theme}] ${variant}/${state}: axe color-contrast`, async (ctx) => {
          setTheme(theme);
          const c = await render();
          const r = await axeColorContrast(c);
          expect(r.violations, r.violations.join('\n')).toEqual([]);
          if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
        });
      }
  });
