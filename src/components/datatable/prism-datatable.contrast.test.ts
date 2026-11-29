/**
 * QA contrast — prism-datatable, light and dark (AC-DATATABLE-14, automated part; tokens @ecbbc01: dark solid-0 alpha 0.78,
 * danger #fca5a5, link #93c5fd). Text >= 4.5:1 (large text 3:1), non-text >= 3:1 (WCAG 1.4.11), worst case on the page
 * backdrops (`--prism-color-bg-end`): header (sortable and not, sorted), caption, body cells, striped rows, selected rows
 * (odd and even), disabled rows are exempt, sort icon (neutral at opacity 0.6 and directional), bulk bar, error / empty
 * text, footer range, card view text, grid cell double focus ring (outline outer + inset box-shadow inner: the two rings
 * >= 3:1 with each other and one of them >= 3:1 on the cell background). Direct WCAG ratio (test/qa/contrast.ts) + axe
 * color-contrast ("incomplete" with no passes → SKIPPED with the reason).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import './define';
import { cleanupFixtures, settle, setProps, part, parts, useDesktop } from '../../../test/qa/index';
import {
  measureText,
  measureNonText,
  axeColorContrast,
  fmt,
  token,
  contrastRatio,
  toRGBA,
  composite,
  backgroundLayers,
  hex,
  type ContrastMeasure,
} from '../../../test/qa/contrast';
import { setTheme } from '../../core/theme';
import { PAGE1, COLS_SIX, mountTable, th, sortButton, cell } from '../../../test/qa/datatable';

const THEMES = ['light', 'dark'] as const;
const backdrops = () => [token('--prism-color-bg-end')].filter(Boolean);
const COLS = [
  { key: 'name', header: 'Nome', sortable: true, primary: true, editable: true },
  { key: 'email', header: 'Email', sortable: true },
  { key: 'role', header: 'Ruolo' },
  { key: 'age', header: 'Età', align: 'end' },
];
const render = (extra: Record<string, unknown> = {}, attrs = '') =>
  mountTable({
    attrs: `selection=multiple striped ${attrs}`,
    props: { columns: COLS, rows: PAGE1, totalRows: 12, sort: [{ column: 'name', direction: 'ascending' }], ...extra },
  });
const text = (el: Element, label: string) => {
  const m = measureText(el, { backdrops: backdrops(), label });
  expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(m.min);
  return m;
};
/** Colour with an extra opacity factor (e.g. the neutral sort icon at opacity 0.6). */
const withOpacity = (c: string, o: number) => {
  const [r, g, b, a] = toRGBA(c);
  return `rgba(${r}, ${g}, ${b}, ${a * o})`;
};
/** Non-text colour painted INSIDE `el` (inset outline / box-shadow) against el's own background stack. */
function insideRatio(el: Element, color: string, label: string): ContrastMeasure {
  const { chain, approx } = backgroundLayers(el);
  const pageBg = getComputedStyle(document.documentElement).backgroundColor;
  let worst: ContrastMeasure | null = null;
  for (const b of [pageBg, ...backdrops()]) {
    const bg = composite([{ color: '#fff' }, { color: b }, ...chain]);
    const fg = composite([{ color: hex(bg) }, { color }]);
    const ratio = contrastRatio(fg, bg);
    const m = { label, fg: hex(fg), bg: hex(bg), backdrop: hex(toRGBA(b)), ratio, min: 3, large: false, approx };
    if (!worst || ratio < worst.ratio) worst = m;
  }
  return worst!;
}

describe('prism-datatable contrast · tokens @ecbbc01', () => {
  afterEach(() => {
    cleanupFixtures();
    setTheme('light');
  });
  it('DATATABLE-CONTRAST dark tokens in use: solid-0 alpha 0.78, danger #fca5a5, link #93c5fd', async () => {
    setTheme('dark');
    await render();
    expect(toRGBA(token('--prism-glass-surface-solid-0'))[3]).toBeCloseTo(0.78, 2);
    expect(hex(toRGBA(token('--prism-color-danger')))).toBe('#fca5a5');
    expect(hex(toRGBA(token('--prism-color-link')))).toBe('#93c5fd');
  });
});

