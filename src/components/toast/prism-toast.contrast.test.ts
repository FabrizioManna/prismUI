/**
 * QA contrast — prism-toast (architecture §6.13: variant info|success|warning|danger; parts base, icon, heading, message,
 * action, close-button), light and dark: heading, message and action label >= 4.5:1 on the toast surface (glass solid-3),
 * icon and accent >= 3:1 (non-text), worst case on the page backdrops.
 * STATUS: not executable until src/components/toast/define.ts exists.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, partMaybe } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;
const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES)
  describe(`prism-toast contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const variant of VARIANTS) {
      const render = () =>
        fixture(
          html`<prism-toast variant=${variant} heading="File caricato" message="Il documento è stato salvato." action-label="Annulla"></prism-toast>`,
          { lang: 'it' },
        );
      it(`TOAST-CONTRAST [${theme}] ${variant}: heading, message, action >= 4.5:1; icon >= 3:1`, async () => {
        setTheme(theme);
        const t = await render();
        for (const name of ['heading', 'message', 'action']) {
          const el = partMaybe(t, name);
          expect(el, `part ${name}`).not.toBeNull();
          const m = measureText(el!, { backdrops: backdrops(), label: `${variant} ${name}` });
          expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
        }
        const icon = partMaybe(t, 'icon');
        if (icon) {
          const i = measureNonText(icon, getComputedStyle(icon).color, { backdrops: backdrops(), label: `${variant} icon` });
          expect(i.ratio, fmt(i)).toBeGreaterThanOrEqual(3);
        }
      });
      it(`TOAST-CONTRAST [${theme}] ${variant}: axe color-contrast`, async (ctx) => {
        setTheme(theme);
        const t = await render();
        const r = await axeColorContrast(t);
        expect(r.violations, r.violations.join('\n')).toEqual([]);
        if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
      });
    }
  });
