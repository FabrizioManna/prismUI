/**
 * QA tests — prism-datatable, table mode (ux-spec v0.5 §3.1, architecture.md §6.10, src/core/events.ts @4cf3b7c).
 * P0 the component never sorts, filters or pages: DOM rows == `rows` (order and content) whatever the interaction.
 * P1 controlled: no property changes by itself; no events on property changes; exact event details and coherent query.
 * P2 AC-DATATABLE-01..08, 10 here; AC-DATATABLE-09 in prism-datatable.grid.test.ts; AC-DATATABLE-11, AC-DATATABLE-12 and
 *    AC-DATATABLE-13 in prism-datatable.responsive.test.ts; AC-DATATABLE-14 (automated part) in prism-datatable.contrast.test.ts.
 *    AC-DATATABLE-CTRL (controlled, no state of its own) = the DT-P0-* and DT-P1-* tests below.
 *    P3 a11y of the table mode (axe, names, aria-rowcount, live region).
 * Events are recorded with a bubble listener ON THE HOST (test/qa/datatable.ts hostEvents): the inner pagination/select
 * events are stopped inside the shadow root and re-emitted, a document capture recorder would see both.
 * API names (FE, 4cf3b7c): `column` in PrismSort (spec AC-02: `key`, DOC-14), `search` (spec: `query`, DOC-15),
 * `page-sizes`; Space on a grid selection cell emits prism-selection-change (spec table: prism-change, DOC-16).
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define';
import {
  cleanupFixtures,
  settle,
  setProps,
  part,
  partMaybe,
  parts,
  $$,
  $maybe,
  wait,
  recordEvents,
  EV,
  axInfo,
  isChromium,
  baselineSuite,
  press,
  deepActiveElement,
  useDesktop,
  expectNotCancelable,
  expectEventContract,
  expectNoAxeViolations,
  liveRegionText,
  waitForAnnouncement,
} from '../../../test/qa/index';
import {
  ALL_USERS,
  PAGE1,
  COLS_BASIC,
  COLS_NOFILTER,
  mountTable,
  shownKeys,
  shownTexts,
  th,
  sortButton,
  rowEl,
  rowCheck,
  headerCheck,
  pagination,
  pagButton,
  hostEvents,
  controlledSnapshot,
  type DT,
} from '../../../test/qa/datatable';
import { PrismAnnouncer } from '../../core/a11y/announcer';

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] } as Parameters<typeof vi.useFakeTimers>[0];
const keysOf = (rows: { id: string }[]) => rows.map((r) => r.id);
const filterInput = (el: Element, col: string, sel = 'input, select') => {
  const idx = (el as DT).columns.filter((c: any) => !c.hidden).findIndex((c: any) => c.key === col);
  const offset = (el as DT).selection === 'none' ? 0 : 1;
  return $$<HTMLElement>(el, 'tr[part~="filter-row"] > td')[idx + offset]!.querySelector<HTMLInputElement>(sel)!;
};
/** Changes the rows-per-page of the inner pagination with the keyboard (one option down). */
async function nextPageSize(el: Element) {
  const sel = part(pagination(el), 'page-size');
  part(sel, 'combobox').focus();
  await press('ArrowDown');
  await settle();
  await press('ArrowDown');
  await press('Enter');
  await settle();
}
function expectOnly(h: ReturnType<typeof hostEvents>, type: string) {
  expect(h.prism(), `prism-* events that reached the host: ${h.prism().join(', ')}`).toEqual([type]);
  const r = h.last(type)!;
  expectNotCancelable(r);
  expectEventContract(h.log);
  return r.detail;
}

baselineSuite({
  tag: 'prism-datatable',
  id: 'DATATABLE',
  focusable: true,
  render: () => mountTable({ attrs: 'global-search selection=multiple' }),
  touchTargets: (h) => $$(h, 'label.hit, [part~="sort-button"], [part~="search"], .filter'),
});

