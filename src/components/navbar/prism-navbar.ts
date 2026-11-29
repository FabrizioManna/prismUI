import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ContextProvider } from '@lit/context';
import { PrismElement } from '../../core/prism-element.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { BREAKPOINTS, type PrismBreakpoint } from '../../core/breakpoints.js';
import { prismNavContext } from '../../core/nav/nav-context.js';
import { composedContains, deepActive } from '../../core/nav/composed.js';
import type { PrismOverlayReason, PrismOverlayRequestDetail } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import '../modal/define.js';
import styles from './prism-navbar.css?inline';

/**
 * Top application bar (ux-spec §5.3, architecture §6.16): `<header>` banner with `<nav aria-label>`, brand,
 * links (`prism-nav-item`), disclosure groups (`prism-nav-group`, never `role="menu"`) and actions.
 *
 * Controlled: the mobile panel shows only from `menu-open`. The menu button emits `prism-open-request` /
 * `prism-close-request` (`reason: 'trigger'`); in the drawer Esc, the scrim and "Close" emit a cancelable
 * `prism-close-request` (`escape` / `backdrop` / `close-button`); after a `prism-navigate` from inside the panel the
 * navbar emits `prism-close-request { reason: 'navigate' }`. `prism-open` / `prism-close` notify actual changes.
 *
 * Mobile first: the base layout is compact (menu button + brand + actions); the inline links appear when the
 * navbar's own width reaches `collapse-below` (container width, so it works in nested layouts). Below it the
 * links move into the panel: `mobile-mode="drawer"` (default) is a `prism-modal placement="start"`,
 * `dropdown` a non-modal panel under the bar. `sticky` / `fixed` set `scroll-padding-top` on the document so
 * focused elements are never hidden under the bar (WCAG 2.4.11).
 *
 * @summary Accessible glass navbar.
 * @slot brand - Logo / product name (usually a link to home).
 * @slot - `prism-nav-item` and `prism-nav-group` elements.
 * @slot actions - Search, profile, theme switch...
 * @fires prism-open-request - Menu button while the panel is closed `{ reason: 'trigger' }` (cancelable).
 * @fires prism-close-request - `{ reason: 'trigger' | 'escape' | 'backdrop' | 'close-button' | 'outside' | 'navigate' }` (cancelable).
 * @fires prism-open - `menu-open` became true `{ reason }`.
 * @fires prism-close - `menu-open` became false `{ reason }`.
 * @csspart base - `<header>` (or `<div>` with `no-landmark`).
 * @csspart bar - Inner row.
 * @csspart brand - Brand wrapper.
 * @csspart nav - Inline `<nav>` (wide layout).
 * @csspart actions - Actions wrapper.
 * @csspart menu-toggle - Menu button (alias `menu-button`).
 * @csspart mobile-panel - Drawer (`prism-modal`, alias `drawer`) or dropdown panel.
 * @csspart skip-link - Skip link (with `skip-to`).
 * @cssprop --prism-navbar-height - Bar height (token: 56px, 64px from md).
 * @cssprop --prism-navbar-surface - Background (`--prism-glass-surface-solid-2`).
 * @cssprop --prism-navbar-blur - Backdrop blur.
 * @cssprop --prism-navbar-z - z-index when sticky/fixed (`--prism-z-navbar`).
 * @cssprop --prism-navbar-padding-inline - Inline padding.
 */
export class PrismNavbar extends PrismElement {
  static override tagName = 'prism-navbar';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Accessible name of the `<nav>` (default: i18n "Main"). */
  @property() label = '';
  @property({ reflect: true }) position: 'static' | 'sticky' | 'fixed' = 'static';
  @property({ reflect: true }) variant: 'glass' | 'solid' = 'glass';
  @property({ reflect: true }) size: 'md' | 'lg' = 'md';
  /** Breakpoint name (navbar container width) from which the links are inline. */
  @property({ attribute: 'collapse-below' }) collapseBelow: PrismBreakpoint = 'md';
  @property({ attribute: 'mobile-mode' }) mobileMode: 'drawer' | 'dropdown' = 'drawer';
  /** Id of the main content: renders a "Skip to main content" link first. */
  @property({ attribute: 'skip-to' }) skipTo = '';
  @property({ attribute: 'skip-label' }) skipLabel = '';
  /** Renders a `<div>` instead of the `<header>` banner (nested or secondary navbars). */
  @property({ type: Boolean, attribute: 'no-landmark' }) noLandmark = false;
  /** Groups open on mouse hover too (only with `(hover: hover)`; click/keyboard always work). */
  @property({ type: Boolean, attribute: 'open-on-hover' }) openOnHover = false;
  /** Controlled: mobile panel open. */
  @property({ type: Boolean, reflect: true, attribute: 'menu-open' }) menuOpen = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  /** Below `collapse-below` (mobile first: true until measured). */
  @state() private compact = true;

  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly provider = new ContextProvider(this, {
    context: prismNavContext,
    initialValue: { layout: 'panel', openOnHover: false },
  });
  private resizeObserver?: ResizeObserver;
  private lastReason: PrismOverlayReason | undefined;
  private restoreFocus = false;
  private scrollPaddingSet = false;
  private previousScrollPadding = '';

