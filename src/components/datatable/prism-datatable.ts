import { html, nothing, svg, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { live } from 'lit/directives/live.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import { BREAKPOINTS, type PrismBreakpoint } from '../../core/breakpoints.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismQuery, PrismSort, PrismSortDirection } from '../../core/events.js';
import '../pagination/define.js';
import '../select/define.js';
import '../modal/define.js';
import styles from './prism-datatable.css?inline';

export type { PrismSort, PrismSortDirection } from '../../core/events.js';

/** Column definition (architecture.md §6.10, ux-spec §3.1). The component never sorts or filters with it. */
export interface PrismColumn<T = Record<string, unknown>> {
  /** Stable id: sort, filters, `data-column`, row label. */
  key: string;
  header: string;
  /** Display accessor (default `row[key]`). */
  value?: (row: T) => unknown;
  render?: (row: T, ctx: { value: unknown; rowIndex: number }) => TemplateResult | string;
  /** Draws the sort control; the owner sorts. */
  sortable?: boolean;
  /** Filter control to draw; the owner filters. */
  filter?: 'text' | 'select' | 'range' | 'date';
  filterOptions?: { value: string; label: string }[];
  align?: 'start' | 'center' | 'end';
  width?: string;
  minWidth?: string;
  sticky?: 'start' | 'end';
  /** Controlled by the owner. */
  hidden?: boolean;
  /** `responsive="priority"`: 1 = always visible, higher numbers hide first. */
  priority?: number;
  /** Identifies the row: card title, sticky column on narrow containers, `responsive="auto"` card choice. */
  primary?: boolean;
  cardRole?: 'title' | 'subtitle' | 'meta' | 'hidden';
  /** `interaction="grid"`: Enter/F2 edits the cell, Enter commits with `prism-cell-change`. */
  editable?: boolean;
  headerTooltip?: string;
}

type Row = Record<string, unknown>;
type Filters = Record<string, unknown>;
type Cell = { row: string; col: string };
const HEADER = '__header';
const SELECT_COL = '__select';
const SEARCH_KEY = '__search';
const DEBOUNCE = 300;
const ANNOUNCE_DEBOUNCE = 500;
const DEFAULT_PAGE_SIZES = [10, 25, 50, 100];

const numberList = {
  fromAttribute: (v: string | null) =>
    (v ?? '')
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  toAttribute: (v: number[]) => v.join(','),
};

const isEmpty = (v: unknown): boolean => {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.values(v as object).every(isEmpty);
  return false;
};

const ICON_NONE = svg`<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>`;
const ICON_ASC = svg`<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>`;
const ICON_DESC = svg`<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>`;

/**
 * Data table. **Purely presentational and controlled** (architecture.md §6.10, ux-spec §3.1): it shows exactly the
 * `rows` it receives, in that order, and draws the query state it receives (`sort`, `filters`, `search`, `page`,
 * `page-size`, `selected`). It never sorts, filters, pages or selects by itself: every interaction emits a request
 * with the proposed full query in `detail.query` (`{ sort, filters, search, page, pageSize }`).
 *
 * Mobile first: below `responsive-below` (width of the **container**) `responsive="scroll"` keeps a table that
 * scrolls inside a focusable named region, `cards` turns rows into cards with label/value pairs and a "Sort by"
 * select, `priority` hides the columns with the highest `priority` and adds a per-row disclosure, `auto` picks
 * cards (more than 4 columns and a `primary` column, `interaction="table"`) or scroll.
 *
 * @summary Accessible, controlled glass data table.
 * @fires prism-sort-change - Proposed sort: `{ sort, previousSort, column, query }`.
 * @fires prism-filter-change - Proposed filters/search (text after 300 ms or Enter): `{ filters, search, previousFilters, previousSearch, column?, query }` (`query.page: 1`).
 * @fires prism-page-change - Proposed page: `{ page, previousPage, query }`.
 * @fires prism-page-size-change - Proposed page size: `{ pageSize, previousPageSize, page: 1, query }`.
 * @fires prism-selection-change - Proposed selection: `{ selected, previousSelected, allPagesSelected, reason }`.
 * @fires prism-cell-change - Grid edit committed: `{ rowKey, columnKey, value, previousValue }`.
 * @fires prism-action - Row activation (`row-click`): `{ action: 'row', rowKey }`.
 * @fires prism-retry - "Retry" in the error state.
 * @fires prism-open-request - Card view "Filters" button: `{ reason: 'trigger', target }` (the button).
 * @fires prism-close-request - Card view filters sheet asks to close: `{ reason, target }`.
 * @slot toolbar-start - Title and actions at the start of the toolbar.
 * @slot toolbar-end - Actions at the end of the toolbar.
 * @slot bulk-actions - Bulk actions shown while rows are selected.
 * @slot empty - Replaces the empty-state text.
 * @slot error - Replaces the error text.
 * @csspart base - Container (inline-size container).
 * @csspart toolbar - Toolbar.
 * @csspart search - Global search input.
 * @csspart bulk-bar - Selection bar.
 * @csspart scroller - Scrolling region around the table.
 * @csspart table - The `<table>`.
 * @csspart header-row - Header `<tr>`.
 * @csspart header-cell - Header `<th>`.
 * @csspart sort-button - Sort `<button>` in a header cell.
 * @csspart sort-icon - Sort direction icon.
 * @csspart filter-row - Per-column filter `<tr>`.
 * @csspart row - Body `<tr>`.
 * @csspart cell - Body `<td>`.
 * @csspart selection-cell - Selection `<th>`/`<td>`.
 * @csspart row-actions - Per-row details toggle (`responsive="priority"`).
 * @csspart card-list - Card view list.
 * @csspart card - Card view item.
 * @csspart card-title - Card title.
 * @csspart card-field - Label/value pair of a card.
 * @csspart sort-select - "Sort by" select of the card view.
 * @csspart filters-button - "Filters" button of the card view.
 * @csspart empty - Empty state.
 * @csspart loading - Loading state.
 * @csspart error - Error state.
 * @csspart footer - Range summary and pagination.
 * @cssprop --prism-datatable-surface - Table surface (glass solid 2).
 * @cssprop --prism-datatable-header-bg - Header background.
 * @cssprop --prism-datatable-row-hover-bg - Hovered row background.
 * @cssprop --prism-datatable-row-selected-bg - Selected row background.
 * @cssprop --prism-datatable-border-color - Cell borders.
 * @cssprop --prism-datatable-row-height - Row height (36/48/56 by density).
 * @cssprop --prism-datatable-cell-padding-inline - Horizontal cell padding.
 * @cssprop --prism-datatable-max-height - Max height of the scroller (sticky header).
 * @cssprop --prism-datatable-card-gap - Gap between cards.
 */
