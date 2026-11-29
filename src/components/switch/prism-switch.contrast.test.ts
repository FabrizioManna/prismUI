/**
 * QA contrast — prism-switch, light and dark, on and off (AC-SWITCH-07, automated part): label >= 4.5:1; track
 * boundary vs page >= 3:1 (off: border, on: fill); thumb on track >= 3:1; keyboard double focus ring (rings >= 3:1 with each other,
 * one >= 3:1 on the page; non-text, WCAG 1.4.11). Worst case on the page backdrops. Disabled is exempt. Loading spinner on the track >= 3:1.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { html } from 'lit';
import './define';
import { fixture, cleanupFixtures, part, tab, addSentinels, useDesktop } from '../../../test/qa/index';
import { measureText, measureNonText, axeColorContrast, fmt, token, contrastRatio, toRGBA } from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';

const THEMES = ['light', 'dark'] as const;
const STATES = [false, true] as const;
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
const render = (checked: boolean, loading = false) =>
  fixture(html`<prism-switch ?checked=${checked} ?loading=${loading}>Notifiche push</prism-switch>`, { lang: 'it' });

for (const theme of THEMES)
  describe(`prism-switch contrast · ${theme}`, () => {
    beforeEach(() => useDesktop());
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });
    for (const checked of STATES) {
      const st = checked ? 'on' : 'off';
      it(`SWITCH-CONTRAST [${theme}] ${st}: label >= 4.5:1; track >= 3:1; thumb on track >= 3:1`, async () => {
        setTheme(theme);
        const el = await render(checked);
        const l = measureText(part(el, 'label'), { backdrops: backdrops(), label: `${st} label` });
        expect(l.ratio, fmt(l)).toBeGreaterThanOrEqual(l.min);
        const tr = part(el, 'track');
        const cs = getComputedStyle(tr);
        const t = measureNonText(tr, checked ? cs.backgroundColor : cs.borderTopColor, { backdrops: backdrops(), label: `${st} track` });
        expect(t.ratio, fmt(t)).toBeGreaterThanOrEqual(3);
        const th = part(el, 'thumb');
        const h = measureNonText(th, getComputedStyle(th).backgroundColor, { backdrops: backdrops(), label: `${st} thumb` });
        expect(h.ratio, fmt(h)).toBeGreaterThanOrEqual(3);
      });
      it(`SWITCH-CONTRAST [${theme}] ${st}: keyboard focus ring >= 3:1`, async () => {
        setTheme(theme);
        const el = await render(checked);
        const { before } = addSentinels(el);
        before.focus();
        await tab();
        const tr = part(el, 'track');
        expect(tr.matches(':focus-visible')).toBe(true);
        expectFocusRing(tr, `${st} focus ring`);
      });
      it(`SWITCH-CONTRAST [${theme}] ${st}: axe color-contrast`, async (ctx) => {
        setTheme(theme);
        const el = await render(checked);
        const r = await axeColorContrast(el);
        expect(r.violations, r.violations.join('\n')).toEqual([]);
        if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
      });
    }
    it(`SWITCH-CONTRAST [${theme}] loading: spinner on the track >= 3:1 (off and on)`, async () => {
      setTheme(theme);
      for (const checked of STATES) {
        const el = await render(checked, true);
        const sp = part(el, 'thumb').querySelector<HTMLElement>('.spinner')!;
        const m = measureNonText(sp, getComputedStyle(sp).borderTopColor, { backdrops: backdrops(), label: `${checked ? 'on' : 'off'} spinner` });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
        cleanupFixtures();
      }
    });
  });
