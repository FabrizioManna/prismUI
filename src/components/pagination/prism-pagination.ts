import { html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismSize } from '../../core/types.js';
import '../icon/define.js';
import '../select/define.js';
import styles from './prism-pagination.css?inline';

const BELOW_SM = '(max-width: 639.98px)';
const DEFAULT_PAGE_SIZES = [10, 20, 50, 100];

type Item = { key: string; page?: number };

const numberList = {
  fromAttribute: (v: string | null) =>
    (v ?? '')
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  toAttribute: (v: number[]) => v.join(','),
};

/**
 * Pagination. Controlled: every control only emits `prism-page-change { page, previousPage }` (not cancelable);
 * the current page (`aria-current="page"`) changes when the owner sets `page`. The rows-per-page selector emits
 * `prism-page-size-change { pageSize, previousPageSize, page: 1 }`. "Go to page" commits on `Enter`/`change`;
 * a value out of range emits `prism-invalid { input, reason: 'range' }` and no page change.
 *
 * Previous/next (and first/last) at the edges have `aria-disabled="true"`, stay focusable and emit nothing. Focus
 * stays on the activated control after the re-render; if that control disappears it moves to the current page.
 *
 * With `href-template` (`?page={page}`) the controls are real links: a plain click emits `prism-page-change` and
 * then `prism-navigate { href, originalEvent }` (cancelable: an SPA router calls `preventDefault()`).
 *
 * Mobile first: below `sm` the variant is `simple` (previous, "Page 3 of 12", next) with touch-size controls.
 *
 * @summary Accessible glass pagination.
 * @fires prism-page-change - Proposed page: `{ page, previousPage }`.
 * @fires prism-page-size-change - Proposed page size: `{ pageSize, previousPageSize, page: 1 }`.
 * @fires prism-invalid - "Go to page" value not valid: `{ input, reason: 'range' }`.
 * @fires prism-navigate - `href-template` link activated: `{ href, originalEvent }` (cancelable).
 * @csspart base - The `<nav>` landmark.
 * @csspart list - Container of the page controls.
 * @csspart prev - Previous page control.
 * @csspart next - Next page control.
 * @csspart first - First page control (`show-first-last`).
 * @csspart last - Last page control (`show-first-last`).
 * @csspart page - Page number control.
 * @csspart ellipsis - Non-interactive gap marker.
 * @csspart summary - "Page 3 of 12".
 * @csspart page-size - Rows-per-page `prism-select`.
 * @csspart jump - "Go to page" input.
 * @cssprop --prism-pagination-gap - Gap between controls.
 * @cssprop --prism-pagination-item-size - Minimum control size.
 * @cssprop --prism-pagination-current-bg - Current page background.
 * @cssprop --prism-pagination-current-color - Current page text colour.
 */
export class PrismPagination extends PrismElement {
  static override tagName = 'prism-pagination';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state: current page (1-based). */
  @property({ type: Number, reflect: true }) page = 1;
  /** Number of pages; when 0 it is computed from `total-items` and `page-size`. */
  @property({ type: Number, attribute: 'page-count' }) pageCount = 0;
  @property({ type: Number, attribute: 'total-items' }) totalItems = 0;
  /** Controlled state: rows per page. */
  @property({ type: Number, attribute: 'page-size' }) pageSize = 10;
  /** Options of the rows-per-page selector (shown when not empty or with `show-page-size`). */
  @property({ attribute: 'page-sizes', converter: numberList }) pageSizes: number[] = [];
  @property({ type: Number, attribute: 'sibling-count' }) siblingCount = 1;
  @property({ reflect: true }) variant: 'full' | 'simple' = 'full';
  @property({ reflect: true }) size: PrismSize = 'md';
  @property({ attribute: 'href-template' }) hrefTemplate = '';
  @property({ type: Boolean, attribute: 'show-first-last' }) showFirstLast = false;
  @property({ type: Boolean, attribute: 'show-page-size' }) showPageSize = false;
  @property({ type: Boolean, attribute: 'show-jump' }) showJump = false;
  @property({ type: Boolean, attribute: 'show-summary' }) showSummary = false;
  @property() label = '';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private focusKey = '';
  private jumpCommitted = '';