export class PrismDatatable<T extends object = Row> extends PrismElement {
  static override tagName = 'prism-datatable';
  static override styles = unsafeCSS(styles);

  @property({ attribute: false }) columns: PrismColumn<T>[] = [];
  /** Rows of the current page only, already sorted, filtered and paginated by the owner. */
  @property({ attribute: false }) rows: T[] = [];
  /** Total rows after the filters (pagination, summary, announcements). */
  @property({ type: Number, attribute: 'total-rows' }) totalRows = 0;
  @property({ attribute: 'row-key' }) rowKey = 'id';
  @property({ attribute: 'row-label-key' }) rowLabelKey = '';
  @property() caption = '';
  @property({ type: Boolean, attribute: 'caption-hidden' }) captionHidden = false;
  @property({ type: Boolean, reflect: true }) loading = false;
  @property({ attribute: 'error-text' }) errorText = '';
  @property({ reflect: true }) selection: 'none' | 'single' | 'multiple' = 'none';
  @property({ attribute: false }) selected: string[] = [];
  @property({ type: Boolean, attribute: 'all-pages-selected' }) allPagesSelected = false;
  @property({ attribute: false }) isRowSelectable?: (row: T) => boolean;
  @property({ attribute: false }) isRowDisabled?: (row: T) => boolean;
  /** Controlled sort: array (or a single `{ column, direction }`). */
  @property({ attribute: false }) sort: PrismSort[] | PrismSort | null = [];
  @property({ attribute: 'sort-cycle' }) sortCycle: 'two-state' | 'tri-state' = 'two-state';
  @property({ type: Boolean, attribute: 'multi-sort' }) multiSort = false;
  @property({ attribute: false }) filters: Filters = {};
  /** Controlled global search text. */
  @property() search = '';
  @property({ type: Boolean, attribute: 'global-search' }) globalSearch = false;
  @property({ type: Number }) page = 1;
  @property({ type: Number, attribute: 'page-size' }) pageSize = 25;
  @property({ attribute: 'page-sizes', converter: numberList }) pageSizes: number[] = DEFAULT_PAGE_SIZES;
  @property({ reflect: true }) density: 'compact' | 'comfortable' | 'spacious' = 'comfortable';
  @property({ type: Boolean, reflect: true }) striped = false;
  @property({ type: Boolean, reflect: true }) bordered = false;
  @property({ type: Boolean, reflect: true, attribute: 'sticky-header' }) stickyHeader = false;
  /** Card view filters sheet (controlled). */
  @property({ type: Boolean, reflect: true, attribute: 'filters-open' }) filtersOpen = false;
  @property({ reflect: true }) responsive: 'scroll' | 'cards' | 'priority' | 'auto' = 'scroll';
  @property({ attribute: 'responsive-below' }) responsiveBelow: PrismBreakpoint = 'md';
  @property({ reflect: true }) interaction: 'table' | 'grid' = 'table';
  @property({ type: Boolean, attribute: 'row-click' }) rowClick = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  // Ephemeral UI state only.
  @state() private width = 0;
  @state() private scrollable = false;
  @state() private drafts: Record<string, string> = {};
  @state() private active: Cell | null = null;
  @state() private editing: (Cell & { value: string }) | null = null;
  @state() private expanded = new Set<string>();

  private readonly localize = new LocalizeController(this);
  private resizeObserver?: ResizeObserver;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private announceTimer?: ReturnType<typeof setTimeout>;
  private filterAnnouncePending = false;
  private anchorIndex = -1;
  private focusKey = '';

  private t(k: keyof PrismStrings, v?: Record<string, string | number>) {
    return this.localize.term(k, v);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.resizeObserver ??= new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    clearTimeout(this.announceTimer);
  }

  private measure() {
    const w = this.getBoundingClientRect().width;
    if (Math.abs(w - this.width) >= 1) this.width = w;
    const sc = this.renderRoot?.querySelector<HTMLElement>('.scroller');
    const s = !!sc && sc.scrollWidth > sc.clientWidth + 1;
    if (s !== this.scrollable) this.scrollable = s;
  }

  // ---------- derived state ----------

  private get sortList(): PrismSort[] {
    const raw = this.sort ? (Array.isArray(this.sort) ? this.sort : [this.sort]) : [];
    return raw
      .map((s) => ({ column: s.column ?? (s as unknown as { key?: string }).key ?? '', direction: s.direction }))
      .filter((s) => s.column && s.direction && s.direction !== 'none');
  }

  private directionOf(col: string): PrismSortDirection {
    return this.sortList.find((s) => s.column === col)?.direction ?? 'none';
  }

  private get below(): boolean {
    const bp = BREAKPOINTS[this.responsiveBelow] ?? BREAKPOINTS.md;
    return this.width > 0 && this.width < bp;
  }

  private get shownColumns(): PrismColumn<T>[] {
    return this.columns.filter((c) => !c.hidden);
  }

  private get layout(): 'table' | 'cards' {
    if (!this.below) return 'table';
    if (this.responsive === 'cards') return 'cards';
    if (this.responsive === 'auto' && this.interaction === 'table') {
      const cols = this.shownColumns;
      if (cols.length > 4 && cols.some((c) => c.primary || c.cardRole === 'title')) return 'cards';
    }
    return 'table';
  }

  private get grid(): boolean {
    return this.interaction === 'grid' && this.layout === 'table';
  }

  /** Columns drawn in the table; with `priority` below the threshold, the lowest priorities that fit. */
  private get tableColumns(): PrismColumn<T>[] {
    const cols = this.shownColumns;
    if (this.responsive !== 'priority' || !this.below) return cols;
    const fit = Math.max(1, Math.floor((this.width - (this.selection === 'none' ? 0 : 48) - 48) / 120));
    const ranked = [...cols].sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
    const keep = new Set(ranked.filter((c, i) => (c.priority ?? 1) <= 1 || i < fit).map((c) => c.key));
    return cols.filter((c) => keep.has(c.key));
  }

