import { html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { BREAKPOINTS, type PrismBreakpoint } from '../../core/breakpoints.js';
import type { PrismOverlayReason, PrismOverlayRequestDetail, PrismActionDetail } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismBreadcrumbItem } from './prism-breadcrumb-item.js';
import '../icon/define.js';
import '../menu/define.js';
import styles from './prism-breadcrumb.css?inline';

export interface PrismBreadcrumbEntry {
  label: string;
  href?: string;
  current?: boolean;
}

interface Entry extends PrismBreadcrumbEntry {
  index: number;
}

/**
 * Breadcrumb (APG Breadcrumb): `<nav aria-label>` + `<ol>`, the current page (`current`, default the last level)
 * with `aria-current="page"`, separators `aria-hidden` and mirrored in RTL. Levels come from `prism-breadcrumb-item`
 * children or from the `items` property.
 *
 * Controlled: with `max-items` the middle levels collapse into a "…" button that opens a `prism-menu` shown from
 * `overflow-open`; the button, Esc, a click outside and choosing a level emit cancelable `prism-open-request` /
 * `prism-close-request` (re-emitted by the breadcrumb, which also notifies `prism-open` / `prism-close`). Activating
 * a level emits the cancelable `prism-navigate { href, index, originalEvent }` (an SPA router calls `preventDefault()`).
 *
 * Mobile first, on its own width: below `compact-below` (default `sm`) `mobile="back"` shows only the link to the
 * parent level ("‹ Parent", ≥ target size), `mobile="collapsed"` first level + "…" + current.
 *
 * @summary Accessible breadcrumb.
 * @slot - `prism-breadcrumb-item` elements (data; rendered by the breadcrumb).
 * @slot separator - Custom separator: its text is repeated between levels (decorative).
 * @fires prism-navigate - A level was activated `{ href, index, originalEvent }` (cancelable).
 * @fires prism-open-request - "…" asks to open the menu of hidden levels `{ reason }` (cancelable).
 * @fires prism-close-request - Asks to close it `{ reason }` (cancelable).
 * @fires prism-open - `overflow-open` became true `{ reason }`.
 * @fires prism-close - `overflow-open` became false `{ reason }`.
 * @csspart nav - The `<nav>` (alias `base`).
 * @csspart list - The `<ol>`.
 * @csspart item - Each `<li>`.
 * @csspart link - Each link (alias `back` for the compact parent link).
 * @csspart current - The current page.
 * @csspart separator - Separators (`aria-hidden`).
 * @csspart overflow-button - The "…" button.
 * @cssprop --prism-breadcrumb-gap - Gap around separators.
 * @cssprop --prism-breadcrumb-separator-color - Separator colour.
 * @cssprop --prism-breadcrumb-link-color - Link colour (`--prism-color-link`).
 */