  constructor() {
    super();
    this.addEventListener('prism-navigate', this.onNavigate);
    this.addEventListener('keydown', this.onKeydown);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.resizeObserver = new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(this);
    document.addEventListener('pointerdown', this.onDocPointerDown, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    document.removeEventListener('pointerdown', this.onDocPointerDown, true);
    this.applyScrollPadding(false);
  }

  private measure() {
    const width = this.getBoundingClientRect().width;
    const compact = width < (BREAKPOINTS[this.collapseBelow] ?? BREAKPOINTS.md);
    if (compact !== this.compact) this.compact = compact;
  }

  private term(key: keyof PrismStrings) {
    return this.localize.term(key);
  }

  private requestOpen(reason: PrismOverlayReason) {
    if (this.menuOpen) return;
    this.lastReason = reason;
    this.emit('prism-open-request', { reason });
  }

  private requestClose(reason: PrismOverlayReason) {
    if (!this.menuOpen) return;
    this.lastReason = reason;
    this.emit('prism-close-request', { reason });
  }

  private onMenuButton() {
    if (this.menuOpen) this.requestClose('trigger');
    else this.requestOpen('trigger');
  }

  /** The inner modal's requests are re-emitted by the navbar (same detail, still cancelable). */
  private onDrawerCloseRequest(event: CustomEvent<PrismOverlayRequestDetail>) {
    event.stopPropagation();
    this.lastReason = event.detail.reason;
    this.emit('prism-close-request', event.detail);
  }

  private stop(event: Event) {
    event.stopPropagation();
  }

  private onNavigate = () => {
    if (!this.menuOpen || !this.compact) return;
    // After the router's listeners: the panel asks to close whatever the router did with the navigation.
    queueMicrotask(() => this.requestClose('navigate'));
  };

  /** Dropdown panel only (the drawer handles Esc itself). */
  private onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || !this.menuOpen || !this.compact) return;
    if (this.mobileMode !== 'dropdown' || event.defaultPrevented) return;
    event.preventDefault();
    this.requestClose('escape');
  };

  private onDocPointerDown = (event: PointerEvent) => {
    if (!this.menuOpen || !this.compact || this.mobileMode !== 'dropdown') return;
    if (!event.composedPath().includes(this)) this.requestClose('outside');
  };

  private applyScrollPadding(on: boolean) {
    const root = document.documentElement.style;
    if (on) {
      if (!this.scrollPaddingSet) this.previousScrollPadding = root.scrollPaddingTop;
      this.scrollPaddingSet = true;
      const h = Math.ceil(this.getBoundingClientRect().height) || 64;
      root.scrollPaddingTop = `calc(${h}px + var(--prism-space-2))`;
    } else if (this.scrollPaddingSet) {
      root.scrollPaddingTop = this.previousScrollPadding;
      this.scrollPaddingSet = false;
    }
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!this.hasUpdated || changed.has('collapseBelow')) this.measure();
    if (changed.has('menuOpen') && !this.menuOpen && changed.get('menuOpen') === true) {
      const panel = this.renderRoot?.querySelector('.dropdown');
      this.restoreFocus = this.mobileMode === 'dropdown' && !!panel && composedContains(this, deepActive());
    }
    this.provider.setValue({ layout: this.compact ? 'panel' : 'bar', openOnHover: this.openOnHover });
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('position') || changed.has('size') || changed.has('compact' as keyof PrismNavbar))
      this.applyScrollPadding(this.position !== 'static');
    if (changed.has('menuOpen') && changed.get('menuOpen') !== undefined) {
      const reason = this.lastReason ?? 'property';
      this.lastReason = undefined;
      this.emit(this.menuOpen ? 'prism-open' : 'prism-close', { reason });
    }
    if (this.restoreFocus) {
      this.restoreFocus = false;
      this.renderRoot.querySelector<HTMLElement>('[part~="menu-toggle"]')?.focus();
    }
  }

  private renderPanel() {
    const label = this.label || this.term('mainNavigation');
    const nav = html`<nav class="panel-nav" aria-label=${label}><slot></slot></nav>`;
    if (this.mobileMode === 'dropdown')
      return html`<div part="mobile-panel" id=${this.ids.id('panel')} class="dropdown glass" ?hidden=${!this.menuOpen}>
        ${nav}
      </div>`;
    return html`<prism-modal
      part="mobile-panel drawer"
      id=${this.ids.id('panel')}
      class="drawer"
      placement="start"
      heading=${this.term('menu')}
      .strings=${this.strings}
      .open=${this.menuOpen}
      @prism-close-request=${this.onDrawerCloseRequest}
      @prism-open=${this.stop}
      @prism-close=${this.stop}
      >${nav}</prism-modal
    >`;
  }

  override render() {
    const label = this.label || this.term('mainNavigation');
    const compact = this.compact;
    const inner = html`${
        this.skipTo
          ? html`<a part="skip-link" class="skip focus-ring" href=${`#${this.skipTo}`}
              >${this.skipLabel || this.term('skipToContent')}</a
            >`
          : nothing
      }
      <div part="bar" class="bar">
        ${
          compact
            ? html`<button
                part="menu-toggle menu-button"
                class="menu-toggle focus-ring"
                type="button"
                aria-label=${this.term('menu')}
                aria-expanded=${this.menuOpen ? 'true' : 'false'}
                aria-controls=${this.ids.id('panel')}
                @click=${this.onMenuButton}
              >
                <prism-icon name="prism:menu"></prism-icon>
              </button>`
            : nothing
        }
        <div part="brand" class="brand"><slot name="brand"></slot></div>
        ${compact ? nothing : html`<nav part="nav" class="links" aria-label=${label}><slot></slot></nav>`}
        <div part="actions" class="actions"><slot name="actions"></slot></div>
      </div>
      ${compact ? this.renderPanel() : nothing}`;
    const cls = `base prism-navbar ${this.variant === 'glass' ? 'glass' : 'solid'}`;
    return this.noLandmark
      ? html`<div part="base" class=${cls} data-compact=${compact}>${inner}</div>`
      : html`<header part="base" class=${cls} data-compact=${compact}>${inner}</header>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-navbar': PrismNavbar;
  }
}
