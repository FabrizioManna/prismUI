/**
 * QA contrast — prism-radio (in prism-radio-group), light and dark, checked and unchecked (appearance default):
 * label >= 4.5:1; unchecked circle border >= 3:1 (non-text, WCAG 1.4.11); checked fill vs page >= 3:1 and dot vs
 * fill >= 3:1; keyboard double focus ring: rings >= 3:1 with each other, one of them >= 3:1 on the page. Worst case on the page backdrops. Disabled radios are exempt.
 * Direct WCAG ratio (test/qa/contrast.ts) + axe color-contrast ("incomplete" without passes → SKIPPED with the reason).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, part, tab, addSentinels, useDesktop } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token, contrastRatio, toRGBA } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

/** Double focus ring (visual-tokens "doppio anello"): outline (outer) + box-shadow (inner) in the offset gap. WCAG 1.4.11 /
 * 2.4.13 on a two-colour indicator: the two rings must contrast >= 3:1 with each other and at least one of them >= 3:1
 * with the page (worst case on the backdrops). */
function expectFocusRing(el: Element, label: string) {
  const cs = getComputedStyle(el);
  expect(parseFloat(cs.outlineWidth), `${label}: outline width`).toBeGreaterThanOrEqual(2);
  const inner = cs.boxShadow.match(/rgba?\([^)]*\)/)?.[0];
  expect(inner, `${label}: inner ring (box-shadow) missing`).toBeTruthy();
  const outer = measureNonText(el, cs.outlineColor, { backdrops: backdrops(), label: `${label} outer` });
  const inn = measureNonText(el, inner!, { backdrops: backdrops(), label: `${label} inner` });
  const pair = contrastRatio(toRGBA(cs.outlineColor), toRGBA(inner!));
  expect(pair, `${label}: outer ${cs.outlineColor} vs inner ${inner} = ${pair.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  expect(Math.max(outer.ratio, inn.ratio), `${fmt(outer)} | ${fmt(inn)}`).toBeGreaterThanOrEqual(3);
}
const render = () =>
  fixture(
    html`<prism-radio-group label="Spedizione" value="express">
      <prism-radio value="standard">Standard</prism-radio>
      <prism-radio value="express">Express</prism-radio>
    </prism-radio-group>`,
    { lang: 'it' },
  );
const radio = (g: Element, v: string) => g.querySelector<HTMLElement>(`prism-radio[value="${v}"]`)!;

for (const theme of THEMES)
  describe(`prism-radio contrast · ${theme}`, () => {
    beforeEach(() => useDesktop());
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });

    it(`RADIO-CONTRAST [${theme}] labels >= 4.5:1 (checked and unchecked)`, async () => {
      setTheme(theme);
      const g = await render();
      for (const v of ['standard', 'express']) {
        const m = measureText(part(radio(g, v), 'label'), { backdrops: backdrops(), label: `label ${v}` });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
      }
    });

    it(`RADIO-CONTRAST [${theme}] unchecked border >= 3:1; checked fill >= 3:1 and dot on fill >= 3:1`, async () => {
      setTheme(theme);
      const g = await render();
      const off = part(radio(g, 'standard'), 'control');
      const b = measureNonText(off, getComputedStyle(off).borderTopColor, { backdrops: backdrops(), label: 'unchecked border' });
      expect(b.ratio, fmt(b)).toBeGreaterThanOrEqual(3);
      const on = part(radio(g, 'express'), 'control');
      const f = measureNonText(on, getComputedStyle(on).backgroundColor, { backdrops: backdrops(), label: 'checked fill' });
      expect(f.ratio, fmt(f)).toBeGreaterThanOrEqual(3);
      const dot = part(radio(g, 'express'), 'checked-icon');
      const d = measureNonText(dot, getComputedStyle(dot).backgroundColor, { backdrops: backdrops(), label: 'dot on fill' });
      expect(d.ratio, fmt(d)).toBeGreaterThanOrEqual(3);
    });

    it(`RADIO-CONTRAST [${theme}] keyboard focus ring >= 3:1`, async () => {
      setTheme(theme);
      const g = await render();
      const { before } = addSentinels(g);
      before.focus();
      await tab();
      const r = radio(g, 'express');
      expect(r.matches(':focus-visible')).toBe(true);
      expectFocusRing(r, 'focus ring');
    });

    it(`RADIO-CONTRAST [${theme}] axe color-contrast`, async (ctx) => {
      setTheme(theme);
      const g = await render();
      const r = await axeColorContrast(g);
      expect(r.violations, r.violations.join('\n')).toEqual([]);
      if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
    });
  });