  /** Effective page count (at least 1). */
  get pages(): number {
    if (this.pageCount > 0) return Math.floor(this.pageCount);
    if (this.totalItems > 0 && this.pageSize > 0) return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
    return 1;
  }
  private get current(): number {
    return Math.min(Math.max(1, Math.round(this.page) || 1), this.pages);
  }
  private get effectiveVariant(): 'full' | 'simple' {
    return this.belowSm.matches ? 'simple' : this.variant;
  }

  private items(): Item[] {
    const total = this.pages;
    const cur = this.current;
    const sib = Math.max(0, Math.floor(this.siblingCount));
    const set = new Set<number>([1, total]);
    for (let p = cur - sib; p <= cur + sib; p++) if (p >= 1 && p <= total) set.add(p);
    const sorted = [...set].sort((a, b) => a - b);
    const out: Item[] = [];
    let prev = 0;
    for (const p of sorted) {
      if (p - prev === 2) out.push({ key: `p${p - 1}`, page: p - 1 });
      else if (p - prev > 2) out.push({ key: prev === 1 ? 'gap-start' : 'gap-end' });
      out.push({ key: `p${p}`, page: p });
      prev = p;
    }
    return out;
  }

  private hrefFor(page: number): string {
    return this.hrefTemplate.replaceAll('{page}', String(page));
  }

