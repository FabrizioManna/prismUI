/**
 * QA tests — prism-datatable, responsive / mobile (ux-spec v0.5 §3.1 "Comportamento mobile", AC-DATATABLE-11..13).
 * The threshold is the width of the CONTAINER (`responsive-below`, default md = 768px), not the viewport.
 * `responsive="auto"`: cards when container < threshold AND > 4 shown columns AND a primary/cardRole:title column AND
 * interaction="table"; otherwise a table in a scroller. The viewport is set BEFORE the mount (WebKit does not
 * re-evaluate stylesheet media queries after a resize). Filter sheet of the card view: controlled request
 * (prism-open-request / prism-close-request, cancelable, target = "Filtri" button; `filters-open` set by the owner).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { userEvent, page as bpage } from 'vitest/browser';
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
  EV,
  axInfo,
  requireChromium,
  isChromium,
  press,
  deepActiveElement,
  useDesktop,
  useMobile,
  isCoarse,
  expectTargetAtLeast,
  expectNoPageHorizontalScroll,
  expectCancelableRequest,
  expectNotCancelable,
  expectNoAxeViolations,
} from '../../../test/qa/index';
import {
  PAGE1,
  COLS_SIX,
  COLS_NOFILTER,
  mountTable,
  layoutSettled,
  shownKeys,
  rowCheck,
  pagination,
  hostEvents,
  controlledSnapshot,
} from '../../../test/qa/datatable';

const isCards = (el: Element) => !!partMaybe(el, 'card-list') && !partMaybe(el, 'table');
const isTable = (el: Element) => !!partMaybe(el, 'table') && !partMaybe(el, 'card-list');
const sheet = (el: Element) => $maybe<HTMLElement & { open: boolean }>(el, 'prism-modal.filters-sheet');
const PRIORITY_COLS = [
  { key: 'name', header: 'Nome', primary: true, priority: 1 },
  { key: 'email', header: 'Email', priority: 3 },
  { key: 'role', header: 'Ruolo', priority: 2 },
  { key: 'age', header: 'Età', priority: 4, align: 'end' },
  { key: 'city', header: 'Città', priority: 5 },
  { key: 'status', header: 'Stato', priority: 6 },
];

describe('prism-datatable · responsive on the container (desktop viewport)', () => {
  beforeEach(() => useDesktop());
  afterEach(() => cleanupFixtures());

  it('AC-DATATABLE-11a container 360px, responsive=auto, 6 columns + primary: cards with a visible label for every field; list named by the caption; card named by its title', async () => {
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
    expect(isCards(el), 'expected the card view').toBe(true);
    const list = part(el, 'card-list');
    expect(list.localName).toBe('ul');
    expect(list.getAttribute('aria-label')).toBe('Utenti');
    const cards = parts(el, 'card');
    expect(cards.length).toBe(PAGE1.length);
    expect(shownKeys(el)).toEqual(PAGE1.map((u) => u.id));
    for (const [i, c] of cards.entries()) {
      const title = c.querySelector('[part~="card-title"]')!;
      expect(title.textContent!.trim()).toBe(PAGE1[i]!.name);
      expect(c.getAttribute('aria-labelledby')).toBe(title.id);
      const labels = Array.from(c.querySelectorAll('[part~="card-field"] dt')).map((d) => d.textContent!.trim());
      expect(labels).toEqual(['Email', 'Ruolo', 'Età', 'Città', 'Stato']);
      for (const d of c.querySelectorAll<HTMLElement>('[part~="card-field"] dt')) expect(d.getBoundingClientRect().width).toBeGreaterThan(1);
    }
    if (isChromium()) {
      const ax = await axInfo(cards[1]!);
      expect(ax.role).toBe('listitem');
      expect(ax.name).toBe('Anna');
    }
  });

  it('AC-DATATABLE-11b container 360px with 3 columns: table in a horizontal scroller that is focusable (tabindex 0) and named (caption); the page does not scroll', async () => {
    const cols = COLS_NOFILTER.slice(0, 3).map((c) => ({ ...c, minWidth: '180px' }));
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: cols } });
    expect(isTable(el)).toBe(true);
    const sc = part(el, 'scroller');
    expect(sc.scrollWidth).toBeGreaterThan(sc.clientWidth);
    expect(sc.getAttribute('role')).toBe('region');
    expect(sc.getAttribute('tabindex')).toBe('0');
    expect(sc.getAttribute('aria-label')).toBe('Utenti');
    expectNoPageHorizontalScroll();
  });

  it('DT-RESP-01 auto stays a table with ≤ 4 columns, without a primary/title column, or with interaction="grid"', async () => {
    const four = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_NOFILTER } });
    expect(isTable(four), '4 columns').toBe(true);
    const noPrimary = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX.map((c) => ({ ...c, primary: false })) } });
    expect(isTable(noPrimary), 'no primary column').toBe(true);
    const titleRole = await mountTable({
      width: '360px',
      attrs: 'responsive=auto',
      props: { columns: COLS_SIX.map((c) => ({ ...c, primary: false, cardRole: c.key === 'email' ? 'title' : undefined })) },
    });
    expect(isCards(titleRole), 'cardRole:title counts as the title column').toBe(true);
    expect(parts(titleRole, 'card-title')[0]!.textContent!.trim()).toBe(PAGE1[0]!.email);
    const grid = await mountTable({ width: '360px', attrs: 'responsive=auto interaction=grid', props: { columns: COLS_SIX } });
    expect(isTable(grid), 'interaction=grid').toBe(true);
  });

  it('DT-RESP-02 the threshold is the CONTAINER width: viewport 1280, container 900 → table, 700 → cards (md=768); responsive-below=sm: 700 → table, 600 → cards; resizing the container switches live', async () => {
    const wide = await mountTable({ width: '900px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
    expect(isTable(wide), '900px').toBe(true);
    const narrow = await mountTable({ width: '700px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
    expect(isCards(narrow), '700px < md').toBe(true);
    const sm = await mountTable({ width: '700px', attrs: 'responsive=auto responsive-below=sm', props: { columns: COLS_SIX } });
    expect(isTable(sm), '700px ≥ sm').toBe(true);
    (wide.parentElement as HTMLElement).style.width = '600px';
    await layoutSettled(wide);
    expect(isCards(wide), 'container resized to 600px').toBe(true);
    (wide.parentElement as HTMLElement).style.width = '1000px';
    await layoutSettled(wide);
    expect(isTable(wide), 'container resized back to 1000px').toBe(true);
    expect(window.innerWidth).toBeGreaterThanOrEqual(1024);
  });

  it('DT-RESP-03 responsive=cards forces cards below the threshold (even with 3 columns) and a table above it; responsive=scroll never shows cards', async () => {
    const forced = await mountTable({ width: '360px', attrs: 'responsive=cards', props: { columns: COLS_NOFILTER.slice(0, 3) } });
    expect(isCards(forced)).toBe(true);
    const above = await mountTable({ width: '1000px', attrs: 'responsive=cards', props: { columns: COLS_SIX } });
    expect(isTable(above)).toBe(true);
    const scroll = await mountTable({ width: '360px', attrs: 'responsive=scroll', props: { columns: COLS_SIX } });
    expect(isTable(scroll)).toBe(true);
  });

  it('AC-DATATABLE-12a card view: "Ordina per" emits prism-sort-change {sort:[{column:"name",direction:"ascending"}], column:"name", query}; `sort` and the select value stay controlled', async () => {
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
    const snap = controlledSnapshot(el);
    const h = hostEvents(el);
    const sel = part<HTMLElement & { value: string }>(el, 'sort-select');
    expect(sel.localName).toBe('prism-select');
    part(sel, 'combobox').focus();
    await press('ArrowDown');
    await settle();
    await press('ArrowDown');
    await press('Enter');
    await settle();
    expect(h.of(EV.sortChange).length, h.prism().join(', ')).toBe(1);
    const r = h.last(EV.sortChange)!;
    expectNotCancelable(r);
    const sort = [{ column: 'name', direction: 'ascending' }];
    expect(r.detail).toEqual({ sort, previousSort: [], column: 'name', query: { sort, filters: {}, search: '', page: 1, pageSize: 5 } });
    expect(h.count(EV.change), 'inner prism-change leaked').toBe(0);
    expect(controlledSnapshot(el)).toEqual(snap);
    expect(sel.value, 'the select shows `sort`').toBe('');
    await setProps(el, { sort });
    expect(sel.value).toBe('name:ascending');
  });

  it('DT-RESP-04 card view selection: the card checkbox emits the request; the card is selected only from `selected`', async () => {
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto selection=multiple', props: { columns: COLS_SIX } });
    const h = hostEvents(el);
    await userEvent.click(rowCheck(el, 'u2'));
    expect(h.last(EV.selectionChange)?.detail).toEqual({ selected: ['u2'], previousSelected: [], allPagesSelected: false, reason: 'row' });
    const card = $maybe(el, 'li[data-key="u2"]')!;
    expect(card.classList.contains('selected')).toBe(false);
    expect(rowCheck(el, 'u2').checked).toBe(false);
    await setProps(el, { selected: ['u2'] });
    expect(card.classList.contains('selected')).toBe(true);
    expect(rowCheck(el, 'u2').checked).toBe(true);
    expect(rowCheck(el, 'u2').getAttribute('aria-label')).toMatch(/Anna/);
  });

  it('DT-RESP-05 filter sheet (card view): "Filtri" → prism-open-request {reason:"trigger", target: button} (cancelable); nothing opens until `filters-open`; Esc → prism-close-request (cancelable, target = "Filtri"); stays open until the owner closes it', async () => {
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX } });
    const btn = part<HTMLButtonElement>(el, 'filters-button');
    expect(btn.getAttribute('aria-haspopup')).toBe('dialog');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    const h = hostEvents(el);
    await userEvent.click(btn);
    await settle();
    expect(h.of('prism-open-request').length).toBe(1);
    const open = h.last('prism-open-request')!;
    expectCancelableRequest(open);
    expect(open.detail.reason).toBe('trigger');
    expect(open.detail.target).toBe(btn);
    expect(el.filtersOpen).toBe(false);
    expect(sheet(el)!.open).toBe(false);
    await setProps(el, { filtersOpen: true });
    await layoutSettled(el);
    expect(sheet(el)!.open).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const labels = Array.from(sheet(el)!.querySelectorAll('label.filter-field > span:first-child')).map((s) => s.textContent!.trim());
    expect(labels).toEqual(['Filtra Email', 'Filtra Ruolo', 'Filtra Età']);
    h.clear();
    sheet(el)!.querySelector<HTMLInputElement>('input')!.focus();
    await press('Escape');
    await settle();
    const closes = h.of('prism-close-request');
    expect(closes.length, h.prism().join(', ')).toBe(1);
    expectCancelableRequest(closes[0]);
    expect(closes[0]!.detail.target).toBe(btn);
    expect(el.filtersOpen).toBe(true);
    expect(sheet(el)!.open).toBe(true);
    await setProps(el, { filtersOpen: false });
    await layoutSettled(el);
    expect(sheet(el)!.open).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('DT-RESP-06 filter in the sheet: typing emits prism-filter-change after the debounce (rows unchanged)', async () => {
    const el = await mountTable({ width: '360px', attrs: 'responsive=auto', props: { columns: COLS_SIX, filtersOpen: true } });
    await layoutSettled(el);
    const keys0 = shownKeys(el);
    const h = hostEvents(el);
    const input = sheet(el)!.querySelector<HTMLInputElement>('input[type="text"]')!;
    await userEvent.fill(input, 'anna');
    await press('Enter');
    await settle();
    expect(h.of(EV.filterChange).length).toBe(1);
    expect(h.last(EV.filterChange)!.detail).toMatchObject({ filters: { email: 'anna' }, column: 'email', query: { page: 1 } });
    expect(shownKeys(el)).toEqual(keys0);
  });
});

describe('prism-datatable · mobile 390x844 (viewport set before mount)', () => {
  beforeEach(() => useMobile());
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('DT-MOB-01 auto + 6 columns at 390px (container = viewport): cards; no page horizontal scroll at 390', async () => {
    const el = await mountTable({ attrs: 'responsive=auto selection=multiple', props: { columns: COLS_SIX } });
    expect(isCards(el)).toBe(true);
    expectNoPageHorizontalScroll();
  });

  it('AC-DATATABLE-12b card view targets ≥ 44×44 (pointer: coarse): card checkboxes, "Filtri", "Ordina per", pagination, bulk bar', async (ctx) => {
    requireChromium(ctx);
    expect(isCoarse()).toBe(true);
    const el = await mountTable({ attrs: 'responsive=auto selection=multiple', props: { columns: COLS_SIX, selected: ['u1'] } });
    expect(isCards(el)).toBe(true);
    const targets: Array<[Element, string]> = [
      ...parts(el, 'card').map((c) => [c.querySelector('label.hit')!, `checkbox ${c.getAttribute('data-key')}`] as [Element, string]),
      [part(el, 'filters-button'), 'Filtri'],
      [part(part(el, 'sort-select'), 'combobox'), 'Ordina per'],
      ...$$<HTMLElement>(pagination(el), 'button, a').filter((b) => b.offsetParent).map((b) => [b, `pagination ${b.getAttribute('aria-label') ?? b.textContent}`] as [Element, string]),
    ];
    for (const b of Array.from(part(el, 'bulk-bar').querySelectorAll('button'))) targets.push([b, `bulk ${b.textContent!.trim()}`]);
    for (const [t, label] of targets) expectTargetAtLeast(t, 44, label);
  });

  it('AC-DATATABLE-13 at 320px the page has no horizontal scroll: cards, and scroll mode (only the table scroller scrolls)', async () => {
    await bpage.viewport(320, 844);
    const cards = await mountTable({ attrs: 'responsive=auto selection=multiple global-search', props: { columns: COLS_SIX } });
    expect(isCards(cards)).toBe(true);
    expectNoPageHorizontalScroll();
    cleanupFixtures();
    const scroll = await mountTable({ attrs: 'responsive=scroll selection=multiple global-search', props: { columns: COLS_SIX } });
    expect(isTable(scroll)).toBe(true);
    const sc = part(scroll, 'scroller');
    expect(sc.scrollWidth, 'the table should overflow its scroller at 320px').toBeGreaterThan(sc.clientWidth);
    expectNoPageHorizontalScroll();
  });

  it('DT-MOB-02 responsive=priority at 390px: keeps the columns that fit (priority 1 always), a per-row "Dettagli di …" button (≥ 44) opens the hidden ones; no events', async (ctx) => {
    const el = await mountTable({ attrs: 'responsive=priority', props: { columns: PRIORITY_COLS } });
    expect(isTable(el)).toBe(true);
    const shown = $$(el, 'thead tr[part~="header-row"] th').map((t) => t.getAttribute('data-col'));
    expect(shown).toContain('name');
    expect(shown.length).toBeLessThan(6);
    expect(shown.length).toBeGreaterThanOrEqual(1);
    const hidden = PRIORITY_COLS.filter((c) => !shown.includes(c.key)).map((c) => c.header);
    expect(hidden).toContain('Stato');
    const h = hostEvents(el);
    const btns = parts<HTMLButtonElement>(el, 'row-actions');
    expect(btns.length).toBe(PAGE1.length);
    const b = btns[0]!;
    expect(b.getAttribute('aria-label')).toBe('Dettagli di Zeno');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    b.focus();
    await press('Enter');
    await settle();
    // the row is re-rendered: query the button again
    const b2 = parts<HTMLButtonElement>(el, 'row-actions')[0]!;
    expect(b2.getAttribute('aria-expanded')).toBe('true');
    expect(deepActiveElement(), 'focus must stay on the "Dettagli" button').toBe(b2);
    const details = $maybe(el, 'tr[data-details="u1"]')!;
    expect(details).toBeTruthy();
    expect(Array.from(details.querySelectorAll('dt')).map((d) => d.textContent!.trim())).toEqual(hidden);
    expect(h.prism()).toEqual([]);
    expectNoPageHorizontalScroll();
    if (isChromium()) expectTargetAtLeast(b2, 44, 'Dettagli');
    else ctx.annotate?.('target size measured on chromium only');
  });

  it('DT-MOB-03a axe at 390x844 (pointer: coarse): cards with selection', async () => {
    const cards = await mountTable({ attrs: 'responsive=auto selection=multiple', props: { columns: COLS_SIX, selected: ['u2'] } });
    await expectNoAxeViolations(cards.parentElement!);
  });

  it('DT-MOB-03b axe at 390x844 (pointer: coarse): priority with the details open', async () => {
    const pr = await mountTable({ attrs: 'responsive=priority', props: { columns: PRIORITY_COLS } });
    // opened with the keyboard: userEvent.click + axe here crashes the Firefox page (test-environment issue, 29/11)
    parts(pr, 'row-actions')[0]!.focus();
    await press('Enter');
    await settle();
    await expectNoAxeViolations(pr.parentElement!);
  });

  it('DT-MOB-03c axe at 390x844 (pointer: coarse): scroll', async () => {
    const sc = await mountTable({ attrs: 'responsive=scroll', props: { columns: COLS_NOFILTER } });
    await expectNoAxeViolations(sc.parentElement!);
  });
});