describe('prism-datatable · P0 never sorts, filters or pages', () => {
  beforeEach(() => useDesktop());
  afterEach(() => {
    vi.useRealTimers();
    cleanupFixtures();
  });

  it('DT-P0-01 sort, search, text/select/range filters, next page and rows-per-page: DOM rows stay exactly `rows` (order and text), no owner', async () => {
    // 12 unsorted rows while page-size is 10: no self-pagination either
    const el = await mountTable({ attrs: 'global-search selection=multiple', props: { rows: ALL_USERS, totalRows: 30, pageSize: 10 } });
    const keys0 = shownKeys(el);
    const texts0 = shownTexts(el);
    expect(keys0).toEqual(keysOf(ALL_USERS));
    const same = async (step: string) => {
      await settle();
      expect(shownKeys(el), `${step}: row order changed`).toEqual(keys0);
      expect(shownTexts(el), `${step}: row content changed`).toEqual(texts0);
      expect(el.rows).toBe(ALL_USERS);
    };
    await userEvent.click(sortButton(el, 'name'));
    await same('sort Nome');
    await userEvent.click(sortButton(el, 'age'));
    await same('sort Età');
    await userEvent.fill(part<HTMLInputElement>(el, 'search'), 'an');
    await press('Enter');
    await same('search "an" + Enter');
    await userEvent.fill(filterInput(el, 'email'), 'zeno');
    await press('Enter');
    await same('text filter Email');
    await userEvent.selectOptions(filterInput(el, 'role', 'select'), 'Admin');
    await same('select filter Ruolo');
    await userEvent.fill(filterInput(el, 'age', 'input[data-focus="filter:age:min"]'), '30');
    await press('Enter');
    await same('range filter Età min');
    await userEvent.click(pagButton(el, 'Pagina successiva')!);
    await same('next page');
    await nextPageSize(el);
    await same('rows per page');
    await wait(700); // debounce (300) + results announcement (500)
    await same('after the timers');
  });

  it('DT-P0-02 the owner sets sort, filters, search, page and page-size but NOT rows: DOM rows stay `rows` (the state is only drawn)', async () => {
    const el = await mountTable({ attrs: 'global-search', props: { rows: ALL_USERS, totalRows: 30, pageSize: 10 } });
    const keys0 = shownKeys(el);
    await setProps(el, { sort: [{ column: 'name', direction: 'ascending' }] });
    expect(shownKeys(el)).toEqual(keys0);
    expect(th(el, 'name').getAttribute('aria-sort')).toBe('ascending');
    await setProps(el, { sort: { column: 'age', direction: 'descending' }, filters: { role: 'Admin', age: { min: 40 } }, search: 'zz' });
    expect(shownKeys(el)).toEqual(keys0);
    expect(part<HTMLInputElement>(el, 'search').value).toBe('zz');
    expect(filterInput(el, 'role', 'select').value).toBe('Admin');
    await setProps(el, { page: 3, pageSize: 25 });
    expect(shownKeys(el), 'page 3 / 25 per page must not slice `rows`').toEqual(keys0);
    await setProps(el, { rows: [...ALL_USERS].reverse() });
    expect(shownKeys(el), 'new `rows` are shown as received').toEqual(keysOf([...ALL_USERS].reverse()));
  });

  it('DT-P0-03 with a consumer that applies every request to its own state and its own (reversed) rows, the DOM shows exactly what it sets', async () => {
    const el = await mountTable({ attrs: 'global-search' });
    const theirs = [PAGE1[3]!, PAGE1[0]!];
    el.addEventListener(EV.sortChange, (e) => {
      const d = (e as CustomEvent).detail;
      Object.assign(el, { sort: d.query.sort, rows: theirs });
    });
    await userEvent.click(sortButton(el, 'name'));
    await settle();
    expect(shownKeys(el)).toEqual(keysOf(theirs));
    expect(th(el, 'name').getAttribute('aria-sort')).toBe('ascending');
  });
});

