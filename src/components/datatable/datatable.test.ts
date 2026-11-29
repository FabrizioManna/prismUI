import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { userEvent, page as vpage } from 'vitest/browser';
import { html, render } from 'lit';
import './define.js';
import { expectNoAxeViolations } from '../../../test/qa/a11y.js';
import type { PrismDatatable, PrismColumn } from './prism-datatable.js';

type User = { id: string; name: string; email: string; role: string; city: string; age: number; status: string };
const ROWS: User[] = [
  { id: 'u1', name: 'Bianca', email: 'b@x.it', role: 'Admin', city: 'Roma', age: 31, status: 'Attivo' },
  { id: 'u2', name: 'Andrea', email: 'a@x.it', role: 'Editor', city: 'Milano', age: 42, status: 'Attivo' },
  { id: 'u3', name: 'Carla', email: 'c@x.it', role: 'Viewer', city: 'Napoli', age: 27, status: 'Sospeso' },
];
const COLS: PrismColumn<User>[] = [
  { key: 'name', header: 'Nome', sortable: true, primary: true },
  { key: 'email', header: 'Email', filter: 'text' },
  { key: 'role', header: 'Ruolo', filter: 'select', filterOptions: [{ value: 'Admin', label: 'Admin' }] },
];
const SIX: PrismColumn<User>[] = [
  ...COLS,
  { key: 'city', header: 'Città' },
  { key: 'age', header: 'Età', align: 'end' },
  { key: 'status', header: 'Stato' },
];

let host: HTMLDivElement;
async function mount(props: Partial<PrismDatatable<User>> = {}, width?: number) {
  host = document.createElement('div');
  if (width) host.style.inlineSize = `${width}px`;
  document.body.append(host);
  const el = document.createElement('prism-datatable') as unknown as PrismDatatable<User>;
  Object.assign(el, { caption: 'Utenti', columns: COLS, rows: ROWS, totalRows: 3, ...props });
  host.append(el);
  await el.updateComplete;
  await el.updateComplete;
  return el;
}
const q = <E extends Element = HTMLElement>(el: Element, sel: string) => el.shadowRoot!.querySelector<E>(sel);
const qa = <E extends Element = HTMLElement>(el: Element, sel: string) =>
  Array.from(el.shadowRoot!.querySelectorAll<E>(sel));
const shownNames = (el: Element) => qa(el, 'tbody tr[data-key]').map((r) => r.getAttribute('data-key'));
function record(el: Element, name: string) {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
}
const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statusText = () => document.querySelector('[data-prism-announcer="polite"]')?.textContent ?? '';