export class PrismBreadcrumb extends PrismElement {
  static override tagName = 'prism-breadcrumb';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Accessible name (default: i18n "Breadcrumb"). */
  @property() label = '';
  /** Alternative to the children. */
  @property({ attribute: false }) items: PrismBreadcrumbEntry[] = [];
  @property({ reflect: true }) separator: 'chevron' | 'slash' = 'chevron';
  /** Maximum shown levels (0 = no collapse): first, "…", then the last `max-items - 1`. */
  @property({ type: Number, attribute: 'max-items' }) maxItems = 0;
  @property({ reflect: true }) size: 'sm' | 'md' = 'md';
  /** The current page is a link too (still `aria-current="page"`). */
  @property({ type: Boolean, attribute: 'current-as-link' }) currentAsLink = false;
  /** Breakpoint name (own width) below which the compact form is used. */
  @property({ attribute: 'compact-below' }) compactBelow: PrismBreakpoint = 'sm';
  @property() mobile: 'back' | 'collapsed' = 'back';
  /** Controlled: menu of the collapsed levels. */
  @property({ type: Boolean, reflect: true, attribute: 'overflow-open' }) overflowOpen = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  @state() private compact = true;
  private readonly localize = new LocalizeController(this);
  private resizeObserver?: ResizeObserver;
  private mutationObserver?: MutationObserver;
  private lastReason: PrismOverlayReason | undefined;
  private reasonToken = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    this.resizeObserver = new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(this);
    this.mutationObserver = new MutationObserver(() => this.requestUpdate());
    this.mutationObserver.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'current'],
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    this.mutationObserver?.disconnect();
  }

  private measure() {
    const compact = this.getBoundingClientRect().width < (BREAKPOINTS[this.compactBelow] ?? BREAKPOINTS.sm);
    if (compact !== this.compact) this.compact = compact;
  }

  private get entries(): Entry[] {
    const list: PrismBreadcrumbEntry[] = this.items?.length
      ? this.items
      : Array.from(this.children)
          .filter((c): c is PrismBreadcrumbItem => c.localName === 'prism-breadcrumb-item')
          .map((c) => ({ label: c.label, href: c.href, current: c.current }));
    return list.map((e, index) => ({ ...e, index }));
  }

  private currentIndex(entries: Entry[]): number {
    const i = entries.findIndex((e) => e.current);
    return i >= 0 ? i : entries.length - 1;
  }

  private term(key: keyof PrismStrings, values?: Record<string, string | number>) {
    return this.localize.term(key, values);
  }

  /** Same rule as the navbar: a request's reason is used only if the owner applies it in the same update. */
  private withReason(reason: PrismOverlayReason, emitRequest: () => void) {
    this.lastReason = reason;
    const token = ++this.reasonToken;
    emitRequest();
    // Valid for the owner's synchronous or microtask response (same update cycle), then dropped.
    void Promise.resolve()
      .then(() => this.updateComplete)
      .then(() => {
        if (token === this.reasonToken) this.lastReason = undefined;
      });
  }

  private onMenuRequest(event: CustomEvent<PrismOverlayRequestDetail>) {
    event.stopPropagation();
    const type = event.type as 'prism-open-request' | 'prism-close-request';
    this.withReason(event.detail.reason, () => this.emit(type, event.detail));
  }

  private stop(event: Event) {
    event.stopPropagation();
  }

  private navigate(entry: Entry, originalEvent: Event): boolean {
    return this.emit('prism-navigate', { href: entry.href ?? '', index: entry.index, originalEvent });
  }

  private onLinkClick(event: MouseEvent, entry: Entry) {
    if (!entry.href) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!this.navigate(entry, event)) event.preventDefault();
  }

  /** A level chosen in the overflow menu (menu items are not links). */
  private onMenuAction(event: CustomEvent<PrismActionDetail>) {
    event.stopPropagation();
    const entry = this.entries[Number(event.detail.value)];
    if (!entry?.href) return;
    if (this.navigate(entry, event)) location.assign(entry.href);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!this.hasUpdated || changed.has('compactBelow')) this.measure();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('overflowOpen') && changed.get('overflowOpen') !== undefined) {
      const reason = this.lastReason ?? 'property';
      this.lastReason = undefined;
      this.emit(this.overflowOpen ? 'prism-open' : 'prism-close', { reason });
    }
  }

  private separatorTpl() {
    // A slot can be filled only once: the custom separator's text is copied into every position.
    const custom = this.querySelector(':scope > [slot="separator"]')?.textContent?.trim();
    return html`<span part="separator" class="separator" aria-hidden="true"
      >${
        custom
          ? custom
          : this.separator === 'slash'
            ? '/'
            : html`<prism-icon class="chevron" name="prism:chevron-right"></prism-icon>`
      }</span
    >`;
  }

  private levelTpl(entry: Entry, isCurrent: boolean, isFirst: boolean): TemplateResult {
    const sep = isFirst ? nothing : this.separatorTpl();
    if (isCurrent && !(this.currentAsLink && entry.href))
      return html`<li part="item" class="item">
        ${sep}<span part="current" class="current" aria-current="page">${entry.label}</span>
      </li>`;
    if (!entry.href) return html`<li part="item" class="item">${sep}<span class="text">${entry.label}</span></li>`;
    return html`<li part="item" class="item">
      ${sep}<a
        part=${isCurrent ? 'link current' : 'link'}
        class="link focus-ring"
        href=${entry.href}
        aria-current=${isCurrent ? 'page' : nothing}
        @click=${(e: MouseEvent) => this.onLinkClick(e, entry)}
        >${entry.label}</a
      >
    </li>`;
  }

  private overflowTpl(hidden: Entry[]): TemplateResult {
    return html`<li part="item" class="item">
      ${this.separatorTpl()}<prism-menu
        class="overflow"
        .open=${this.overflowOpen}
        label=${this.term('showPath')}
        @prism-open-request=${this.onMenuRequest}
        @prism-close-request=${this.onMenuRequest}
        @prism-open=${this.stop}
        @prism-close=${this.stop}
        @prism-action=${this.onMenuAction}
      >
        <button
          slot="trigger"
          part="overflow-button"
          class="overflow-button focus-ring"
          type="button"
          aria-label=${this.term('showPath')}
        >
          <span aria-hidden="true">…</span>
        </button>
        ${hidden.map((e) => html`<prism-menu-item value=${String(e.index)}>${e.label}</prism-menu-item>`)}
      </prism-menu>
    </li>`;
  }

  override render() {
    const entries = this.entries;
    const cur = this.currentIndex(entries);
    const label = this.label || this.term('breadcrumb');
    let body: TemplateResult | TemplateResult[];
    if (this.compact && this.mobile === 'back' && cur > 0) {
      const parent = entries[cur - 1]!;
      body = html`<li part="item" class="item">
        ${
          parent.href
            ? html`<a
                part="link back"
                class="link back focus-ring"
                href=${parent.href}
                @click=${(e: MouseEvent) => this.onLinkClick(e, parent)}
                ><prism-icon class="back-icon chevron" name="prism:chevron-left" aria-hidden="true"></prism-icon
                ><span class="sr-only">${this.term('backTo', { label: parent.label })}</span
                ><span aria-hidden="true">${parent.label}</span></a
              >`
            : html`<span class="text">${parent.label}</span>`
        }
      </li>`;
    } else {
      // Compact `collapsed`: first + "…" + current.
      const max = this.compact ? 3 : this.maxItems;
      const collapse = max > 0 && entries.length > max && entries.length > 2;
      if (!collapse) body = entries.map((e, i) => this.levelTpl(e, i === cur, i === 0));
      else {
        const tail = this.compact ? 1 : Math.max(1, max - 1);
        const shown = entries.slice(entries.length - tail);
        const hidden = entries.slice(1, entries.length - tail);
        body = [
          this.levelTpl(entries[0]!, cur === 0, true),
          this.overflowTpl(hidden),
          ...shown.map((e) => this.levelTpl(e, e.index === cur, false)),
        ];
      }
    }
    return html`<nav part="nav base" class="nav" aria-label=${label} data-compact=${this.compact}>
      <ol part="list" class="list">
        ${body}
      </ol>
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-breadcrumb': PrismBreadcrumb;
  }
}
