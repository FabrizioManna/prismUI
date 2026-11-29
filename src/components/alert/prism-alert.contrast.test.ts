/**
 * QA contrast — prism-alert (architecture §6.31: variant info|success|warning|danger; layout inline|banner), light and dark:
 * heading and message >= 4.5:1 on the alert surface, icon >= 3:1 (non-text), worst case on the page backdrops.
 * STATUS: not executable until src/components/alert/define.ts exists. Parts assumed: base, icon (architecture lists no parts).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, part, partMaybe } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;
const LAYOUTS = ['inline', 'banner'] as const;
const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES)
  describe(`prism-alert contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const variant of VARIANTS)
      for (const layout of LAYOUTS) {
        const render = () =>
          fixture(html`<prism-alert variant=${variant} layout=${layout} heading="Pagamento non riuscito" dismissible>
            <p data-qa="msg">La carta è stata rifiutata. Riprova con un altro metodo.</p>
          </prism-alert>`, { lang: 'it' });
        it(`ALERT-CONTRAST [${theme}] ${variant}/${layout}: heading and message >= 4.5:1; icon >= 3:1`, async () => {
          setTheme(theme);
          const a = await render();
          const msg = measureText(a.querySelector('[data-qa="msg"]')!, { backdrops: backdrops(), label: `${variant} message` });
          expect(msg.ratio, fmt(msg)).toBeGreaterThanOrEqual(msg.min);
          const heading = a.shadowRoot!.querySelector('[part~="heading"], strong, h1, h2, h3, h4, h5, h6');
          if (heading) {
            const h = measureText(heading, { backdrops: backdrops(), label: `${variant} heading` });
            expect(h.ratio, fmt(h)).toBeGreaterThanOrEqual(h.min);
          }
          const icon = partMaybe(a, 'icon');
          if (icon) {
            const i = measureNonText(icon, getComputedStyle(icon).color, { backdrops: backdrops(), label: `${variant} icon` });
            expect(i.ratio, fmt(i)).toBeGreaterThanOrEqual(3);
          }
          expect(part(a, 'base')).toBeTruthy();
        });
        it(`ALERT-CONTRAST [${theme}] ${variant}/${layout}: axe color-contrast`, async (ctx) => {
          setTheme(theme);
          const a = await render();
          const r = await axeColorContrast(a);
          expect(r.violations, r.violations.join('\n')).toEqual([]);
          if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
        });
      }
  });