for (const theme of THEMES)
  describe(`prism-datatable contrast · ${theme}`, () => {
    beforeEach(() => useDesktop());
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });

    it(`DATATABLE-CONTRAST [${theme}] caption, header (sortable, not sortable, sorted) and footer range >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render();
      text(part(el, 'table').querySelector('caption')!, 'caption');
      text(sortButton(el, 'name').querySelector('span')!, 'header Nome (sorted)');
      text(sortButton(el, 'email').querySelector('span')!, 'header Email (sortable)');
      text(th(el, 'role'), 'header Ruolo (plain)');
      text(part(el, 'footer').querySelector('.range')!, 'footer range');
    });

    it(`DATATABLE-CONTRAST [${theme}] body cells, striped (even) rows >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render();
      text(cell(el, 'u1', 'email'), 'cell row 1 (odd)');
      text(cell(el, 'u4', 'email'), 'cell row 4 (even, striped)');
      text(cell(el, 'u4', 'age'), 'cell row 4 age (even, striped)');
    });

    it(`DATATABLE-CONTRAST [${theme}] selected rows (odd and even, also with striped) >= 4.5:1 and the selected background is the same on odd and even rows`, async () => {
      setTheme(theme);
      const el = await render({ selected: ['u2', 'u3'] });
      const odd = cell(el, 'u3', 'email');
      const even = cell(el, 'u2', 'email');
      text(odd, 'selected odd row');
      text(even, 'selected even row (striped)');
      expect(
        getComputedStyle(even).backgroundColor,
        `selected even row: ${getComputedStyle(even).backgroundColor} vs selected odd row ${getComputedStyle(odd).backgroundColor} (striped must not hide the selected state)`,
      ).toBe(getComputedStyle(odd).backgroundColor);
    });

    it(`DATATABLE-CONTRAST [${theme}] sort icon >= 3:1 on the header (neutral at its opacity, ascending)`, async () => {
      setTheme(theme);
      const el = await render();
      for (const key of ['name', 'email']) {
        const icon = sortButton(el, key).querySelector<SVGElement>('[part~="sort-icon"]')!;
        const cs = getComputedStyle(icon);
        const color = withOpacity(cs.color, parseFloat(cs.opacity || '1'));
        const m = measureNonText(icon, color, { backdrops: backdrops(), label: `sort icon ${key} (${icon.getAttribute('data-direction')}, opacity ${cs.opacity})` });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
      }
    });

    it(`DATATABLE-CONTRAST [${theme}] bulk bar: count and buttons >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render({ selected: PAGE1.map((u) => u.id) });
      const bar = part(el, 'bulk-bar');
      text(bar.querySelector('.count')!, 'bulk count');
      for (const b of Array.from(bar.querySelectorAll('button'))) text(b, `bulk "${b.textContent!.trim()}"`);
    });

    it(`DATATABLE-CONTRAST [${theme}] error text + "Riprova", empty text and "Rimuovi filtri" >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await render({ errorText: 'Impossibile caricare gli utenti' });
      const err = part(el, 'error');
      text(err, 'error text');
      text(err.querySelector('button')!, 'Riprova');
      await setProps(el, { errorText: '', rows: [], totalRows: 0 });
      text(part(el, 'empty'), 'empty "Nessun dato"');
      await setProps(el, { filters: { role: 'Admin' } });
      const empty = part(el, 'empty');
      text(empty, 'empty "Nessun risultato"');
      text(empty.querySelector('button')!, 'Rimuovi filtri');
    });

    it(`DATATABLE-CONTRAST [${theme}] card view: title, labels and values >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
      const card = parts(el, 'card')[0]!;
      text(card.querySelector('[part~="card-title"]')!, 'card title');
      const f = card.querySelector('[part~="card-field"]')!;
      text(f.querySelector('dt')!, 'card label');
      text(f.querySelector('dd')!, 'card value');
    });

    it(`DATATABLE-CONTRAST [${theme}] grid cell focus: double ring, rings >= 3:1 with each other, one >= 3:1 on the cell (plain, striped, selected, header)`, async () => {
      setTheme(theme);
      const el = await render({ selected: ['u3'] }, 'interaction=grid');
      for (const [c, label] of [
        [cell(el, 'u1', 'email'), 'cell'],
        [cell(el, 'u2', 'email'), 'striped cell'],
        [cell(el, 'u3', 'email'), 'selected cell'],
        [th(el, 'role'), 'header cell'],
      ] as Array<[HTMLElement, string]>) {
        c.focus({ focusVisible: true } as FocusOptions);
        await settle();
        const cs = getComputedStyle(c);
        expect(c.matches(':focus-visible'), `${label} not :focus-visible`).toBe(true);
        expect(parseFloat(cs.outlineWidth), `${label}: outline width`).toBeGreaterThanOrEqual(2);
        const inner = cs.boxShadow.match(/rgba?\([^)]*\)/)?.[0];
        expect(inner, `${label}: inner ring (box-shadow) missing`).toBeTruthy();
        const outer = insideRatio(c, cs.outlineColor, `${label} outer`);
        const inn = insideRatio(c, inner!, `${label} inner`);
        const pair = contrastRatio(toRGBA(cs.outlineColor), toRGBA(inner!));
        expect(pair, `${label}: outer ${cs.outlineColor} vs inner ${inner} = ${pair.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
        expect(Math.max(outer.ratio, inn.ratio), `${fmt(outer)} | ${fmt(inn)}`).toBeGreaterThanOrEqual(3);
      }
    });

    it(`DATATABLE-CONTRAST [${theme}] axe color-contrast (table with selection, striped, bulk bar)`, async (ctx) => {
      setTheme(theme);
      const el = await render({ selected: ['u1', 'u2'] });
      const r = await axeColorContrast(el);
      expect(r.violations, r.violations.join('\n')).toEqual([]);
      if (r.incomplete.length && !r.passes) ctx.skip(`axe incomplete: ${r.incomplete.join(' | ')}`);
    });
  });
