/**
 * QA contrast — prism-pagination, light and dark: page numbers, the current page and prev/next >= 4.5:1 (text) /
 * >= 3:1 (icon-only prev/next as non-text), worst case on the page backdrops. Disabled edges are exempt (WCAG 1.4.3).
 * Direct WCAG ratio (test/qa/contrast.ts) + axe color-contrast ("incomplete" → SKIPPED with the reason).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, $$, useDesktop } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);
const render = () => fixture(html`<prism-pagination page="3" page-count="12" show-summary></prism-pagination>`, { lang: 'it' });

for (const theme of THEMES)
  describe(`prism-pagination contrast · ${theme}`, () => {
    // full variant (>= sm): the default iframe viewport is below sm → simple variant, no page numbers
    beforeEach(() => useDesktop());
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    it(`PAGINATION-CONTRAST [${theme}] page numbers and current page >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render();
      const pages = $$(el, '[part~="page"]');
      expect(pages.length).toBeGreaterThan(0);
      for (const p of pages) {
        const m = measureText(p, { backdrops: backdrops(), label: `page ${p.textContent?.trim()}${p.getAttribute('aria-current') ? ' (current)' : ''}` });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
      }
    });
    it(`PAGINATION-CONTRAST [${theme}] prev/next chevrons >= 3:1 (non-text) and summary >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render();
      for (const b of $$(el, '[part~="prev"], [part~="next"]')) {
        if (b.getAttribute('aria-disabled') === 'true') continue;
        const icon = b.querySelector('prism-icon') ?? b;
        const m = measureNonText(icon, getComputedStyle(icon).color, { backdrops: backdrops(), label: b.getAttribute('aria-label') ?? '' });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
      }
      for (const s of $$(el, '[part~="summary"]')) {
        const m = measureText(s, { backdrops: backdrops(), label: 'summary' });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
      }
    });
    it(`PAGINATION-CONTRAST [${theme}] axe color-contrast`, async (ctx) => {
      setTheme(theme);
      const el = await render();
      const r = await axeColorContrast(el);
      expect(r.violations, r.violations.join('\n')).toEqual([]);
      if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
    });
  });