describe('prism-datatable · P1 controlled requests (exact detail, coherent query)', () => {
  beforeEach(() => useDesktop());
  afterEach(() => {
    vi.useRealTimers();
    cleanupFixtures();
  });

  it('DT-P1-01 setting every controlled property emits no event (host and document)', async () => {
    const el = await mountTable({ attrs: 'global-search selection=multiple' });
    const h = hostEvents(el);
    const rec = recordEvents();
    await setProps(el, {
      sort: [{ column: 'email', direction: 'descending' }],
      filters: { role: 'Editor' },
      search: 'x',
      page: 2,
      pageSize: 10,
      selected: ['u1', 'u2'],
      allPagesSelected: true,
      rows: ALL_USERS.slice(5, 10),
      totalRows: 40,
      filtersOpen: true,
      loading: true,
    });
    await setProps(el, { loading: false, errorText: 'Errore', allPagesSelected: false });
    await setProps(el, { errorText: '' });
    await wait(900);
    expect(h.prism()).toEqual([]);
    expect(rec.log.filter((r) => r.type.startsWith('prism-')).map((r) => r.type)).toEqual([]);
    rec.stop();
  });

  it('DT-P1-02 (AC-DATATABLE-02) click on "Nome" with no sort: prism-sort-change {sort:[{column:"name",direction:"ascending"}], previousSort:[], column:"name", query}; nothing changes until the owner sets `sort`', async () => {
    const el = await mountTable({ props: { page: 2, filters: { role: 'Admin' } } });
    const snap = controlledSnapshot(el);
    const h = hostEvents(el);
    await userEvent.click(sortButton(el, 'name'));
    await settle();
    const d = expectOnly(h, EV.sortChange);
    const sort = [{ column: 'name', direction: 'ascending' }];
    expect(d).toEqual({ sort, previousSort: [], column: 'name', query: { sort, filters: { role: 'Admin' }, search: '', page: 2, pageSize: 5 } });
    expect(controlledSnapshot(el)).toEqual(snap);
    expect(th(el, 'name').getAttribute('aria-sort')).toBe('none');
    expect(sortButton(el, 'name').querySelector('[part~="sort-icon"]')!.getAttribute('data-direction')).toBe('none');
    await setProps(el, { sort });
    expect(th(el, 'name').getAttribute('aria-sort')).toBe('ascending');
    expect(sortButton(el, 'name').querySelector('[part~="sort-icon"]')!.getAttribute('data-direction')).toBe('ascending');
  });

  it('DT-P1-03 (AC-DATATABLE-03) Enter on "Nome" ascending proposes descending; two-state: descending → ascending; tri-state: descending → none (sort: [])', async () => {
    const el = await mountTable({ props: { sort: [{ column: 'name', direction: 'ascending' }] } });
    const h = hostEvents(el);
    sortButton(el, 'name').focus();
    await press('Enter');
    expect(expectOnly(h, EV.sortChange).sort).toEqual([{ column: 'name', direction: 'descending' }]);
    h.clear();
    await setProps(el, { sort: [{ column: 'name', direction: 'descending' }] });
    await press(' ');
    expect(expectOnly(h, EV.sortChange).sort).toEqual([{ column: 'name', direction: 'ascending' }]);
    h.clear();
    el.sortCycle = 'tri-state';
    await settle();
    sortButton(el, 'name').focus();
    await press('Enter');
    const d = expectOnly(h, EV.sortChange);
    expect(d.sort).toEqual([]);
    expect(d.previousSort).toEqual([{ column: 'name', direction: 'descending' }]);
    expect(d.query.sort).toEqual([]);
  });

  it('DT-P1-04 `sort` accepts a single object and the `key` alias of the spec ({key, direction}); events always use `column`', async () => {
    const el = await mountTable({ props: { sort: { key: 'email', direction: 'descending' } } });
    expect(th(el, 'email').getAttribute('aria-sort')).toBe('descending');
    const h = hostEvents(el);
    await userEvent.click(sortButton(el, 'email'));
    const d = expectOnly(h, EV.sortChange);
    expect(d.previousSort).toEqual([{ column: 'email', direction: 'descending' }]);
    expect(d.sort).toEqual([{ column: 'email', direction: 'ascending' }]);
  });

  it('DT-P1-05 multi-sort: Shift+click and Shift+Enter add the column to the proposed sort; plain click replaces it', async () => {
    const el = await mountTable({ attrs: 'multi-sort', props: { sort: [{ column: 'name', direction: 'ascending' }] } });
    const h = hostEvents(el);
    await userEvent.keyboard('{Shift>}');
    await userEvent.click(sortButton(el, 'email'));
    await userEvent.keyboard('{/Shift}');
    expect(expectOnly(h, EV.sortChange).sort).toEqual([
      { column: 'name', direction: 'ascending' },
      { column: 'email', direction: 'ascending' },
    ]);
    h.clear();
    sortButton(el, 'age').focus();
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(expectOnly(h, EV.sortChange).sort).toEqual([
      { column: 'name', direction: 'ascending' },
      { column: 'age', direction: 'ascending' },
    ]);
    h.clear();
    await userEvent.click(sortButton(el, 'email'));
    expect(expectOnly(h, EV.sortChange).sort).toEqual([{ column: 'email', direction: 'ascending' }]);
  });

  it('DT-P1-06 (AC-DATATABLE-05) search: prism-filter-change only after 300 ms {filters, search, previousFilters, previousSearch, query.page:1}, no `column`; Enter commits at once', async () => {
    const el = await mountTable({ attrs: 'global-search', props: { page: 3, filters: { role: 'Admin' }, sort: [{ column: 'age', direction: 'descending' }] } });
    const keys0 = shownKeys(el);
    const snap = controlledSnapshot(el);
    const h = hostEvents(el);
    vi.useFakeTimers(FAKE);
    await userEvent.fill(part<HTMLInputElement>(el, 'search'), 'bea');
    vi.advanceTimersByTime(299);
    expect(h.prism(), 'emitted before the 300 ms debounce').toEqual([]);
    vi.advanceTimersByTime(1);
    vi.useRealTimers();
    const d = expectOnly(h, EV.filterChange);
    expect(d).toEqual({
      filters: { role: 'Admin' },
      search: 'bea',
      previousFilters: { role: 'Admin' },
      previousSearch: '',
      query: { sort: [{ column: 'age', direction: 'descending' }], filters: { role: 'Admin' }, search: 'bea', page: 1, pageSize: 5 },
    });
    await settle();
    expect(shownKeys(el)).toEqual(keys0);
    expect(controlledSnapshot(el)).toEqual(snap);
    h.clear();
    await userEvent.fill(part<HTMLInputElement>(el, 'search'), 'luca');
    await press('Enter');
    expect(expectOnly(h, EV.filterChange).search).toBe('luca');
    await wait(400);
    expect(h.count(EV.filterChange), 'Enter + debounce must not emit twice').toBe(1);
  });

  it('DT-P1-07 text filter (Email): debounce 300 ms or Enter; detail {filters:{email}, column:"email", query.page:1}', async () => {
    const el = await mountTable({ props: { page: 2 } });
    const h = hostEvents(el);
    vi.useFakeTimers(FAKE);
    await userEvent.fill(filterInput(el, 'email'), 'anna');
    vi.advanceTimersByTime(250);
    expect(h.prism()).toEqual([]);
    vi.advanceTimersByTime(60);
    vi.useRealTimers();
    const d = expectOnly(h, EV.filterChange);
    expect(d).toEqual({
      filters: { email: 'anna' },
      search: '',
      previousFilters: {},
      previousSearch: '',
      column: 'email',
      query: { sort: [], filters: { email: 'anna' }, search: '', page: 1, pageSize: 5 },
    });
    expect(el.filters).toEqual({});
    expect(el.page).toBe(2);
  });

  it('DT-P1-08 select filter (Ruolo) fires on change; the select goes back to the value in `filters` until the owner applies it', async () => {
    const el = await mountTable();
    const h = hostEvents(el);
    const sel = filterInput(el, 'role', 'select') as unknown as HTMLSelectElement;
    await userEvent.selectOptions(sel, 'Admin');
    await settle();
    const d = expectOnly(h, EV.filterChange);
    expect(d.filters).toEqual({ role: 'Admin' });
    expect(d.column).toBe('role');
    expect(d.query.page).toBe(1);
    expect(sel.value, 'the select must show `filters` (controlled)').toBe('');
    await setProps(el, { filters: { role: 'Admin' } });
    expect(sel.value).toBe('Admin');
    h.clear();
    await userEvent.selectOptions(sel, '');
    const d2 = expectOnly(h, EV.filterChange);
    expect(d2.filters, 'an empty value is removed from the proposed filters').toEqual({});
    expect(d2.previousFilters).toEqual({ role: 'Admin' });
  });

  it('DT-P1-09 range filter (Età): min and max commit {min,max}; empty bound removed', async () => {
    const el = await mountTable();
    const h = hostEvents(el);
    await userEvent.fill(filterInput(el, 'age', 'input[data-focus="filter:age:min"]'), '30');
    await press('Enter');
    expect(expectOnly(h, EV.filterChange).filters).toEqual({ age: { min: 30 } });
    h.clear();
    await setProps(el, { filters: { age: { min: 30 } } });
    await userEvent.fill(filterInput(el, 'age', 'input[data-focus="filter:age:max"]'), '50');
    await press('Enter');
    const d = expectOnly(h, EV.filterChange);
    expect(d.filters).toEqual({ age: { min: 30, max: 50 } });
    expect(d.previousFilters).toEqual({ age: { min: 30 } });
  });

  it('DT-P1-10 date filter fires on change with the ISO value', async () => {
    const cols = [...COLS_NOFILTER, { key: 'joined', header: 'Iscritto il', filter: 'date' }];
    const el = await mountTable({ props: { columns: cols } });
    const h = hostEvents(el);
    await userEvent.fill(filterInput(el, 'joined'), '2026-11-29');
    await settle();
    const fc = h.of(EV.filterChange);
    expect(fc.length, h.prism().join(', ')).toBe(1);
    expect(fc[0]!.detail.filters).toEqual({ joined: '2026-11-29' });
    expect(fc[0]!.detail.column).toBe('joined');
  });

  it('DT-P1-11 (AC-DATATABLE-06) "Pagina successiva": prism-page-change {page:2, previousPage:1, query.page:2} once on the host (inner event stopped); content unchanged; focus stays on the button', async () => {
    const el = await mountTable({ props: { filters: { role: 'Admin' } } });
    const keys0 = shownKeys(el);
    const h = hostEvents(el);
    const next = pagButton(el, 'Pagina successiva')!;
    await userEvent.click(next);
    await settle();
    const d = expectOnly(h, EV.pageChange);
    expect(d).toEqual({ page: 2, previousPage: 1, query: { sort: [], filters: { role: 'Admin' }, search: '', page: 2, pageSize: 5 } });
    expect(el.page).toBe(1);
    expect(shownKeys(el)).toEqual(keys0);
    expect(deepActiveElement(), 'focus left the pagination control').toBe(next);
    expect(h.count('prism-navigate')).toBe(0);
  });

  it('DT-P1-12 (AC-DATATABLE-07) rows per page: prism-page-size-change {pageSize:25, previousPageSize:10, page:1, query:{page:1,pageSize:25}}; no prism-change leaks', async () => {
    const el = await mountTable({ props: { pageSize: 10, page: 2, totalRows: 40 } });
    const h = hostEvents(el);
    await nextPageSize(el);
    expect(h.of(EV.pageSizeChange).length).toBe(1);
    const d = h.last(EV.pageSizeChange)!.detail;
    expectNotCancelable(h.last(EV.pageSizeChange));
    expect(d).toEqual({ pageSize: 25, previousPageSize: 10, page: 1, query: { sort: [], filters: {}, search: '', page: 1, pageSize: 25 } });
    expect(el.pageSize).toBe(10);
    expect(el.page).toBe(2);
    expect(h.count(EV.change)).toBe(0);
  });

  it('DT-P1-13 (AC-DATATABLE-08) row checkbox: request {selected, previousSelected, allPagesSelected:false, reason:"row"}; the box stays unchecked until `selected` includes the row', async () => {
    const el = await mountTable({ attrs: 'selection=multiple', props: { selected: ['u1'] } });
    const h = hostEvents(el);
    const box = rowCheck(el, 'u3');
    await userEvent.click(box);
    await settle();
    expect(expectOnly(h, EV.selectionChange)).toEqual({ selected: ['u1', 'u3'], previousSelected: ['u1'], allPagesSelected: false, reason: 'row' });
    expect(box.checked).toBe(false);
    expect(rowEl(el, 'u3').classList.contains('selected')).toBe(false);
    expect(el.selected).toEqual(['u1']);
    await setProps(el, { selected: ['u1', 'u3'] });
    expect(box.checked).toBe(true);
    h.clear();
    await userEvent.click(box);
    expect(expectOnly(h, EV.selectionChange)).toMatchObject({ selected: ['u1'], previousSelected: ['u1', 'u3'], reason: 'row' });
    expect(box.checked, 'unchecking is a request too').toBe(true);
  });

  it('DT-P1-14 Shift+click proposes the range from the anchor (reason "range"); single selection proposes one key', async () => {
    const el = await mountTable({ attrs: 'selection=multiple' });
    const h = hostEvents(el);
    await userEvent.click(rowCheck(el, 'u2'));
    h.clear();
    await userEvent.keyboard('{Shift>}');
    await userEvent.click(rowCheck(el, 'u4'));
    await userEvent.keyboard('{/Shift}');
    const d = expectOnly(h, EV.selectionChange);
    expect(d.reason).toBe('range');
    expect([...d.selected].sort()).toEqual(['u2', 'u3', 'u4']);
    expect(d.previousSelected).toEqual([]);
    h.clear();
    el.selection = 'single';
    el.selected = ['u1'];
    await settle();
    await userEvent.click(rowCheck(el, 'u5'));
    expect(expectOnly(h, EV.selectionChange)).toMatchObject({ selected: ['u5'], previousSelected: ['u1'], reason: 'row' });
  });

  it('DT-P1-15 "Seleziona tutte le righe visibili": mixed when `selected` holds part of the visible rows; click proposes all (reason "all") and the box keeps the state from `selected`', async () => {
    const el = await mountTable({ attrs: 'selection=multiple', props: { selected: ['u2'] } });
    const all = headerCheck(el)!;
    expect(all.indeterminate).toBe(true);
    expect(all.checked).toBe(false);
    const h = hostEvents(el);
    await userEvent.click(all);
    await settle();
    const d = expectOnly(h, EV.selectionChange);
    expect(d.reason).toBe('all');
    expect([...d.selected].sort()).toEqual(keysOf(PAGE1).sort());
    expect(d.allPagesSelected).toBe(false);
    expect(all.indeterminate, 'still mixed until the owner applies').toBe(true);
    expect(all.checked).toBe(false);
    await setProps(el, { selected: keysOf(PAGE1) });
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    h.clear();
    await userEvent.click(all);
    expect(expectOnly(h, EV.selectionChange)).toMatchObject({ selected: [], reason: 'all' });
  });

  it('DT-P1-16 bulk bar: shown from `selected`; "Seleziona tutte le 12 righe" proposes allPagesSelected:true; "Deseleziona tutto" proposes [] (reason "clear")', async () => {
    const el = await mountTable({ attrs: 'selection=multiple' });
    expect(partMaybe(el, 'bulk-bar')).toBeNull();
    await setProps(el, { selected: keysOf(PAGE1) });
    const bar = part(el, 'bulk-bar');
    expect(bar.textContent).toMatch(/5/);
    const h = hostEvents(el);
    const allPages = Array.from(bar.querySelectorAll<HTMLButtonElement>('button')).find((b) => /12/.test(b.textContent ?? ''))!;
    expect(allPages, 'no "select all 12 rows" button').toBeTruthy();
    await userEvent.click(allPages);
    expect(expectOnly(h, EV.selectionChange)).toEqual({ selected: keysOf(PAGE1), previousSelected: keysOf(PAGE1), allPagesSelected: true, reason: 'all' });
    expect(el.allPagesSelected).toBe(false);
    h.clear();
    const clear = Array.from(bar.querySelectorAll<HTMLButtonElement>('button')).find((b) => /Deseleziona tutto/.test(b.textContent ?? ''))!;
    await userEvent.click(clear);
    expect(expectOnly(h, EV.selectionChange)).toEqual({ selected: [], previousSelected: keysOf(PAGE1), allPagesSelected: false, reason: 'clear' });
    expect(el.selected).toEqual(keysOf(PAGE1));
  });

  it('DT-P1-17 disabled rows (isRowDisabled): checkbox disabled, aria-disabled on the row, no request; isRowSelectable=false: no checkbox request', async () => {
    const el = await mountTable({
      attrs: 'selection=multiple row-click',
      props: { isRowDisabled: (r: any) => r.id === 'u2', isRowSelectable: (r: any) => r.id !== 'u3' },
    });
    expect(rowCheck(el, 'u2').disabled).toBe(true);
    expect(rowEl(el, 'u2').getAttribute('aria-disabled')).toBe('true');
    expect(rowCheck(el, 'u3').disabled).toBe(true);
    const h = hostEvents(el);
    rowCheck(el, 'u2').click();
    await userEvent.click(rowEl(el, 'u2').querySelector('[part~="cell"]')!, { force: true });
    expect(h.prism()).toEqual([]);
  });

  it('DT-P1-18 row-click (table mode): click on the row and Enter on the focused row emit prism-action {action:"row", rowKey}; a click on the checkbox does not', async () => {
    const el = await mountTable({ attrs: 'selection=multiple row-click' });
    const h = hostEvents(el);
    await userEvent.click(rowEl(el, 'u4').querySelector('[part~="cell"]')!);
    expect(expectOnly(h, EV.action)).toEqual({ action: 'row', rowKey: 'u4' });
    h.clear();
    rowEl(el, 'u1').focus();
    await press('Enter');
    expect(expectOnly(h, EV.action)).toEqual({ action: 'row', rowKey: 'u1' });
    h.clear();
    await userEvent.click(rowCheck(el, 'u5'));
    expect(h.prism()).toEqual([EV.selectionChange]);
  });

  it('DT-P1-19 the inner rows-per-page select does not leak its own notifications: only prism-page-size-change reaches the host (no prism-open / prism-close / prism-change)', async () => {
    const el = await mountTable({ props: { pageSize: 10, totalRows: 40 } });
    const h = hostEvents(el);
    await nextPageSize(el);
    expect(h.prism(), `prism-* events that reached the host: ${h.prism().join(', ')}`).toEqual([EV.pageSizeChange]);
  });
});

