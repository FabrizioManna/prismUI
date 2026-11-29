/**
 * QA data + helpers for the prism-datatable suites (owner: QA). Not used by other suites.
 * Rows are deliberately NOT in alphabetical/numeric order, so any self-sorting would show.
 */
import { html } from 'lit';
import { fixture, settle, $$, $maybe } from './fixture';
import { EV, FORBIDDEN_EVENTS, type RecordedEvent } from './events';

export type QaUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  city: string;
  age: number;
  status: string;
  joined: string;
};
const NAMES = ['Zeno', 'Anna', 'Marco', 'Bea', 'Luca', 'Ugo', 'Carla', 'Ivo', 'Dora', 'Elio', 'Tea', 'Fabio'];
const ROLES = ['Viewer', 'Admin', 'Editor'];
const CITIES = ['Torino', 'Bari', 'Roma', 'Milano', 'Napoli', 'Genova'];
export const ALL_USERS: QaUser[] = NAMES.map((name, i) => ({
  id: `u${i + 1}`,
  name,
  email: `${name.toLowerCase()}@esempio.it`,
  role: ROLES[(i * 7) % 3]!,
  city: CITIES[(i * 5) % 6]!,
  age: 60 - ((i * 13) % 37),
  status: i % 4 === 2 ? 'Sospeso' : 'Attivo',
  joined: `2026-0${(i % 9) + 1}-1${i % 9}`,
}));
/** First "page" (5 rows) of 12, unsorted. */
export const PAGE1 = ALL_USERS.slice(0, 5);

export const COLS_BASIC = [
  { key: 'name', header: 'Nome', sortable: true, primary: true },
  { key: 'email', header: 'Email', sortable: true, filter: 'text' },
  { key: 'role', header: 'Ruolo', filter: 'select', filterOptions: ROLES.map((r) => ({ value: r, label: r })) },
  { key: 'age', header: 'Età', sortable: true, align: 'end', filter: 'range' },
] as const;
export const COLS_SIX = [...COLS_BASIC, { key: 'city', header: 'Città' }, { key: 'status', header: 'Stato' }] as const;
export const COLS_NOFILTER = [
  { key: 'name', header: 'Nome', sortable: true, primary: true },
  { key: 'email', header: 'Email', sortable: true },
  { key: 'role', header: 'Ruolo' },
  { key: 'age', header: 'Età', align: 'end' },
] as const;

export type DT = HTMLElement & Record<string, any>;

export interface DtOpts {
  props?: Record<string, unknown>;
  attrs?: string;
  width?: string;
  dir?: 'ltr' | 'rtl';
}

/** Mounts a prism-datatable with Italian lang; props are applied before the first render. */
export async function mountTable(opts: DtOpts = {}): Promise<DT> {
  const props = {
    caption: 'Utenti',
    columns: COLS_BASIC,
    rows: PAGE1,
    totalRows: 12,
    pageSize: 5,
    ...(opts.props ?? {}),
  };
  const el = await fixture<DT>(html`<prism-datatable></prism-datatable>`, {
    lang: 'it',
    width: opts.width,
    dir: opts.dir,
  });
  // attributes (string form) first, then properties
  if (opts.attrs)
    for (const a of opts.attrs.trim().split(/\s+/)) {
      const [k, v] = a.split('=');
      el.setAttribute(k!, v ?? '');
    }
  Object.assign(el, props);
  await layoutSettled(el);
  return el;
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** Waits for the ResizeObserver measure (container width) and the re-render it triggers. */
export async function layoutSettled(el: Element) {
  for (let i = 0; i < 3; i++) {
    await settle();
    await frame();
    await (el as any).updateComplete;
  }
}

/** Keys of the body rows in DOM order (table) or of the cards (card view). */
export function shownKeys(el: Element): string[] {
  return $$(el, 'tbody tr[part~="row"], li[part~="card"]').map((r) => r.getAttribute('data-key') ?? '');
}
/** Text of every body row in DOM order (whitespace collapsed). */
export function shownTexts(el: Element): string[] {
  return $$(el, 'tbody tr[part~="row"], li[part~="card"]').map((r) =>
    (r.textContent ?? '').replace(/\s+/g, ' ').trim(),
  );
}

/** Header <th> of a column. */
export const th = (el: Element, key: string) =>
  $maybe<HTMLElement>(el, `thead tr[part~="header-row"] th[data-col="${key}"]`)!;
export const sortButton = (el: Element, key: string) =>
  th(el, key).querySelector<HTMLButtonElement>('[part~="sort-button"]')!;
export const rowEl = (el: Element, key: string) => $maybe<HTMLElement>(el, `tbody tr[data-key="${key}"]`)!;
export const rowCheck = (el: Element, key: string) =>
  $maybe<HTMLInputElement>(el, `[data-key="${key}"] input[type="checkbox"]`)!;
export const headerCheck = (el: Element) =>
  $maybe<HTMLInputElement>(el, 'thead [part~="selection-cell"] input[type="checkbox"]');
export const cell = (el: Element, rowKey: string, col: string) =>
  $maybe<HTMLElement>(el, `tbody tr[data-key="${rowKey}"] > [data-col="${col}"]`)!;
/** Inner prism-pagination and one of its buttons by accessible name. */
export const pagination = (el: Element) => $maybe<HTMLElement>(el, 'prism-pagination')!;
export const pagButton = (el: Element, label: string) =>
  $$<HTMLElement>(pagination(el), 'button, a, [role="link"]').find((b) => b.getAttribute('aria-label') === label);

/**
 * Bubble-phase recorder ON THE HOST: sees only what the datatable lets out (the inner pagination / select / modal
 * events are stopped inside the shadow root, but a document capture recorder would still see them).
 */
export function hostEvents(el: Element) {
  const types = [...new Set([...Object.values(EV), ...FORBIDDEN_EVENTS, 'change'])];
  const log: RecordedEvent[] = [];
  const h = (e: Event) => log.push({ type: e.type, detail: (e as CustomEvent).detail, event: e, target: e.target });
  for (const t of types) el.addEventListener(t, h);
  return {
    log,
    of: (t: string) => log.filter((r) => r.type === t),
    count: (t: string) => log.filter((r) => r.type === t).length,
    last: (t: string) => [...log].reverse().find((r) => r.type === t),
    prism: () => log.filter((r) => r.type.startsWith('prism-')).map((r) => r.type),
    clear: () => void (log.length = 0),
    stop: () => types.forEach((t) => el.removeEventListener(t, h)),
  };
}

/** Snapshot of the controlled properties (deep copy) to prove they never change by themselves. */
export function controlledSnapshot(el: DT) {
  return JSON.parse(
    JSON.stringify({
      sort: el.sort,
      filters: el.filters,
      search: el.search,
      page: el.page,
      pageSize: el.pageSize,
      selected: el.selected,
      allPagesSelected: el.allPagesSelected,
      filtersOpen: el.filtersOpen,
      rows: el.rows,
    }),
  );
}