  private get hiddenByPriority(): PrismColumn<T>[] {
    const shown = new Set(this.tableColumns.map((c) => c.key));
    return this.shownColumns.filter((c) => !shown.has(c.key));
  }

  private get titleColumn(): PrismColumn<T> | undefined {
    const cols = this.shownColumns;
    return cols.find((c) => c.cardRole === 'title') ?? cols.find((c) => c.primary) ?? cols[0];
  }

  private keyOf(row: T): string {
    return String((row as Row)[this.rowKey] ?? '');
  }

  private cellValue(col: PrismColumn<T>, row: T): unknown {
    return col.value ? col.value(row) : (row as Row)[col.key];
  }

  private labelOf(row: T): string {
    const key = this.rowLabelKey || this.titleColumn?.key || this.rowKey;
    const col = this.columns.find((c) => c.key === key);
    const v = col ? this.cellValue(col, row) : (row as Row)[key];
    return String(v ?? this.keyOf(row));
  }

  private cellContent(col: PrismColumn<T>, row: T, rowIndex: number): TemplateResult | string {
    const value = this.cellValue(col, row);
    if (col.render) return col.render(row, { value, rowIndex });
    return value === undefined || value === null ? '' : String(value);
  }

  private selectable(row: T): boolean {
    return !this.isRowDisabled?.(row) && (this.isRowSelectable ? this.isRowSelectable(row) : true);
  }

  private get filtersActive(): boolean {
    return !!this.search || Object.values(this.filters ?? {}).some((v) => !isEmpty(v));
  }

  private query(
    over: Partial<{ sort: PrismSort[]; filters: Filters; search: string; page: number; pageSize: number }> = {},
  ): PrismQuery {
    return {
      sort: this.sortList,
      filters: { ...this.filters },
      search: this.search,
      page: this.page,
      pageSize: this.pageSize,
      ...over,
    };
  }

  // ---------- requests ----------

  private requestSort(column: string, additive: boolean) {
    const previousSort = this.sortList;
    const cur = this.directionOf(column);
    const next: PrismSortDirection =
      cur === 'none'
        ? 'ascending'
        : cur === 'ascending'
          ? 'descending'
          : this.sortCycle === 'tri-state'
            ? 'none'
            : 'ascending';
    let sort: PrismSort[];
    if (this.multiSort && additive) {
      const rest = previousSort.filter((s) => s.column !== column);
      const idx = previousSort.findIndex((s) => s.column === column);
      if (next === 'none') sort = rest;
      else if (idx >= 0) sort = previousSort.map((s) => (s.column === column ? { column, direction: next } : s));
      else sort = [...rest, { column, direction: next }];
    } else sort = next === 'none' ? [] : [{ column, direction: next }];
    this.emit('prism-sort-change', { sort, previousSort, column, query: this.query({ sort }) });
  }

  private requestFilter(filters: Filters, search: string, column?: string) {
    const clean: Filters = {};
    for (const [k, v] of Object.entries(filters)) if (!isEmpty(v)) clean[k] = v;
    this.emit('prism-filter-change', {
      filters: clean,
      search,
      previousFilters: { ...this.filters },
      previousSearch: this.search,
      ...(column ? { column } : {}),
      query: this.query({ filters: clean, search, page: 1 }),
    });
  }

  private setFilterValue(column: string, value: unknown) {
    this.requestFilter({ ...this.filters, [column]: value }, this.search, column);
    // Resync controls the browser already changed: the shown value follows `filters`.
    this.requestUpdate();
  }