describe('prism-datatable · P2/P3 acceptance and a11y (table mode)', () => {
  beforeEach(() => useDesktop());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    cleanupFixtures();
  });

  it('AC-DATATABLE-01 <table> with <caption> "Utenti"; header cells are <th scope="col">; aria-sort only on sortable columns ("none")', async () => {
    const el = await mountTable({ attrs: 'selection=multiple' });
    const table = part(el, 'table');
    expect(table.localName).toBe('table');
    expect(table.getAttribute('role')).toBeNull();
    expect(table.querySelector('caption')!.textContent!.trim()).toBe('Utenti');
    const ths = $$(el, 'thead tr[part~="header-row"] > *');
    expect(ths.length).toBe(COLS_BASIC.length + 1);
    for (const t of ths) {
      expect(t.localName).toBe('th');
      expect(t.getAttribute('scope')).toBe('col');
    }
    for (const c of COLS_BASIC)
      expect(th(el, c.key).getAttribute('aria-sort')).toBe('sortable' in c && c.sortable ? 'none' : null);
    for (const b of parts(el, 'sort-button')) {
      expect(b.localName).toBe('button');
      expect(b.querySelector('[part~="sort-icon"]')!.getAttribute('aria-hidden')).toBe('true');
    }
    if (isChromium()) expect((await axInfo(table)).name).toBe('Utenti');
  });

  it('AC-DATATABLE-01b caption-hidden keeps the caption as the accessible name (sr-only)', async () => {
    const el = await mountTable({ attrs: 'caption-hidden' });
    const cap = part(el, 'table').querySelector('caption')!;
    expect(cap.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    if (isChromium()) expect((await axInfo(part(el, 'table'))).name).toBe('Utenti');
  });

  it('AC-DATATABLE-04 when `sort` changes the live region says "Ordinato per Nome, crescente" once (not on re-render or an equal `sort`)', async () => {
    const spy = vi.spyOn(PrismAnnouncer, 'announce');
    const el = await mountTable();
    await setProps(el, { sort: [{ column: 'name', direction: 'ascending' }] });
    await waitForAnnouncement(/Ordinato per Nome, crescente/);
    await setProps(el, { rows: [...PAGE1].reverse(), totalRows: 11 });
    await setProps(el, { sort: [{ column: 'name', direction: 'ascending' }] });
    const sorts = spy.mock.calls.map((c) => String(c[0])).filter((m) => /Ordinato per/.test(m));
    expect(sorts).toEqual(['Ordinato per Nome, crescente.']);
    await setProps(el, { sort: [{ column: 'age', direction: 'descending' }] });
    await waitForAnnouncement(/Ordinato per Età, decrescente/);
  });

  it('DT-LIVE-01 results count: after a filter/search change applied by the owner, "N risultati" is announced once, ~500 ms after the last update', async () => {
    const spy = vi.spyOn(PrismAnnouncer, 'announce');
    const el = await mountTable({ attrs: 'global-search' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await setProps(el, { search: 'a' });
      vi.advanceTimersByTime(200);
      await setProps(el, { rows: PAGE1.slice(0, 2), totalRows: 7 });
      vi.advanceTimersByTime(499);
      expect(spy.mock.calls.filter((c) => /risultat/.test(String(c[0]))).length, 'announced before 500 ms of quiet').toBe(0);
      vi.advanceTimersByTime(1);
      const msgs = spy.mock.calls.map((c) => String(c[0])).filter((m) => /risultat/.test(m));
      expect(msgs).toEqual(['7 risultati']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('DT-LIVE-02 (ux-spec §3.1 Paginazione) when `page` really changes "Pagina 2 di 3" is announced', async () => {
    const el = await mountTable();
    await setProps(el, { page: 2, rows: ALL_USERS.slice(5, 10) });
    await waitForAnnouncement(/Pagina 2 di 3/, 1500);
  });

  it('AC-DATATABLE-10 loading: aria-busy="true" + "Caricamento" for SR; error-text: error state (role=alert) and "Riprova" emits prism-retry', async () => {
    const el = await mountTable({ props: { loading: true } });
    expect(part(el, 'table').getAttribute('aria-busy')).toBe('true');
    expect(part(el, 'loading').textContent).toMatch(/Caricamento/);
    expect(part(el, 'loading').getAttribute('role')).toBe('status');
    expect(shownKeys(el), 'reload keeps the visible data').toEqual(keysOf(PAGE1));
    await setProps(el, { rows: [], loading: true });
    expect($$(el, 'tbody tr.skeleton-row').length).toBeGreaterThan(0);
    await setProps(el, { loading: false });
    expect(part(el, 'table').getAttribute('aria-busy')).toBe('false');
    await setProps(el, { errorText: 'Impossibile caricare gli utenti' });
    const err = part(el, 'error');
    expect(err.getAttribute('role')).toBe('alert');
    expect(err.textContent).toMatch(/Impossibile caricare gli utenti/);
    const h = hostEvents(el);
    const retry = Array.from(err.querySelectorAll<HTMLButtonElement>('button')).find((b) => /Riprova/.test(b.textContent ?? ''))!;
    await userEvent.click(retry);
    expect(h.prism()).toEqual([EV.retry]);
    expectNotCancelable(h.last(EV.retry));
    expect(el.errorText).toBe('Impossibile caricare gli utenti');
  });

  it('DT-STATE-01 empty: "Nessun dato"; with active filters "Nessun risultato per i filtri applicati" + "Rimuovi filtri" → prism-filter-change {filters:{}, search:""}', async () => {
    const el = await mountTable({ attrs: 'global-search', props: { rows: [], totalRows: 0 } });
    expect(part(el, 'empty').textContent).toMatch(/Nessun dato/);
    await setProps(el, { filters: { role: 'Admin' }, search: 'zz' });
    const empty = part(el, 'empty');
    expect(empty.textContent).toMatch(/Nessun risultato per i filtri applicati/);
    const h = hostEvents(el);
    await userEvent.click(Array.from(empty.querySelectorAll<HTMLButtonElement>('button')).find((b) => /Rimuovi filtri/.test(b.textContent ?? ''))!);
    expect(expectOnly(h, EV.filterChange)).toMatchObject({
      filters: {},
      search: '',
      previousFilters: { role: 'Admin' },
      previousSearch: 'zz',
      query: { filters: {}, search: '', page: 1 },
    });
  });

  it('DT-A11Y-01 aria-rowcount/aria-rowindex when rows are a part of total-rows (header rows counted); none when all rows are shown', async () => {
    const el = await mountTable({ props: { page: 2, rows: ALL_USERS.slice(5, 10) } });
    const table = part(el, 'table');
    // header row + filter row
    expect(table.getAttribute('aria-rowcount')).toBe('14');
    expect(part(el, 'header-row').getAttribute('aria-rowindex')).toBe('1');
    expect(part(el, 'filter-row').getAttribute('aria-rowindex')).toBe('2');
    const idx = parts(el, 'row').map((r) => r.getAttribute('aria-rowindex'));
    expect(idx).toEqual(['8', '9', '10', '11', '12']);
    await setProps(el, { columns: COLS_NOFILTER, page: 1, rows: PAGE1 });
    expect(table.getAttribute('aria-rowcount')).toBe('13');
    expect(parts(el, 'row')[0]!.getAttribute('aria-rowindex')).toBe('2');
    await setProps(el, { totalRows: 5 });
    expect(table.hasAttribute('aria-rowcount')).toBe(false);
    expect(parts(el, 'row')[0]!.hasAttribute('aria-rowindex')).toBe(false);
  });

  it('DT-A11Y-02 checkbox names: "Seleziona <valore primario>" per row (DOC-17: spec "Seleziona riga …"), header "Seleziona tutte le righe visibili"; row-label-key overrides', async () => {
    const el = await mountTable({ attrs: 'selection=multiple' });
    for (const r of PAGE1) expect(rowCheck(el, r.id).getAttribute('aria-label')).toMatch(new RegExp(`^Seleziona (riga )?${r.name}$`));
    expect(headerCheck(el)!.getAttribute('aria-label')).toBe('Seleziona tutte le righe visibili');
    if (isChromium()) {
      const ax = await axInfo(rowCheck(el, 'u2'));
      expect(ax.role).toBe('checkbox');
      expect(ax.name).toMatch(/Anna/);
    }
    await setProps(el, { rowLabelKey: 'email' });
    expect(rowCheck(el, 'u1').getAttribute('aria-label')).toMatch(/zeno@esempio\.it$/);
  });

  it('DT-A11Y-03 scroller: no role/tabindex when it does not scroll; role=region + tabindex=0 + name=caption when it does', async () => {
    const el = await mountTable();
    const sc = part(el, 'scroller');
    expect(sc.scrollWidth).toBeLessThanOrEqual(sc.clientWidth + 1);
    expect(sc.hasAttribute('role')).toBe(false);
    expect(sc.hasAttribute('tabindex')).toBe(false);
    const wide = COLS_BASIC.map((c) => ({ ...c, minWidth: '420px' }));
    await setProps(el, { columns: wide });
    await wait(100);
    await settle();
    expect(sc.scrollWidth).toBeGreaterThan(sc.clientWidth);
    expect(sc.getAttribute('role')).toBe('region');
    expect(sc.getAttribute('tabindex')).toBe('0');
    expect(sc.getAttribute('aria-label')).toBe('Utenti');
  });

  it('DT-A11Y-04 table mode: Tab goes through search, sort buttons, filters, checkboxes; no arrow-key navigation', async () => {
    const el = await mountTable({ attrs: 'global-search selection=multiple' });
    part<HTMLInputElement>(el, 'search').focus();
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) {
      await press('Tab');
      const a = deepActiveElement() as HTMLElement;
      seen.push(a.getAttribute('data-focus') ?? a.localName);
    }
    expect(seen.slice(0, 3)).toEqual(['select-all', 'sort:name', 'sort:email']);
    expect(seen).toContain('select:u1');
    rowCheck(el, 'u1').focus();
    await press('ArrowDown');
    expect(deepActiveElement()).toBe(rowCheck(el, 'u1'));
  });

  it('DT-A11Y-05 axe (desktop): selection + search + filters + sort + bulk bar; loading; error; empty', async () => {
    const el = await mountTable({
      attrs: 'global-search selection=multiple striped bordered sticky-header',
      props: { selected: ['u1', 'u2'], sort: [{ column: 'name', direction: 'ascending' }] },
    });
    await expectNoAxeViolations(el.parentElement!);
    await setProps(el, { loading: true });
    await expectNoAxeViolations(el.parentElement!);
    await setProps(el, { loading: false, errorText: 'Errore di rete' });
    await expectNoAxeViolations(el.parentElement!);
    await setProps(el, { errorText: '', rows: [], totalRows: 0, filters: { role: 'Admin' } });
    await expectNoAxeViolations(el.parentElement!);
  });

  it('DT-SLOT-01 slots toolbar-start/end, bulk-actions, empty and error are rendered', async () => {
    const el = await mountTable({ attrs: 'selection=multiple', props: { selected: ['u1'] } });
    el.innerHTML =
      '<h2 slot="toolbar-start">Utenti</h2><button slot="toolbar-end">Esporta</button><button slot="bulk-actions">Elimina</button><p slot="empty">Vuoto!</p><p slot="error">Guasto!</p>';
    el.requestUpdate();
    await settle();
    const names = (n: string) => ($maybe<HTMLSlotElement>(el, `slot[name="${n}"]`)?.assignedElements() ?? []).length;
    expect(names('toolbar-start')).toBe(1);
    expect(names('toolbar-end')).toBe(1);
    expect(names('bulk-actions')).toBe(1);
    await setProps(el, { rows: [], totalRows: 0, selected: [] });
    expect(names('empty')).toBe(1);
    await setProps(el, { errorText: 'x' });
    expect(names('error')).toBe(1);
    expect(liveRegionText()).toBeDefined();
  });
});
