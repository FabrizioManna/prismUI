/**
 * QA tests — prism-datatable, interaction="grid" (APG Grid; ux-spec v0.5 §3.1 "Interazioni da tastiera — modalità grid",
 * AC-DATATABLE-09; architecture.md §6.10). One Tab stop with a roving tabindex on the cells; the active cell is ephemeral.
 * Space on a selection cell emits prism-selection-change (FE + architecture.md §6.10 table); the ux-spec table says
 * prism-change → DOC-16. Controlled: editing emits prism-cell-change, the cell shows the new value only when `rows` change.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define';
import {
  cleanupFixtures,
  settle,
  setProps,
  part,
  $$,
  EV,
  axInfo,
  isChromium,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  useDesktop,
  expectNotCancelable,
  expectEventContract,
  expectNoAxeViolations,
} from '../../../test/qa/index';
import { ALL_USERS, mountTable, th, rowEl, cell, hostEvents, controlledSnapshot, type DT } from '../../../test/qa/datatable';

const GRID_COLS = [
  { key: 'name', header: 'Nome', sortable: true, primary: true, editable: true },
  { key: 'email', header: 'Email', sortable: true },
  { key: 'role', header: 'Ruolo' },
  { key: 'age', header: 'Età', align: 'end' },
];
const mountGrid = (o: { attrs?: string; props?: Record<string, unknown>; dir?: 'rtl' } = {}) =>
  mountTable({
    attrs: `interaction=grid selection=multiple ${o.attrs ?? ''}`,
    props: { columns: GRID_COLS, rows: ALL_USERS, totalRows: 12, pageSize: 25, ...(o.props ?? {}) },
    dir: o.dir,
  });
/** Active cell as "row:col" (row = data-key or "header"). */
function active(): string {
  const a = deepActiveElement() as HTMLElement | null;
  const c = a?.closest?.('[data-col]') as HTMLElement | null;
  if (!c) return `none(${a?.localName ?? 'null'})`;
  const tr = c.parentElement!;
  return `${tr.getAttribute('part')?.includes('header-row') ? 'header' : tr.getAttribute('data-key')}:${c.getAttribute('data-col')}`;
}
const tabStops = (el: Element) => $$(el, 'table [tabindex="0"]');
async function chord(mod: 'Control' | 'Shift', key: string) {
  await userEvent.keyboard(`{${mod}>}{${key}}{/${mod}}`);
}
async function focusCell(el: DT, row: string, col: string) {
  (row === 'header' ? th(el, col) : cell(el, row, col)).focus();
  await settle();
}

