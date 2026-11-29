/**
 * QA contrast — prism-button (ux-spec v0.5 §2.1/§1.10, WCAG 1.4.3): every variant (primary|secondary|ghost|danger|link,
 * from prism-button.ts) in light and dark theme, at rest, on hover and as a pressed toggle: label >= 4.5:1 on the
 * effective background, worst case on the page backdrops. Disabled buttons are exempt (WCAG 1.4.3) and not measured.
 * Direct WCAG ratio (test/qa/contrast.ts) + axe color-contrast (axe "incomplete" → SKIPPED with the reason).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import { fixture, cleanupFixtures, part, wait, useDesktop } from '../../../test/qa/index';
import { measureText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['primary', 'secondary', 'ghost', 'danger', 'link'] as const;
const STATES = ['rest', 'hover', 'pressed'] as const;
const THEMES = ['light', 'dark'] as const;

async function render(variant: string, state: (typeof STATES)[number]) {
  const b = await fixture(
    state === 'pressed'
      ? html`<prism-button variant=${variant} toggle pressed>Grassetto</prism-button>`
      : html`<prism-button variant=${variant}>Salva bozza</prism-button>`,
    { lang: 'it' },
  );
  if (state === 'hover') {
    await userEvent.hover(part(b, 'base'));
    await wait(400); // let the background transition finish
  }
  return b;
}

for (const theme of THEMES) {
  describe(`prism-button contrast · ${theme}`, () => {
    afterEach(async () => {
      await userEvent.hover(document.body).catch(() => {});
      cleanupFixtures();
      setTheme('light');
      await useDesktop();
    });
    for (const variant of VARIANTS)
      for (const state of STATES) {
        it(`BUTTON-CONTRAST [${theme}] ${variant}/${state}: label >= 4.5:1 (direct WCAG ratio, worst backdrop)`, async () => {
          setTheme(theme);
          const b = await render(variant, state);
          const m = measureText(part(b, 'base'), {
            backdrops: [token('--prism-color-bg-end')].filter(Boolean),
            label: `${variant}/${state}`,
          });
          expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
        });
        it(`BUTTON-CONTRAST [${theme}] ${variant}/${state}: axe color-contrast`, async (ctx) => {
          setTheme(theme);
          const b = await render(variant, state);
          const r = await axeColorContrast(b.parentElement!);
          expect(r.violations, r.violations.join('\n')).toEqual([]);
          if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
        });
      }
  });
}