describe('prism-datatable (dev tests)', () => {
  beforeEach(async () => {
    await vpage.viewport(1280, 900);
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('AC-DATATABLE-01 semantic table with caption and th scope=col; aria-sort only on sortable columns', async () => {
    const el = await mount();
    expect(q(el, 'table caption')!.textContent!.trim()).toBe('Utenti');
    const ths = qa(el, 'thead tr[part="header-row"] th');
    expect(ths.every((t) => t.getAttribute('scope') === 'col')).toBe(true);
    expect(ths.map((t) => t.getAttribute('aria-sort'))).toEqual(['none', null, null]);
    expect(q(el, 'th button[part="sort-button"]')!.textContent).toContain('Nome');
    expect(q(el, 'table')!.getAttribute('role')).toBeNull();
  });

  it('AC-DATATABLE-02 click on a header proposes the sort and does not reorder; aria-sort follows `sort`', async () => {
    const el = await mount();
    const ev = record(el, 'prism-sort-change');
    await userEvent.click(q(el, '[part="sort-button"]')!);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.cancelable).toBe(false);
    expect(ev[0]!.detail).toEqual({
      sort: [{ column: 'name', direction: 'ascending' }],
      previousSort: [],
      column: 'name',
      query: { sort: [{ column: 'name', direction: 'ascending' }], filters: {}, search: '', page: 1, pageSize: 25 },
    });
    await el.updateComplete;
    expect(shownNames(el)).toEqual(['u1', 'u2', 'u3']);
    expect(q(el, 'th[data-col="name"]')!.getAttribute('aria-sort')).toBe('none');
    el.sort = [{ column: 'name', direction: 'ascending' }];
    await el.updateComplete;
    expect(q(el, 'th[data-col="name"]')!.getAttribute('aria-sort')).toBe('ascending');
  });

  it('AC-DATATABLE-03 Enter cycles ascending → descending; tri-state then proposes none; Shift adds with multi-sort', async () => {
    const el = await mount({ sort: [{ column: 'name', direction: 'ascending' }] });
    const ev = record(el, 'prism-sort-change');
    q(el, '[part="sort-button"]')!.focus();
    await userEvent.keyboard('{Enter}');
    expect(ev[0]!.detail.sort).toEqual([{ column: 'name', direction: 'descending' }]);
    el.sort = [{ column: 'name', direction: 'descending' }];
    el.sortCycle = 'tri-state';
    await el.updateComplete;
    await userEvent.keyboard('{Enter}');
    expect(ev[1]!.detail.sort).toEqual([]);
    el.sortCycle = 'two-state';
    await el.updateComplete;
    await userEvent.keyboard('{Enter}');
    expect(ev[2]!.detail.sort).toEqual([{ column: 'name', direction: 'ascending' }]);
    el.columns = COLS.map((c) => ({ ...c, sortable: true }));
    el.multiSort = true;
    await el.updateComplete;
    await userEvent.keyboard('{Shift>}');
    await userEvent.click(q(el, 'th[data-col="email"] button')!);
    await userEvent.keyboard('{/Shift}');
    expect(ev[3]!.detail.sort).toEqual([
      { column: 'name', direction: 'descending' },
      { column: 'email', direction: 'ascending' },
    ]);
  });

  it('AC-DATATABLE-04 a sort change from the owner is announced once', async () => {
    const el = await mount();
    el.sort = [{ column: 'name', direction: 'ascending' }];
    await el.updateComplete;
    await tick(60);
    expect(statusText()).toBe('Sorted by Nome, ascending.');
    el.rows = [...ROWS];
    await el.updateComplete;
    await tick(60);
    expect(statusText()).toBe('Sorted by Nome, ascending.');
  });

  it('AC-DATATABLE-05 typing in the search and in a text filter emits prism-filter-change after the debounce, rows unchanged', async () => {
    const el = await mount({ globalSearch: true });
    const ev = record(el, 'prism-filter-change');
    await userEvent.type(q(el, '[part="search"]')!, 'and');
    expect(ev).toHaveLength(0);
    await tick(400);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.detail).toMatchObject({
      search: 'and',
      previousSearch: '',
      filters: {},
      query: { search: 'and', page: 1 },
    });
    expect(ev[0]!.detail.column).toBeUndefined();
    expect(shownNames(el)).toEqual(['u1', 'u2', 'u3']);
    const f = q<HTMLInputElement>(el, 'input[aria-label="Filter Email"]')!;
    await userEvent.type(f, 'x.it{Enter}');
    expect(ev).toHaveLength(2);
    expect(ev[1]!.detail).toMatchObject({ filters: { email: 'x.it' }, column: 'email', query: { page: 1 } });
    const sel = q<HTMLSelectElement>(el, 'select[aria-label="Filter Ruolo"]')!;
    await userEvent.selectOptions(sel, 'Admin');
    expect(ev[2]!.detail.filters).toEqual({ role: 'Admin' });
    await el.updateComplete;
    expect(sel.value, 'select returns to `filters`').toBe('');
  });

  it('AC-DATATABLE-05b empty with active filters: "No results" + "Clear filters" proposes empty filters', async () => {
    const el = await mount({ rows: [], totalRows: 0, filters: { email: 'zzz' } });
    expect(q(el, '[part="empty"]')!.textContent).toContain('No results for the active filters');
    const ev = record(el, 'prism-filter-change');
    await userEvent.click(el.shadowRoot!.querySelector<HTMLElement>('[data-focus="clear-filters"]')!);
    expect(ev[0]!.detail).toMatchObject({ filters: {}, search: '', previousFilters: { email: 'zzz' } });
    el.filters = {};
    await el.updateComplete;
    expect(q(el, '[part="empty"]')!.textContent).toContain('No data');
  });

  it('AC-DATATABLE-06/07 footer pagination re-emits page and page-size requests with the query; content unchanged; focus kept', async () => {
    const el = await mount({ totalRows: 60, pageSize: 25, pageSizes: [25, 50] });
    const pages = record(el, 'prism-page-change');
    const sizes = record(el, 'prism-page-size-change');
    const pag = q(el, 'prism-pagination')!;
    const next = pag.shadowRoot!.querySelector<HTMLElement>('[part~="next"]')!;
    await userEvent.click(next);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.detail).toEqual({
      page: 2,
      previousPage: 1,
      query: { sort: [], filters: {}, search: '', page: 2, pageSize: 25 },
    });
    expect(pages[0]!.target).toBe(el);
    expect(shownNames(el)).toEqual(['u1', 'u2', 'u3']);
    el.page = 2;
    await el.updateComplete;
    await (pag as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(pag.shadowRoot!.activeElement?.getAttribute('data-key')).toBe('next');
    expect(q(el, '.range')!.textContent).toBe('26–28 of 60');
    pag.dispatchEvent(
      new CustomEvent('prism-page-size-change', {
        detail: { pageSize: 50, previousPageSize: 25, page: 1 },
        bubbles: true,
        composed: true,
      }),
    );
    expect(sizes).toHaveLength(1);
    expect(sizes[0]!.detail).toEqual({
      pageSize: 50,
      previousPageSize: 25,
      page: 1,
      query: { sort: [], filters: {}, search: '', page: 1, pageSize: 50 },
    });
  });

  it('AC-DATATABLE-08 row checkbox proposes the selection, does not check itself; select-all mixed from `selected`; range; bulk bar', async () => {
    const el = await mount({ selection: 'multiple', totalRows: 30 });
    const ev = record(el, 'prism-selection-change');
    const boxes = () => qa<HTMLInputElement>(el, 'tbody input[type="checkbox"]');
    expect(boxes()[0]!.getAttribute('aria-label')).toBe('Select Bianca');
    await userEvent.click(boxes()[0]!);
    expect(ev[0]!.detail).toEqual({ selected: ['u1'], previousSelected: [], allPagesSelected: false, reason: 'row' });
    await el.updateComplete;
    expect(boxes()[0]!.checked).toBe(false);
    el.selected = ['u1'];
    await el.updateComplete;
    expect(boxes()[0]!.checked).toBe(true);
    const all = q<HTMLInputElement>(el, 'thead input[type="checkbox"]')!;
    expect(all.indeterminate).toBe(true);
    expect(all.getAttribute('aria-label')).toBe('Select all visible rows');
    await userEvent.keyboard('{Shift>}');
    await userEvent.click(boxes()[2]!);
    await userEvent.keyboard('{/Shift}');
    expect(ev[1]!.detail).toMatchObject({ selected: ['u1', 'u2', 'u3'], reason: 'range' });
    await userEvent.click(all);
    expect(ev[2]!.detail).toMatchObject({ selected: ['u1', 'u2', 'u3'], reason: 'all' });
    expect(q(el, '[part="bulk-bar"]')!.textContent).toContain('1 selected');
    el.selected = ['u1', 'u2', 'u3'];
    await el.updateComplete;
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    await userEvent.click(el.shadowRoot!.querySelector<HTMLElement>('[data-focus="select-all-pages"]')!);
    expect(ev[3]!.detail).toMatchObject({ selected: ['u1', 'u2', 'u3'], allPagesSelected: true, reason: 'all' });
    await userEvent.click(el.shadowRoot!.querySelector<HTMLElement>('[data-focus="clear-selection"]')!);
    expect(ev[4]!.detail).toEqual({
      selected: [],
      previousSelected: ['u1', 'u2', 'u3'],
      allPagesSelected: false,
      reason: 'clear',
    });
  });

  it('AC-DATATABLE-09 grid: one Tab stop, arrows move the active cell, Enter edits, Enter commits, Esc cancels', async () => {
    const before = document.createElement('button');
    before.textContent = 'before';
    document.body.append(before);
    const el = await mount({ interaction: 'grid', columns: [{ ...COLS[0]!, editable: true }, COLS[1]!] });
    const after = document.createElement('button');
    after.textContent = 'after';
    document.body.append(after);
    const table = q(el, 'table')!;
    expect(table.getAttribute('role')).toBe('grid');
    expect(qa(el, '[tabindex="0"]')).toHaveLength(1);
    before.focus();
    await userEvent.tab();
    const active = () => el.shadowRoot!.activeElement as HTMLElement;
    expect(active().dataset['col']).toBe('name');
    expect(active().parentElement!.getAttribute('data-key')).toBe('u1');
    await userEvent.keyboard('{ArrowRight}');
    expect(active().dataset['col']).toBe('email');
    await userEvent.keyboard('{ArrowDown}');
    expect(active().parentElement!.getAttribute('data-key')).toBe('u2');
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(active().getAttribute('part')).toBe('header-cell');
    await userEvent.keyboard('{Control>}{End}{/Control}');
    expect(active().parentElement!.getAttribute('data-key')).toBe('u3');
    await userEvent.keyboard('{Home}');
    const cells = record(el, 'prism-cell-change');
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    const input = q<HTMLInputElement>(el, 'input.edit')!;
    expect(input).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(cells).toHaveLength(0);
    expect(q(el, 'input.edit')).toBeNull();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await userEvent.fill(q<HTMLInputElement>(el, 'input.edit')!, 'Carlotta');
    await userEvent.keyboard('{Enter}');
    expect(cells[0]!.detail).toEqual({ rowKey: 'u3', columnKey: 'name', value: 'Carlotta', previousValue: 'Carla' });
    await el.updateComplete;
    expect(q(el, 'tr[data-key="u3"] td[data-col="name"]')!.textContent!.trim(), 'shows `rows`, not the edit').toBe(
      'Carla',
    );
    await userEvent.tab();
    // Tab leaves the grid (next stop: the footer pagination, outside the table)
    const now = el.shadowRoot!.activeElement;
    expect(now === null || !table.contains(now)).toBe(true);
    after.remove();
  });

  it('AC-DATATABLE-09b row-click: click (not on a control) and Enter on the row emit prism-action { action: "row", rowKey }', async () => {
    const el = await mount({ rowClick: true, selection: 'multiple' });
    const ev = record(el, 'prism-action');
    await userEvent.click(q(el, 'tr[data-key="u2"] td[data-col="email"]')!);
    expect(ev[0]!.detail).toEqual({ action: 'row', rowKey: 'u2' });
    await userEvent.click(q(el, 'tr[data-key="u2"] input')!);
    expect(ev).toHaveLength(1);
    q(el, 'tr[data-key="u3"]')!.focus();
    await userEvent.keyboard('{Enter}');
    expect(ev[1]!.detail).toEqual({ action: 'row', rowKey: 'u3' });
  });

  it('AC-DATATABLE-10 loading → aria-busy + SR text; error → message and Retry emits prism-retry', async () => {
    const el = await mount({ loading: true });
    expect(q(el, 'table')!.getAttribute('aria-busy')).toBe('true');
    expect(q(el, '[part="loading"]')!.textContent).toBe('Loading…');
    el.loading = false;
    el.errorText = 'Server non raggiungibile';
    await el.updateComplete;
    expect(q(el, '[part="error"]')!.textContent).toContain('Server non raggiungibile');
    const ev = record(el, 'prism-retry');
    await userEvent.click(el.shadowRoot!.querySelector<HTMLElement>('[data-focus="retry"]')!);
    expect(ev).toHaveLength(1);
  });

  it('AC-DATATABLE-11 360px container: auto → cards (6 columns + primary) with visible labels; 3 columns → focusable named scroller', async () => {
    const el = await mount({ responsive: 'auto', columns: SIX }, 360);
    expect(q(el, 'table')).toBeNull();
    const cards = qa(el, '[part="card"]');
    expect(cards).toHaveLength(3);
    expect(q(el, '[part="card-list"]')!.getAttribute('aria-label')).toBe('Utenti');
    expect(cards[0]!.querySelector('[part="card-title"]')!.textContent!.trim()).toBe('Bianca');
    expect(Array.from(cards[0]!.querySelectorAll('dt')).map((d) => d.textContent)).toEqual([
      'Email',
      'Ruolo',
      'Città',
      'Età',
      'Stato',
    ]);
    document.body.replaceChildren();
    const narrow = await mount({ responsive: 'auto', columns: COLS.map((c) => ({ ...c, minWidth: '200px' })) }, 360);
    await new Promise((r) => requestAnimationFrame(r));
    await narrow.updateComplete;
    expect(q(narrow, 'table')).not.toBeNull();
    const sc = q(narrow, '[part="scroller"]')!;
    expect(sc.scrollWidth).toBeGreaterThan(sc.clientWidth);
    expect(sc.getAttribute('tabindex')).toBe('0');
    expect(sc.getAttribute('role')).toBe('region');
    expect(sc.getAttribute('aria-label')).toBe('Utenti');
  });

  it('AC-DATATABLE-12 cards: "Sort by" emits prism-sort-change; checkboxes ≥ 44×44 on touch-size targets', async () => {
    const el = await mount({ responsive: 'cards', columns: SIX, selection: 'multiple' }, 360);
    const ev = record(el, 'prism-sort-change');
    const select = q(el, '[part="sort-select"]')!;
    select.dispatchEvent(
      new CustomEvent('prism-change', { detail: { value: 'name:descending' }, bubbles: true, composed: true }),
    );
    expect(ev[0]!.detail).toMatchObject({ sort: [{ column: 'name', direction: 'descending' }], column: 'name' });
    const min = parseFloat(getComputedStyle(el).getPropertyValue('--prism-target-min'));
    for (const hit of qa(el, '[part="card"] .hit')) {
      const r = hit.getBoundingClientRect();
      expect(r.width).toBeGreaterThanOrEqual(min - 0.5);
      expect(r.height).toBeGreaterThanOrEqual(min - 0.5);
    }
  });

  it('AC-DATATABLE-12b cards: Filters button asks to open; the sheet follows filters-open; its close is re-emitted', async () => {
    const el = await mount({ responsive: 'cards', columns: SIX }, 360);
    const open = record(el, 'prism-open-request');
    const close = record(el, 'prism-close-request');
    await userEvent.click(q(el, '[part="filters-button"]')!);
    expect(open[0]!.detail.reason).toBe('trigger');
    const modal = q(el, 'prism-modal') as HTMLElement & { open: boolean };
    expect(modal.open).toBe(false);
    el.filtersOpen = true;
    await el.updateComplete;
    expect(modal.open).toBe(true);
    modal.dispatchEvent(
      new CustomEvent('prism-close-request', {
        detail: { reason: 'escape' },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    expect(close).toHaveLength(1);
    expect(close[0]!.target).toBe(el);
    expect(close[0]!.detail.reason).toBe('escape');
  });

  it('AC-DATATABLE-13 at 320px the page has no horizontal scroll (only the table scroller)', async () => {
    await vpage.viewport(320, 640);
    const el = await mount({ columns: SIX });
    await new Promise((r) => requestAnimationFrame(r));
    await el.updateComplete;
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    expect(q(el, '[part="scroller"]')!.scrollWidth).toBeGreaterThan(q(el, '[part="scroller"]')!.clientWidth);
  });

  it('responsive="priority" hides high-priority columns below the threshold; the row toggle shows them', async () => {
    const cols = SIX.map((c, i) => ({ ...c, priority: i < 2 ? 1 : 3 }));
    const el = await mount({ responsive: 'priority', columns: cols }, 360);
    const shown = qa(el, 'thead th').map((t) => t.dataset['col']);
    expect(shown).toContain('name');
    expect(shown).not.toContain('status');
    const toggle = q(el, 'tr[data-key="u1"] [part="row-actions"]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(toggle);
    await el.updateComplete;
    expect(q(el, 'tr[data-details="u1"]')!.textContent).toContain('Sospeso'.length ? 'Stato' : '');
  });

  it('AC-DATATABLE-CTRL shows exactly the received rows in order; no property changes by itself', async () => {
    const el = await mount({ selection: 'multiple', globalSearch: true, totalRows: 60 });
    const snapshot = () => JSON.stringify([el.rows, el.sort, el.filters, el.search, el.page, el.pageSize, el.selected]);
    const s0 = snapshot();
    await userEvent.click(q(el, '[part="sort-button"]')!);
    await userEvent.click(qa(el, 'tbody input')[1]!);
    await userEvent.type(q(el, '[part="search"]')!, 'x{Enter}');
    await userEvent.click(q(el, 'prism-pagination')!.shadowRoot!.querySelector<HTMLElement>('[part~="next"]')!);
    await el.updateComplete;
    expect(snapshot()).toBe(s0);
    el.rows = [ROWS[2]!, ROWS[0]!];
    await el.updateComplete;
    expect(shownNames(el)).toEqual(['u3', 'u1']);
  });

  it('renders cells through column.render inside the single shadow root', async () => {
    const el = await mount({
      columns: [{ key: 'name', header: 'Nome', render: (r: User) => html`<strong>${r.name}!</strong>` }],
    });
    expect(q(el, 'tr[data-key="u1"] strong')!.textContent).toBe('Bianca!');
    render(html``, document.createElement('div'));
  });

  for (const theme of ['light', 'dark'])
    it(`axe wcag22aa: table, grid and cards (${theme})`, async () => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      try {
        const t = await mount({
          selection: 'multiple',
          globalSearch: true,
          totalRows: 60,
          selected: ['u1'],
          sort: [{ column: 'name', direction: 'ascending' }],
        });
        await expectNoAxeViolations(host);
        t.interaction = 'grid';
        await t.updateComplete;
        await expectNoAxeViolations(host);
        document.body.replaceChildren();
        await mount({ responsive: 'cards', columns: SIX, selection: 'multiple' }, 360);
        await expectNoAxeViolations(host);
        document.body.replaceChildren();
        await mount({ rows: [], totalRows: 0, filters: { email: 'z' } });
        await expectNoAxeViolations(host);
      } finally {
        document.documentElement.classList.remove('dark');
      }
    });
});