  private activate(target: number, e: MouseEvent) {
    const previousPage = this.current;
    const disabled = target < 1 || target > this.pages || target === previousPage;
    if (disabled) {
      if (this.hrefTemplate) e.preventDefault();
      return;
    }
    if (this.hrefTemplate && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    this.emit('prism-page-change', { page: target, previousPage });
    if (this.hrefTemplate && !this.emit('prism-navigate', { href: this.hrefFor(target), originalEvent: e }))
      e.preventDefault();
  }

  private control(
    part: string,
    key: string,
    target: number,
    label: string,
    content: TemplateResult | string,
    edge = false,
  ) {
    const cur = this.current;
    const isCurrent = part === 'page' && target === cur;
    const disabled = edge && (target < 1 || target > this.pages || target === cur);
    const onClick = (e: MouseEvent) => this.activate(target, e);
    if (this.hrefTemplate && !disabled)
      return html`<a
        part=${isCurrent ? `${part} current` : part}
        class="item"
        data-key=${key}
        href=${this.hrefFor(target)}
        aria-label=${label}
        aria-current=${isCurrent ? 'page' : nothing}
        @click=${onClick}
        >${content}</a
      >`;
    if (this.hrefTemplate)
      return html`<span
        part=${part}
        class="item"
        data-key=${key}
        role="link"
        tabindex="0"
        aria-disabled="true"
        aria-label=${label}
        >${content}</span
      >`;
    return html`<button
      part=${isCurrent ? `${part} current` : part}
      class="item"
      type="button"
      data-key=${key}
      aria-label=${label}
      aria-current=${isCurrent ? 'page' : nothing}
      aria-disabled=${disabled ? 'true' : nothing}
      @click=${onClick}
    >
      ${content}
    </button>`;
  }

  private icon(name: string) {
    return html`<prism-icon class="chevron" name=${`prism:${name}`}></prism-icon>`;
  }

  private onJumpKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.commitJump(e.target as HTMLInputElement);
    }
  };
  private onJumpInput = () => {
    this.jumpCommitted = '';
  };
  private commitJump(input: HTMLInputElement) {
    const raw = input.value.trim();
    if (!raw || raw === this.jumpCommitted) return;
    this.jumpCommitted = raw;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > this.pages) {
      this.emit('prism-invalid', { input: raw, reason: 'range' });
      return;
    }
    if (n !== this.current) this.emit('prism-page-change', { page: n, previousPage: this.current });
  }

  private onPageSizeChange = (e: CustomEvent<{ value: string | string[] }>) => {
    e.stopPropagation();
    const v = Number(Array.isArray(e.detail.value) ? e.detail.value[0] : e.detail.value);
    if (!v || v === this.pageSize) return;
    this.emit('prism-page-size-change', { pageSize: v, previousPageSize: this.pageSize, page: 1 });
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const active = (this.renderRoot as ShadowRoot | undefined)?.activeElement as HTMLElement | null | undefined;
    this.focusKey = active?.dataset['key'] ?? '';
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    // Keep focus on the activated control; if it disappeared, move it to the current page.
    const root = this.renderRoot as ShadowRoot;
    if (this.focusKey && !root.activeElement) {
      const el =
        root.querySelector<HTMLElement>(`[data-key="${this.focusKey}"]`) ??
        root.querySelector<HTMLElement>('[aria-current="page"]') ??
        root.querySelector<HTMLElement>('[data-key="next"]');
      el?.focus();
    }
    const prevPage = changed.get('page') as number | undefined;
    if (changed.has('page') && prevPage !== undefined && prevPage !== this.page)
      PrismAnnouncer.announce(this.localize.term('pageOf', { page: this.current, total: this.pages }));
  }

  override render() {
    const t = (k: keyof PrismStrings, v?: Record<string, string | number>) => this.localize.term(k, v);
    const cur = this.current;
    const total = this.pages;
    const simple = this.effectiveVariant === 'simple';
    const summary = t('pageOf', { page: cur, total });
    const sizes = this.pageSizes.length ? this.pageSizes : DEFAULT_PAGE_SIZES;
    const showSizes = this.showPageSize || this.pageSizes.length > 0;
    return html`<nav
      part="base"
      class=${this.belowSm.matches ? 'base below-sm' : 'base'}
      aria-label=${this.label || t('pagination')}
    >
      <div part="list" class="list">
        ${this.showFirstLast && !simple ? this.control('first', 'first', 1, t('firstPage'), this.icon('chevrons-left'), true) : nothing}
        ${this.control('prev', 'prev', cur - 1, t('previousPage'), this.icon('chevron-left'), true)}
        ${
          simple
            ? html`<span part="summary" class="summary">${summary}</span>`
            : repeat(
                this.items(),
                (i) => i.key,
                (i) =>
                  i.page === undefined
                    ? html`<span part="ellipsis" class="ellipsis" aria-hidden="true">…</span>`
                    : this.control('page', i.key, i.page, t('page', { page: i.page }), String(i.page)),
              )
        }
        ${this.control('next', 'next', cur + 1, t('nextPage'), this.icon('chevron-right'), true)}
        ${this.showFirstLast && !simple ? this.control('last', 'last', total, t('lastPage'), this.icon('chevrons-right'), true) : nothing}
        ${this.showSummary && !simple ? html`<span part="summary" class="summary">${summary}</span>` : nothing}
      </div>
      ${
        showSizes || this.showJump
          ? html`<div class="extras">
              ${
                showSizes
                  ? html`<prism-select
                      part="page-size"
                      class="page-size"
                      size=${this.size}
                      label=${t('rowsPerPage')}
                      .value=${String(this.pageSize)}
                      @prism-change=${this.onPageSizeChange}
                      @prism-open-request=${(e: Event) => {
                        e.stopPropagation();
                        (e.target as HTMLElement & { open: boolean }).open = true;
                      }}
                      @prism-close-request=${(e: Event) => {
                        e.stopPropagation();
                        (e.target as HTMLElement & { open: boolean }).open = false;
                      }}
                    >
                      ${sizes.map((s) => html`<prism-option value=${String(s)}>${s}</prism-option>`)}
                    </prism-select>`
                  : nothing
              }
              ${
                this.showJump
                  ? html`<label class="jump-label"
                      >${t('goToPage')}
                      <input
                        part="jump"
                        class="jump"
                        type="number"
                        inputmode="numeric"
                        enterkeyhint="go"
                        min="1"
                        max=${total}
                        @keydown=${this.onJumpKeydown}
                        @input=${this.onJumpInput}
                        @change=${(e: Event) => this.commitJump(e.target as HTMLInputElement)}
                    /></label>`
                  : nothing
              }
            </div>`
          : nothing
      }
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-pagination': PrismPagination;
  }
}