describe('prism-datatable · grid (AC-DATATABLE-09, APG Grid)', () => {
  beforeEach(() => useDesktop());
  afterEach(() => cleanupFixtures());

  it('DT-GRID-01 role=grid, aria-multiselectable (multiple), aria-readonly only without editable columns, aria-selected on the rows from `selected`', async () => {
    const el = await mountGrid({ props: { selected: ['u2'] } });
    const t = part(el, 'table');
    expect(t.getAttribute('role')).toBe('grid');
    expect(t.getAttribute('aria-multiselectable')).toBe('true');
    expect(t.hasAttribute('aria-readonly')).toBe(false);
    expect(rowEl(el, 'u2').getAttribute('aria-selected')).toBe('true');
    expect(rowEl(el, 'u1').getAttribute('aria-selected')).toBe('false');
    await setProps(el, { columns: GRID_COLS.map((c) => ({ ...c, editable: false })), selection: 'single' });
    expect(t.getAttribute('aria-readonly')).toBe('true');
    expect(t.hasAttribute('aria-multiselectable')).toBe(false);
    if (isChromium()) {
      expect((await axInfo(t)).role).toBe('grid');
      expect((await axInfo(cell(el, 'u1', 'email'))).role).toBe('gridcell');
    }
  });

  it('AC-DATATABLE-09a the grid is ONE Tab stop (roving tabindex): Tab enters on the active cell, Tab again leaves, Shift+Tab comes back to the same cell', async () => {
    const el = await mountGrid();
    expect(tabStops(el).length).toBe(1);
    for (const c of $$(el, 'table button, table input')) expect(c.getAttribute('tabindex'), c.outerHTML.slice(0, 80)).toBe('-1');
    const { before, after } = addSentinels(el);
    before.focus();
    await tab();
    expect(active()).toBe('u1:__select');
    await press('ArrowRight');
    await press('ArrowDown');
    expect(active()).toBe('u2:name');
    await tab();
    const a = deepActiveElement();
    expect(a === after || !part(el, 'table').contains(a as Node), 'Tab did not leave the grid').toBe(true);
    await tab(1, true);
    // back through the footer (pagination) if focusable, then into the grid
    for (let i = 0; i < 6 && !active().startsWith('u2'); i++) await tab(1, true);
    expect(active()).toBe('u2:name');
    expect(tabStops(el).length).toBe(1);
  });

  it('AC-DATATABLE-09b arrows, Home/End, Ctrl+Home/End, PageUp/PageDown (5 rows) move the active cell; header row reachable; edges clamp', async () => {
    const el = await mountGrid();
    await focusCell(el, 'u1', '__select');
    await press('ArrowRight');
    expect(active()).toBe('u1:name');
    await press('ArrowDown');
    expect(active()).toBe('u2:name');
    await press('ArrowLeft');
    await press('ArrowLeft');
    expect(active()).toBe('u2:__select');
    await press('ArrowUp');
    await press('ArrowUp');
    expect(active()).toBe('header:__select');
    await press('ArrowUp');
    expect(active()).toBe('header:__select');
    await press('End');
    expect(active()).toBe('header:age');
    await press('Home');
    expect(active()).toBe('header:__select');
    await chord('Control', 'End');
    expect(active()).toBe('u12:age');
    await press('ArrowDown');
    expect(active()).toBe('u12:age');
    await chord('Control', 'Home');
    expect(active()).toBe('header:__select');
    await focusCell(el, 'u1', 'email');
    await press('PageDown');
    expect(active()).toBe('u6:email');
    await press('PageDown');
    await press('PageDown');
    expect(active()).toBe('u12:email');
    await press('PageUp');
    expect(active()).toBe('u7:email');
    expect(tabStops(el).length).toBe(1);
    expect(tabStops(el)[0]).toBe(cell(el, 'u7', 'email'));
    expect(el.page, 'PageDown must not change `page`').toBe(1);
  });

  it('DT-GRID-02 RTL: ← and → are inverted', async () => {
    const el = await mountGrid({ dir: 'rtl' });
    await focusCell(el, 'u1', 'name');
    await press('ArrowLeft');
    expect(active()).toBe('u1:email');
    await press('ArrowRight');
    await press('ArrowRight');
    expect(active()).toBe('u1:__select');
  });

  it('DT-GRID-03 Enter on a sortable header cell requests the sort; Enter on a non-sortable header and F2 on a header do nothing', async () => {
    const el = await mountGrid();
    const h = hostEvents(el);
    await focusCell(el, 'header', 'name');
    await press('Enter');
    expect(h.prism()).toEqual([EV.sortChange]);
    expect(h.last(EV.sortChange)!.detail).toMatchObject({ column: 'name', sort: [{ column: 'name', direction: 'ascending' }] });
    h.clear();
    await press('F2');
    await focusCell(el, 'header', 'role');
    await press('Enter');
    expect(h.prism()).toEqual([]);
  });

  it('AC-DATATABLE-09c Enter starts editing, Enter commits: prism-cell-change {rowKey, columnKey, value, previousValue}; the cell keeps the old value until `rows` change; focus back on the cell', async () => {
    const el = await mountGrid();
    const snap = controlledSnapshot(el);
    const h = hostEvents(el);
    await focusCell(el, 'u1', 'name');
    await press('Enter');
    await settle();
    const input = cell(el, 'u1', 'name').querySelector('input')!;
    expect(input, 'no editor in the cell').toBeTruthy();
    expect(deepActiveElement()).toBe(input);
    expect(input.value).toBe('Zeno');
    await userEvent.fill(input, 'Zelda');
    await press('Enter');
    await settle();
    expect(h.prism()).toEqual([EV.cellChange]);
    const r = h.last(EV.cellChange)!;
    expectNotCancelable(r);
    expectEventContract(h.log);
    expect(r.detail).toEqual({ rowKey: 'u1', columnKey: 'name', value: 'Zelda', previousValue: 'Zeno' });
    expect(cell(el, 'u1', 'name').querySelector('input')).toBeNull();
    expect(cell(el, 'u1', 'name').textContent!.trim()).toBe('Zeno');
    expect(controlledSnapshot(el)).toEqual(snap);
    expect(active()).toBe('u1:name');
    await setProps(el, { rows: ALL_USERS.map((u) => (u.id === 'u1' ? { ...u, name: 'Zelda' } : u)) });
    expect(cell(el, 'u1', 'name').textContent!.trim()).toBe('Zelda');
  });

  it('AC-DATATABLE-09d F2 starts editing, Esc cancels without events and returns to navigation on the same cell; Enter with an unchanged value emits nothing', async () => {
    const el = await mountGrid();
    const h = hostEvents(el);
    await focusCell(el, 'u3', 'name');
    await press('F2');
    await settle();
    const input = cell(el, 'u3', 'name').querySelector('input')!;
    expect(input).toBeTruthy();
    await userEvent.fill(input, 'Qualcosa');
    await press('Escape');
    await settle();
    expect(h.prism()).toEqual([]);
    expect(cell(el, 'u3', 'name').querySelector('input')).toBeNull();
    expect(cell(el, 'u3', 'name').textContent!.trim()).toBe('Marco');
    expect(active()).toBe('u3:name');
    await press('ArrowDown');
    expect(active(), 'arrows work again after Esc').toBe('u4:name');
    await press('Enter');
    await settle();
    await press('Enter');
    await settle();
    expect(h.prism()).toEqual([]);
  });

  it('DT-GRID-04 Enter/F2 on a non-editable cell do not edit; with row-click Enter emits prism-action {action:"row", rowKey}; a click on a row too', async () => {
    const el = await mountGrid();
    const h = hostEvents(el);
    await focusCell(el, 'u2', 'email');
    await press('Enter');
    await press('F2');
    expect(cell(el, 'u2', 'email').querySelector('input')).toBeNull();
    expect(h.prism()).toEqual([]);
    el.rowClick = true;
    await settle();
    await focusCell(el, 'u2', 'email');
    await press('Enter');
    expect(h.prism()).toEqual([EV.action]);
    expect(h.last(EV.action)!.detail).toEqual({ action: 'row', rowKey: 'u2' });
    h.clear();
    await userEvent.click(cell(el, 'u5', 'role'));
    expect(h.prism()).toEqual([EV.action]);
    expect(h.last(EV.action)!.detail).toEqual({ action: 'row', rowKey: 'u5' });
  });

  it('DT-GRID-05 Space on a row selection cell emits prism-selection-change (reason "row"), NOT prism-change (DOC-16); on the header selection cell reason "all"; aria-selected follows `selected` only', async () => {
    const el = await mountGrid();
    const h = hostEvents(el);
    await focusCell(el, 'u4', '__select');
    await press(' ');
    expect(h.prism()).toEqual([EV.selectionChange]);
    expect(h.last(EV.selectionChange)!.detail).toEqual({ selected: ['u4'], previousSelected: [], allPagesSelected: false, reason: 'row' });
    expect(rowEl(el, 'u4').getAttribute('aria-selected')).toBe('false');
    expect(active(), 'Space must not move or scroll away').toBe('u4:__select');
    h.clear();
    await focusCell(el, 'header', '__select');
    await press(' ');
    expect(h.prism()).toEqual([EV.selectionChange]);
    expect(h.last(EV.selectionChange)!.detail.reason).toBe('all');
    expect(h.last(EV.selectionChange)!.detail.selected.length).toBe(12);
    expect(h.count(EV.change)).toBe(0);
  });

  it('DT-GRID-06 axe: grid with selection, sort and an editor open', async () => {
    const el = await mountGrid({ props: { selected: ['u1'], sort: [{ column: 'name', direction: 'ascending' }] } });
    await expectNoAxeViolations(el.parentElement!);
    await focusCell(el, 'u2', 'name');
    await press('Enter');
    await settle();
    await expectNoAxeViolations(el.parentElement!);
  });
});