  private draft(key: string, value: string, commit: (v: string) => void) {
    this.drafts = { ...this.drafts, [key]: value };
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key);
        commit(value);
      }, DEBOUNCE),
    );
  }

  private flush(key: string, commit: (v: string) => void) {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    if (key in this.drafts) commit(this.drafts[key]!);
  }

  private commitSearch = (v: string) => {
    if (v !== this.search) this.requestFilter({ ...this.filters }, v);
  };

  private commitText(col: string) {
    return (v: string) => {
      if (v !== String(this.filters?.[col] ?? '')) this.setFilterValue(col, v);
    };
  }

  private clearFilters = () => {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    this.drafts = {};
    this.requestFilter({}, '');
  };

  private requestSelection(selected: string[], reason: 'row' | 'range' | 'all' | 'clear', allPagesSelected = false) {
    this.emit('prism-selection-change', {
      selected,
      previousSelected: [...this.selected],
      allPagesSelected,
      reason,
    });
    this.requestUpdate();
  }

  private toggleRow(row: T, index: number, shift: boolean) {
    if (!this.selectable(row)) return;
    const key = this.keyOf(row);
    const sel = new Set(this.selected);
    if (this.selection === 'single') {
      this.requestSelection(sel.has(key) ? [] : [key], 'row');
    } else if (shift && this.anchorIndex >= 0 && this.anchorIndex !== index) {
      const [a, b] = this.anchorIndex < index ? [this.anchorIndex, index] : [index, this.anchorIndex];
      for (const r of this.rows.slice(a, b + 1)) if (this.selectable(r)) sel.add(this.keyOf(r));
      this.requestSelection([...sel], 'range');
    } else {
      if (sel.has(key)) sel.delete(key);
      else sel.add(key);
      this.requestSelection([...sel], 'row');
    }
    this.anchorIndex = index;
  }

  private get visibleSelectable(): string[] {
    return this.rows.filter((r) => this.selectable(r)).map((r) => this.keyOf(r));
  }

  private toggleAll() {
    const keys = this.visibleSelectable;
    const sel = new Set(this.selected);
    const all = keys.length > 0 && keys.every((k) => sel.has(k));
    if (all) for (const k of keys) sel.delete(k);
    else for (const k of keys) sel.add(k);
    this.requestSelection([...sel], 'all');
  }

  private onCheckClick(e: MouseEvent, row: T, index: number) {
    // Controlled: the box does not toggle itself, `selected` decides.
    e.preventDefault();
    e.stopPropagation();
    this.toggleRow(row, index, e.shiftKey);
  }

  private onRowClick(e: MouseEvent, row: T) {
    if (!this.rowClick || this.isRowDisabled?.(row)) return;
    const path = e.composedPath();
    const interactive = path.find(
      (n) =>
        n instanceof HTMLElement &&
        /^(a|button|input|select|textarea|label|prism-[a-z-]+)$/.test(n.localName) &&
        n !== this,
    );
    if (interactive && (interactive as HTMLElement).closest?.('tr') !== null) return;
    this.emit('prism-action', { action: 'row', rowKey: this.keyOf(row) });
  }

  private onRowKeydown(e: KeyboardEvent, row: T) {
    if (this.grid || !this.rowClick || e.key !== 'Enter' || e.target !== e.currentTarget) return;
    e.preventDefault();
    this.emit('prism-action', { action: 'row', rowKey: this.keyOf(row) });
  }

  // ---------- inner pagination / select / sheet: stop and re-emit ----------

  private onPageChange = (e: CustomEvent<{ page: number; previousPage: number }>) => {
    e.stopPropagation();
    this.emit('prism-page-change', {
      page: e.detail.page,
      previousPage: this.page,
      query: this.query({ page: e.detail.page }),
    });
  };

  private onPageSizeChange = (e: CustomEvent<{ pageSize: number }>) => {
    e.stopPropagation();
    this.emit('prism-page-size-change', {
      pageSize: e.detail.pageSize,
      previousPageSize: this.pageSize,
      page: 1,
      query: this.query({ pageSize: e.detail.pageSize, page: 1 }),
    });
  };

  private onSortSelect = (e: CustomEvent<{ value: string | string[] }>) => {
    e.stopPropagation();
    const raw = Array.isArray(e.detail.value) ? (e.detail.value[0] ?? '') : e.detail.value;
    const [column, direction] = raw.split(':') as [string, PrismSortDirection | undefined];
    const previousSort = this.sortList;
    const sort: PrismSort[] = column && direction && direction !== 'none' ? [{ column, direction }] : [];
    this.emit('prism-sort-change', {
      sort,
      previousSort,
      column: column || previousSort[0]?.column || '',
      query: this.query({ sort }),
    });
    this.requestUpdate();
  };

  private innerOpen = (e: Event) => {
    e.stopPropagation();
    (e.target as HTMLElement & { open: boolean }).open = true;
  };
  private innerClose = (e: Event) => {
    e.stopPropagation();
    (e.target as HTMLElement & { open: boolean }).open = false;
  };

  private onFiltersButton = (e: Event) => {
    this.emit('prism-open-request', { reason: 'trigger', target: e.currentTarget as Element });
  };

  private onSheetClose = (e: CustomEvent<{ reason: never }>) => {
    e.stopPropagation();
    if (e.target !== e.currentTarget) return;
    const target = this.renderRoot.querySelector('[part="filters-button"]') ?? undefined;
    this.emit('prism-close-request', { reason: e.detail.reason, target });
  };

  // ---------- grid (APG Grid, ephemeral active cell) ----------

  private get gridRowKeys(): string[] {
    return [HEADER, ...this.rows.map((r) => this.keyOf(r))];
  }

  private get gridColKeys(): string[] {
    const cols = this.tableColumns.map((c) => c.key);
    return this.selection === 'none' ? cols : [SELECT_COL, ...cols];
  }

  private get activeCell(): Cell {
    const rows = this.gridRowKeys;
    const cols = this.gridColKeys;
    const a = this.active;
    if (a && rows.includes(a.row) && cols.includes(a.col)) return a;
    return { row: rows.length > 1 ? rows[1]! : HEADER, col: cols[0] ?? '' };
  }

  private cellEl(c: Cell): HTMLElement | null {
    const row = c.row === HEADER ? '[part="header-row"]' : `tr[data-key="${CSS.escape(c.row)}"]`;
    return this.renderRoot.querySelector<HTMLElement>(`${row} > [data-col="${CSS.escape(c.col)}"]`);
  }

  private async moveTo(c: Cell) {
    this.active = c;
    await this.updateComplete;
    this.cellEl(c)?.focus();
  }

  private onGridFocusin = (e: FocusEvent) => {
    const cell = (e.target as HTMLElement).closest?.('[data-col]') as HTMLElement | null;
    if (!cell) return;
    const tr = cell.parentElement as HTMLElement;
    const row = tr.getAttribute('part') === 'header-row' ? HEADER : (tr.dataset['key'] ?? '');
    const col = cell.dataset['col'] ?? '';
    if (this.active?.row !== row || this.active?.col !== col) this.active = { row, col };
  };

  private onGridKeydown = (e: KeyboardEvent) => {
    if (this.editing || (e.target as HTMLElement).localName === 'input') return;
    const rows = this.gridRowKeys;
    const cols = this.gridColKeys;
    const cur = this.activeCell;
    let r = rows.indexOf(cur.row);
    let c = cols.indexOf(cur.col);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const page = 5;
    switch (e.key) {
      case 'ArrowDown':
        r = Math.min(rows.length - 1, r + 1);
        break;
      case 'ArrowUp':
        r = Math.max(0, r - 1);
        break;
      case 'ArrowRight':
        c = rtl ? Math.max(0, c - 1) : Math.min(cols.length - 1, c + 1);
        break;
      case 'ArrowLeft':
        c = rtl ? Math.min(cols.length - 1, c + 1) : Math.max(0, c - 1);
        break;
      case 'Home':
        c = 0;
        if (e.ctrlKey) r = 0;
        break;
      case 'End':
        c = cols.length - 1;
        if (e.ctrlKey) r = rows.length - 1;
        break;
      case 'PageDown':
        r = Math.min(rows.length - 1, r + page);
        break;
      case 'PageUp':
        r = Math.max(0, r - page);
        break;
      case 'Enter':
      case 'F2':
        e.preventDefault();
        this.activateCell(cur, e.key);
        return;
      case ' ':
        if (cur.col === SELECT_COL) {
          e.preventDefault();
          if (cur.row === HEADER) {
            if (this.selection === 'multiple') this.toggleAll();
          } else {
            const i = this.rows.findIndex((x) => this.keyOf(x) === cur.row);
            if (i >= 0) this.toggleRow(this.rows[i]!, i, e.shiftKey);
          }
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    void this.moveTo({ row: rows[r]!, col: cols[c]! });
  };

  private activateCell(cur: Cell, key: string) {
    if (cur.row === HEADER) {
      const col = this.columns.find((x) => x.key === cur.col);
      if (col?.sortable && key === 'Enter') this.requestSort(col.key, false);
      return;
    }
    const row = this.rows.find((x) => this.keyOf(x) === cur.row);
    if (!row) return;
    const col = this.columns.find((x) => x.key === cur.col);
    if (col?.editable && !this.isRowDisabled?.(row)) {
      const v = this.cellValue(col, row);
      this.editing = { ...cur, value: v === undefined || v === null ? '' : String(v) };
      void this.updateComplete.then(() => {
        const input = this.cellEl(cur)?.querySelector('input');
        input?.focus();
        input?.select();
      });
      return;
    }
    if (key === 'Enter' && this.rowClick) this.emit('prism-action', { action: 'row', rowKey: cur.row });
  }

  private onEditKeydown = (e: KeyboardEvent) => {
    const ed = this.editing;
    if (!ed) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const row = this.rows.find((x) => this.keyOf(x) === ed.row);
      const col = this.columns.find((x) => x.key === ed.col);
      const value = (e.target as HTMLInputElement).value;
      this.editing = null;
      if (row && col) {
        const previousValue = this.cellValue(col, row);
        if (String(previousValue ?? '') !== value)
          this.emit('prism-cell-change', { rowKey: ed.row, columnKey: ed.col, value, previousValue });
      }
      void this.moveTo({ row: ed.row, col: ed.col });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.editing = null;
      void this.moveTo({ row: ed.row, col: ed.col });
    } else if (e.key === 'Tab') {
      this.editing = null;
    }
  };

  // ---------- lifecycle ----------

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (!this.hasUpdated) this.width = this.getBoundingClientRect().width;
    const active = (this.renderRoot as ShadowRoot | undefined)?.activeElement as HTMLElement | null | undefined;
    this.focusKey = active?.dataset['focus'] ?? '';
    if (this.hasUpdated && (changed.has('filters') || changed.has('search'))) {
      this.filterAnnouncePending = true;
      // Committed values replace the typed drafts that are not waiting for the debounce.
      const drafts = { ...this.drafts };
      for (const k of Object.keys(drafts)) if (!this.timers.has(k)) delete drafts[k];
      this.drafts = drafts;
    }
    if (changed.has('rows') && this.editing && !this.rows.some((r) => this.keyOf(r) === this.editing!.row))
      this.editing = null;
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const root = this.renderRoot as ShadowRoot;
    // Focus stays on the activated control; if it disappeared, fall back to the search, a filter or the table.
    if (this.focusKey && !root.activeElement) {
      const el =
        root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(this.focusKey)}"]`) ??
        root.querySelector<HTMLElement>('[data-focus-fallback]') ??
        root.querySelector<HTMLElement>('[part="sort-button"], [part="scroller"][tabindex="0"]');
      el?.focus();
    }
    const prev = changed.get('sort') as PrismSort[] | PrismSort | null | undefined;
    if (changed.has('sort') && prev !== undefined) {
      const before = JSON.stringify(
        (prev ? (Array.isArray(prev) ? prev : [prev]) : []).filter((s) => s.direction !== 'none'),
      );
      const first = this.sortList[0];
      if (first && before !== JSON.stringify(this.sortList)) {
        const col = this.columns.find((c) => c.key === first.column);
        PrismAnnouncer.announce(
          this.t('sortedBy', {
            column: col?.header ?? first.column,
            direction: this.t(first.direction === 'descending' ? 'descending' : 'ascending'),
          }),
        );
      }
    }
    if (
      this.filterAnnouncePending &&
      (changed.has('filters') || changed.has('search') || changed.has('rows') || changed.has('totalRows'))
    ) {
      clearTimeout(this.announceTimer);
      this.announceTimer = setTimeout(() => {
        this.filterAnnouncePending = false;
        PrismAnnouncer.announce(this.t('resultsCount', { count: this.totalRows || this.rows.length }));
      }, ANNOUNCE_DEBOUNCE);
    }
    this.measure();
  }

  // ---------- rendering ----------

  private renderSortIcon(dir: PrismSortDirection) {
    return html`<svg
      part="sort-icon"
      class="sort-icon"
      data-direction=${dir}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      ${dir === 'ascending' ? ICON_ASC : dir === 'descending' ? ICON_DESC : ICON_NONE}
    </svg>`;
  }

  /** Inner controls (pagination, "Sort by") keep their own notifications: only the table's requests reach the host. */
  private stopInner = (e: Event) => e.stopPropagation();

  private renderFilterControl(col: PrismColumn<T>, withLabel: boolean) {
    const name = this.t('filterColumn', { column: col.header });
    const f = this.filters?.[col.key];
    const focusKey = `filter:${col.key}`;
    const tab = this.grid ? '-1' : undefined;
    let control: TemplateResult;
    switch (col.filter) {
      case 'select':
        control = html`<select
          class="filter"
          data-focus=${focusKey}
          tabindex=${ifDefined(tab)}
          aria-label=${ifDefined(withLabel ? undefined : name)}
          .value=${live(String(f ?? ''))}
          @change=${(e: Event) => this.setFilterValue(col.key, (e.target as HTMLSelectElement).value)}
        >
          <option value="">${this.t('anyValue')}</option>
          ${(col.filterOptions ?? []).map((o) => html`<option value=${o.value} ?selected=${String(f ?? '') === o.value}>${o.label}</option>`)}
        </select>`;
        break;
      case 'date':
        control = html`<input
          class="filter"
          type="date"
          data-focus=${focusKey}
          tabindex=${ifDefined(tab)}
          aria-label=${ifDefined(withLabel ? undefined : name)}
          .value=${live(String(f ?? ''))}
          @change=${(e: Event) => this.setFilterValue(col.key, (e.target as HTMLInputElement).value)}
        />`;
        break;
      case 'range': {
        const r = (f ?? {}) as { min?: number; max?: number };
        const part = (which: 'min' | 'max') => {
          const key = `${col.key}:${which}`;
          const shown = this.drafts[key] ?? (r[which] ?? '').toString();
          const commit = (v: string) => {
            const n = v === '' ? undefined : Number(v);
            const next = { ...r, [which]: Number.isFinite(n) ? n : undefined };
            if (next[which] !== r[which]) this.setFilterValue(col.key, next);
          };
          return html`<input
            class="range filter"
            type="number"
            inputmode="decimal"
            data-focus=${`${focusKey}:${which}`}
            tabindex=${ifDefined(tab)}
            aria-label=${this.t(which === 'min' ? 'rangeMin' : 'rangeMax', { label: name })}
            placeholder=${this.t(which === 'min' ? 'rangeMinShort' : 'rangeMaxShort')}
            .value=${live(shown)}
            @input=${(e: Event) => this.draft(key, (e.target as HTMLInputElement).value, commit)}
            @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.flush(key, commit)}
          />`;
        };
        control = html`<span class="range-pair">${part('min')}${part('max')}</span>`;
        break;
      }
      default: {
        const shown = this.drafts[col.key] ?? String(f ?? '');
        const commit = this.commitText(col.key);
        control = html`<input
          class="filter"
          type="text"
          data-focus=${focusKey}
          tabindex=${ifDefined(tab)}
          aria-label=${ifDefined(withLabel ? undefined : name)}
          .value=${live(shown)}
          @input=${(e: Event) => this.draft(col.key, (e.target as HTMLInputElement).value, commit)}
          @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.flush(col.key, commit)}
        />`;
      }
    }
    return withLabel ? html`<label class="filter-field"><span>${name}</span>${control}</label>` : control;
  }

  private renderToolbar(cards: boolean) {
    const filterCols = this.shownColumns.filter((c) => c.filter);
    const sortCols = this.shownColumns.filter((c) => c.sortable);
    const first = this.sortList[0];
    const searchShown = this.drafts[SEARCH_KEY] ?? this.search;
    return html`<div part="toolbar" class="toolbar">
      <slot name="toolbar-start"></slot> ${
        this.globalSearch
          ? html`<input
              part="search"
              class="search"
              type="search"
              enterkeyhint="search"
              data-focus="search"
              data-focus-fallback
              aria-label=${this.t('search')}
              placeholder=${this.t('search')}
              .value=${live(searchShown)}
              @input=${(e: Event) => this.draft(SEARCH_KEY, (e.target as HTMLInputElement).value, this.commitSearch)}
              @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.flush(SEARCH_KEY, this.commitSearch)}
            />`
          : nothing
      }
      ${
        cards && sortCols.length
          ? html`<prism-select
              part="sort-select"
              class="sort-select"
              label=${this.t('sortBy')}
              .value=${first ? `${first.column}:${first.direction}` : ''}
              @prism-change=${this.onSortSelect}
              @prism-open-request=${this.innerOpen}
              @prism-close-request=${this.innerClose}
              @prism-open=${this.stopInner}
              @prism-close=${this.stopInner}
            >
              <prism-option value="">${this.t('sortNone')}</prism-option> ${sortCols.map(
                (c) =>
                  html`<prism-option value=${`${c.key}:ascending`}>${c.header}, ${this.t('ascending')}</prism-option>
                    <prism-option value=${`${c.key}:descending`}>${c.header}, ${this.t('descending')}</prism-option>`,
              )}
            </prism-select>`
          : nothing
      }
      ${
        cards && filterCols.length
          ? html`<button
                part="filters-button"
                class="button"
                type="button"
                data-focus="filters-button"
                aria-haspopup="dialog"
                aria-expanded=${this.filtersOpen ? 'true' : 'false'}
                @click=${this.onFiltersButton}
              >
                ${this.t('filters')}
              </button>
              <prism-modal
                class="filters-sheet"
                placement="bottom"
                heading=${this.t('filters')}
                ?open=${this.filtersOpen}
                @prism-close-request=${this.onSheetClose}
              >
                <div class="filter-stack">
                  ${filterCols.map((c) => this.renderFilterControl(c, true))}
                  ${
                    this.filtersActive
                      ? html`<button class="button" type="button" @click=${this.clearFilters}>
                          ${this.t('clearFilters')}
                        </button>`
                      : nothing
                  }
                </div>
              </prism-modal>`
          : nothing
      } <slot name="toolbar-end"></slot>
    </div>`;
  }

  private renderBulkBar() {
    if (this.selection === 'none' || (!this.selected.length && !this.allPagesSelected)) return nothing;
    const count = this.allPagesSelected ? this.totalRows || this.selected.length : this.selected.length;
    const keys = this.visibleSelectable;
    const allVisible = keys.length > 0 && keys.every((k) => this.selected.includes(k));
    const offerAll =
      this.selection === 'multiple' && allVisible && !this.allPagesSelected && this.totalRows > this.rows.length;
    return html`<div part="bulk-bar" class="bulk-bar">
      <span class="count">${this.t('selectedCount', { count })}</span> <slot name="bulk-actions"></slot> ${
        offerAll
          ? html`<button
              class="button link"
              type="button"
              data-focus="select-all-pages"
              @click=${() => this.requestSelection([...this.selected], 'all', true)}
            >
              ${this.t('selectAllPages', { count: this.totalRows })}
            </button>`
          : nothing
      }
      <button
        class="button link"
        type="button"
        data-focus="clear-selection"
        @click=${() => this.requestSelection([], 'clear', false)}
      >
        ${this.t('clearSelection')}
      </button>
    </div>`;
  }

  private renderCheckbox(row: T, index: number) {
    const key = this.keyOf(row);
    const disabled = !this.selectable(row);
    return html`<label class="hit">
      <input
        type="checkbox"
        class="check"
        data-focus=${`select:${key}`}
        tabindex=${ifDefined(this.grid ? '-1' : undefined)}
        aria-label=${this.t('selectRow', { label: this.labelOf(row) })}
        .checked=${live(this.selected.includes(key))}
        ?disabled=${disabled}
        @click=${(e: MouseEvent) => this.onCheckClick(e, row, index)}
      />
    </label>`;
  }

  private renderHeaderSelection() {
    const tab = this.grid ? (this.cellTab(HEADER, SELECT_COL) as string) : undefined;
    if (this.selection !== 'multiple')
      return html`<th
        part="header-cell selection-cell"
        class="selection"
        scope="col"
        data-col=${SELECT_COL}
        tabindex=${ifDefined(tab)}
      >
        <span class="sr-only">${this.t('selection')}</span>
      </th>`;
    const keys = this.visibleSelectable;
    const n = keys.filter((k) => this.selected.includes(k)).length;
    const all = keys.length > 0 && n === keys.length;
    return html`<th
      part="header-cell selection-cell"
      class="selection"
      scope="col"
      data-col=${SELECT_COL}
      tabindex=${ifDefined(tab)}
    >
      <label class="hit">
        <input
          type="checkbox"
          class="check"
          data-focus="select-all"
          tabindex=${ifDefined(this.grid ? '-1' : undefined)}
          aria-label=${this.t('selectAllRows')}
          .checked=${live(all)}
          .indeterminate=${live(n > 0 && !all)}
          ?disabled=${keys.length === 0}
          @click=${(e: MouseEvent) => {
            e.preventDefault();
            this.toggleAll();
          }}
        />
      </label>
    </th>`;
  }

  private cellTab(row: string, col: string): string | undefined {
    if (!this.grid) return undefined;
    const a = this.activeCell;
    return a.row === row && a.col === col ? '0' : '-1';
  }

  private renderHeaderCell(col: PrismColumn<T>) {
    const dir = this.directionOf(col.key);
    const style = [col.width ? `inline-size:${col.width}` : '', col.minWidth ? `min-inline-size:${col.minWidth}` : '']
      .filter(Boolean)
      .join(';');
    return html`<th
      part="header-cell"
      scope="col"
      class=${this.stickyClass(col)}
      data-col=${col.key}
      data-align=${col.align ?? 'start'}
      style=${ifDefined(style || undefined)}
      title=${ifDefined(col.headerTooltip)}
      aria-sort=${ifDefined(col.sortable ? dir : undefined)}
      tabindex=${ifDefined(this.cellTab(HEADER, col.key))}
    >
      ${
        col.sortable
          ? html`<button
              part="sort-button"
              class="sort-button"
              type="button"
              data-focus=${`sort:${col.key}`}
              tabindex=${ifDefined(this.grid ? '-1' : undefined)}
              @click=${(e: MouseEvent) => this.requestSort(col.key, e.shiftKey)}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === 'Enter' && e.shiftKey) {
                  e.preventDefault();
                  this.requestSort(col.key, true);
                }
              }}
            >
              <span>${col.header}</span>${this.renderSortIcon(dir)}
            </button>`
          : col.header
      }
    </th>`;
  }

  private stickyClass(col: PrismColumn<T>): string {
    const first = this.tableColumns[0];
    if (col.sticky === 'start' || (this.below && col === first && (col.primary || this.responsive !== 'priority')))
      return 'sticky-start';
    if (col.sticky === 'end') return 'sticky-end';
    return '';
  }

  private renderBody(cols: PrismColumn<T>[], span: number, rowOffset: number) {
    if (!this.rows.length) {
      if (this.loading)
        return html`${[0, 1, 2].map(
          () =>
            html`<tr class="skeleton-row" aria-hidden="true">
              <td colspan=${span}><span class="skeleton"></span></td>
            </tr>`,
        )}`;
      return html`<tr>
        <td colspan=${span}>${this.renderEmpty()}</td>
      </tr>`;
    }
    const hiddenCols = this.hiddenByPriority;
    return repeat(
      this.rows,
      (r) => this.keyOf(r),
      (row, i) => {
        const key = this.keyOf(row);
        const selected = this.selected.includes(key) || this.allPagesSelected;
        const disabled = !!this.isRowDisabled?.(row);
        const open = this.expanded.has(key);
        const main = html`<tr
          part="row"
          data-key=${key}
          class=${[selected ? 'selected' : '', disabled ? 'disabled' : '', this.rowClick ? 'clickable' : ''].join(' ')}
          aria-selected=${ifDefined(this.grid && this.selection !== 'none' ? String(selected) : undefined)}
          aria-disabled=${ifDefined(disabled ? 'true' : undefined)}
          aria-rowindex=${ifDefined(rowOffset ? rowOffset + i + 1 : undefined)}
          tabindex=${ifDefined(this.rowClick && !this.grid ? '0' : undefined)}
          @click=${(e: MouseEvent) => this.onRowClick(e, row)}
          @keydown=${(e: KeyboardEvent) => this.onRowKeydown(e, row)}
        >
          ${
            this.selection !== 'none'
              ? html`<td
                  part="selection-cell"
                  class="selection"
                  data-col=${SELECT_COL}
                  tabindex=${ifDefined(this.cellTab(key, SELECT_COL))}
                >
                  ${this.renderCheckbox(row, i)}
                </td>`
              : nothing
          }
          ${cols.map((col, ci) => {
            const ed = this.editing && this.editing.row === key && this.editing.col === col.key;
            return html`<td
              part="cell"
              class=${this.stickyClass(col)}
              data-col=${col.key}
              data-align=${col.align ?? 'start'}
              tabindex=${ifDefined(this.cellTab(key, col.key))}
            >
              ${
                ed
                  ? html`<input
                      class="edit"
                      aria-label=${col.header}
                      .value=${this.editing!.value}
                      @keydown=${this.onEditKeydown}
                      @blur=${() => {
                        if (this.editing?.row === key) this.editing = null;
                      }}
                    />`
                  : this.cellContent(col, row, i)
              }
              ${
                hiddenCols.length && ci === cols.length - 1
                  ? html`<button
                      part="row-actions"
                      class="details-button"
                      type="button"
                      data-focus=${`details:${key}`}
                      aria-expanded=${open ? 'true' : 'false'}
                      aria-label=${this.t('rowDetails', { label: this.labelOf(row) })}
                      @click=${(e: Event) => {
                        e.stopPropagation();
                        const next = new Set(this.expanded);
                        if (open) next.delete(key);
                        else next.add(key);
                        this.expanded = next;
                      }}
                    >
                      ${this.renderSortIcon(open ? 'ascending' : 'descending')}
                    </button>`
                  : nothing
              }
            </td>`;
          })}
        </tr>`;
        if (!open || !hiddenCols.length) return main;
        return html`${main}
          <tr class="details-row" data-details=${key}>
            <td colspan=${span}>
              <dl class="details">
                ${hiddenCols.map(
                  (c) =>
                    html`<div class="field">
                      <dt>${c.header}</dt>
                      <dd>${this.cellContent(c, row, i)}</dd>
                    </div>`,
                )}
              </dl>
            </td>
          </tr>`;
      },
    );
  }

  private renderEmpty() {
    const filtered = this.filtersActive;
    return html`<div part="empty" class="state">
      <slot name="empty">${filtered ? this.t('noResults') : this.t('noData')}</slot> ${
        filtered
          ? html`<button class="button" type="button" data-focus="clear-filters" @click=${this.clearFilters}>
              ${this.t('clearFilters')}
            </button>`
          : nothing
      }
    </div>`;
  }

  private renderTable() {
    const cols = this.tableColumns;
    const span = cols.length + (this.selection === 'none' ? 0 : 1);
    const hasFilters = cols.some((c) => c.filter);
    const partial = this.totalRows > this.rows.length;
    const headerRows = hasFilters ? 2 : 1;
    const rowOffset = partial ? headerRows + (Math.max(1, this.page) - 1) * this.pageSize : 0;
    const editable = this.columns.some((c) => c.editable);
    const name = this.caption;
    return html`<div
      part="scroller"
      class="scroller"
      role=${ifDefined(this.scrollable ? 'region' : undefined)}
      aria-label=${ifDefined(this.scrollable ? name : undefined)}
      tabindex=${ifDefined(this.scrollable ? '0' : undefined)}
    >
      <table
        part="table"
        class="table"
        role=${ifDefined(this.grid ? 'grid' : undefined)}
        aria-busy=${this.loading ? 'true' : 'false'}
        aria-rowcount=${ifDefined(partial ? this.totalRows + headerRows : undefined)}
        aria-multiselectable=${ifDefined(this.grid && this.selection === 'multiple' ? 'true' : undefined)}
        aria-readonly=${ifDefined(this.grid && !editable ? 'true' : undefined)}
        @keydown=${this.grid ? this.onGridKeydown : undefined}
        @focusin=${this.grid ? this.onGridFocusin : undefined}
      >
        <caption class=${this.captionHidden ? 'sr-only' : 'caption'}>
          ${name}
        </caption>
        <thead>
          <tr part="header-row" aria-rowindex=${ifDefined(partial ? 1 : undefined)}>
            ${this.selection !== 'none' ? this.renderHeaderSelection() : nothing}
            ${cols.map((c) => this.renderHeaderCell(c))}
          </tr>
          ${
            hasFilters && !this.grid
              ? html`<tr part="filter-row" class="filter-row" aria-rowindex=${ifDefined(partial ? 2 : undefined)}>
                  ${this.selection !== 'none' ? html`<td class="selection"></td>` : nothing}
                  ${cols.map((c) => html`<td class=${this.stickyClass(c)}>${c.filter ? this.renderFilterControl(c, false) : nothing}</td>`)}
                </tr>`
              : nothing
          }
        </thead>
        <tbody>
          ${this.renderBody(cols, span, rowOffset)}
        </tbody>
      </table>
    </div>`;
  }

  private renderCards() {
    const title = this.titleColumn;
    const fields = this.shownColumns.filter((c) => c !== title && c.cardRole !== 'hidden');
    if (!this.rows.length)
      return this.loading ? html`<div class="skeleton card-skeleton" aria-hidden="true"></div>` : this.renderEmpty();
    return html`<ul
      part="card-list"
      class="card-list"
      aria-label=${this.caption}
      aria-busy=${this.loading ? 'true' : 'false'}
    >
      ${repeat(
        this.rows,
        (r) => this.keyOf(r),
        (row, i) => {
          const key = this.keyOf(row);
          const selected = this.selected.includes(key) || this.allPagesSelected;
          return html`<li
            part="card"
            class=${['card', selected ? 'selected' : '', this.rowClick ? 'clickable' : ''].join(' ')}
            data-key=${key}
            aria-labelledby=${`card-title-${i}`}
            tabindex=${ifDefined(this.rowClick ? '0' : undefined)}
            @click=${(e: MouseEvent) => this.onRowClick(e, row)}
            @keydown=${(e: KeyboardEvent) => this.onRowKeydown(e, row)}
          >
            <div class="card-head">
              ${this.selection !== 'none' ? this.renderCheckbox(row, i) : nothing}
              <span part="card-title" class="card-title" id=${`card-title-${i}`}>
                ${title ? this.cellContent(title, row, i) : key}
              </span>
            </div>
            <dl class="card-fields">
              ${fields.map(
                (c) =>
                  html`<div part="card-field" class="field" data-col=${c.key}>
                    <dt>${c.header}</dt>
                    <dd>${this.cellContent(c, row, i)}</dd>
                  </div>`,
              )}
            </dl>
          </li>`;
        },
      )}
    </ul>`;
  }

  private renderFooter() {
    const total = this.totalRows || this.rows.length;
    if (!total) return nothing;
    const page = Math.max(1, this.page);
    const start = Math.min(total, (page - 1) * this.pageSize + 1);
    const end = Math.min(total, start + Math.max(this.rows.length, 1) - 1);
    return html`<div part="footer" class="footer">
      <span class="range">${this.t('rowRange', { start, end, total })}</span>
      <prism-pagination
        class="pagination"
        .page=${page}
        .totalItems=${total}
        .pageSize=${this.pageSize}
        .pageSizes=${this.pageSizes}
        ?show-page-size=${this.pageSizes.length > 0}
        .strings=${this.strings}
        @prism-page-change=${this.onPageChange}
        @prism-page-size-change=${this.onPageSizeChange}
        @prism-navigate=${this.stopInner}
        @prism-invalid=${this.stopInner}
        @prism-open=${this.stopInner}
        @prism-close=${this.stopInner}
        @prism-change=${this.stopInner}
      ></prism-pagination>
    </div>`;
  }

  override render() {
    const cards = this.layout === 'cards';
    const toolbar = this.globalSearch || cards || this.querySelector('[slot="toolbar-start"], [slot="toolbar-end"]');
    return html`<div part="base" class=${['base', this.below ? 'below' : '', cards ? 'cards' : ''].join(' ')}>
      ${toolbar ? this.renderToolbar(cards) : nothing} ${this.renderBulkBar()}
      ${this.loading ? html`<div part="loading" class="sr-only" role="status">${this.t('loading')}</div>` : nothing}
      ${
        this.errorText
          ? html`<div part="error" class="state error" role="alert">
              <slot name="error">${this.errorText}</slot>
              <button class="button" type="button" data-focus="retry" @click=${() => this.emit('prism-retry', {})}>
                ${this.t('retry')}
              </button>
            </div>`
          : cards
            ? this.renderCards()
            : this.renderTable()
      }
      ${this.errorText ? nothing : this.renderFooter()}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-datatable': PrismDatatable;
  }
}
