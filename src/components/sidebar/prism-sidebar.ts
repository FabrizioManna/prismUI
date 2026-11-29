import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { ContextProvider } from '@lit/context';
import { PrismElement } from '../../core/prism-element.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { BREAKPOINTS, type PrismBreakpoint } from '../../core/breakpoints.js';
import { prismNavContext, type PrismNavLayout } from '../../core/nav/nav-context.js';
import type { PrismOverlayReason, PrismOverlayRequestDetail } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import '../modal/define.js';
import styles from './prism-sidebar.css?inline';

/**
 * Application side navigation (ux-spec §5.4, architecture §6.17): a `<nav aria-label>` landmark with
 * `prism-sidebar-item` links and `prism-sidebar-group` disclosures, plus `header` / `footer` slots.
 *
 * Controlled: `collapsed` and `open` change only from the owner. The collapse button (with `collapsible`) emits
 * `prism-collapsed-change { collapsed }`; collapsed, items show only their icon, keep their label as accessible name
 * and show it as a tooltip, and groups open as flyouts. The persistence of `collapsed` is the app's.
 *
 * Mobile first, on the viewport (the sidebar changes the app layout): below `breakpoint` (default `lg`) it takes no
 * space and, with `mobile-mode="off-canvas"`, is a modal drawer (`prism-modal`) shown from `open`, opened by an app
 * button (typically in the navbar, so the sidebar never emits `prism-open-request`); Esc, the scrim and "Close"
 * emit a cancelable `prism-close-request`, and so does a `prism-navigate` from inside it (`reason: 'navigate'`).
 * `hidden` removes it from the page; `bottom-bar` shows the first 5 items as a bottom tab bar (groups are left out).
 *
 * @summary Accessible glass sidebar.
 * @slot - `prism-sidebar-item` and `prism-sidebar-group` elements.
 * @slot header - Top area (logo, workspace switcher).
 * @slot footer - Bottom area (profile, settings).
 * @fires prism-collapsed-change - Collapse button `{ collapsed }` (request).
 * @fires prism-close-request - Drawer `{ reason: 'escape' | 'backdrop' | 'close-button' | 'navigate' }` (cancelable).
 * @fires prism-open - `open` became true `{ reason }`.
 * @fires prism-close - `open` became false `{ reason }`.
 * @csspart base - Static panel (from `breakpoint` up).
 * @csspart header - Header row (slot + collapse button).
 * @csspart collapse-button - Collapse / expand button.
 * @csspart nav - The `<nav>`.
 * @csspart footer - Footer wrapper.
 * @csspart drawer - Mobile drawer (`prism-modal`).
 * @csspart bottom-bar - Mobile bottom bar (`<nav>`).
 * @cssprop --prism-sidebar-width - Expanded width (default from `width`, 256px).
 * @cssprop --prism-sidebar-width-collapsed - Collapsed width (72px).
 * @cssprop --prism-sidebar-surface - Background (`--prism-glass-surface-solid-2`).
 * @cssprop --prism-sidebar-z - z-index of the bottom bar (`--prism-z-sidebar`).
 * @cssprop --prism-sidebar-item-height - Item row height (44px).
 * @cssprop --prism-sidebar-item-current-bg - Current item background.
 */
export class PrismSidebar extends PrismElement {
  static override tagName = 'prism-sidebar';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Accessible name of the `<nav>` (default: i18n "Navigation"). */
  @property() label = '';
  /** Shows the collapse button. */
  @property({ type: Boolean, reflect: true }) collapsible = false;
  /** Controlled: icons only (from `breakpoint` up). */
  @property({ type: Boolean, reflect: true }) collapsed = false;
  @property() width = '256px';
  @property({ reflect: true }) position: 'start' | 'end' = 'start';
  @property({ reflect: true, attribute: 'mobile-mode' }) mobileMode: 'off-canvas' | 'hidden' | 'bottom-bar' =
    'off-canvas';
  /** Breakpoint name (viewport) from which the sidebar is static in the layout. */
  @property() breakpoint: PrismBreakpoint = 'lg';
  /** Controlled: drawer open (below `breakpoint`, `off-canvas`). */
  @property({ type: Boolean, reflect: true }) open = false;
  /** `tree` (APG Tree View) is phase 2: rendered as `list` for now. */
  @property({ reflect: true }) variant: 'list' | 'tree' = 'list';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  /** At or above `breakpoint` (mobile first: false until measured). */
  @state() private desktop = false;

  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly provider = new ContextProvider(this, {
    context: prismNavContext,
    initialValue: { layout: 'panel', openOnHover: false },
  });
  private mql?: MediaQueryList;
  private lastReason: PrismOverlayReason | undefined;

  constructor() {
    super();
    this.addEventListener('prism-navigate', this.onNavigate);
  }

  private readonly onMedia = () => {
    this.desktop = !!this.mql?.matches;
  };

  private watchMedia() {
    this.mql?.removeEventListener('change', this.onMedia);
    this.mql = matchMedia(`(min-width: ${BREAKPOINTS[this.breakpoint] ?? BREAKPOINTS.lg}px)`);
    this.mql.addEventListener('change', this.onMedia);
    this.desktop = this.mql.matches;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchMedia();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.mql?.removeEventListener('change', this.onMedia);
    this.mql = undefined;
  }

  private get layout(): PrismNavLayout {
    if (this.desktop) return this.collapsed ? 'rail' : 'panel';
    return this.mobileMode === 'bottom-bar' ? 'bottom' : 'panel';
  }

  private get drawer(): boolean {
    return !this.desktop && this.mobileMode === 'off-canvas';
  }

  private onCollapse() {
    this.emit('prism-collapsed-change', { collapsed: !this.collapsed });
  }

  private onDrawerCloseRequest(event: CustomEvent<PrismOverlayRequestDetail>) {
    event.stopPropagation();
    this.lastReason = event.detail.reason;
    this.emit('prism-close-request', event.detail);
  }

  private stop(event: Event) {
    event.stopPropagation();
  }

  private onNavigate = () => {
    if (!this.open || !this.drawer) return;
    queueMicrotask(() => {
      if (!this.open) return;
      this.lastReason = 'navigate';
      this.emit('prism-close-request', { reason: 'navigate' });
    });
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('breakpoint') && this.isConnected && changed.get('breakpoint') !== undefined) this.watchMedia();
    this.provider.setValue({ layout: this.layout, openOnHover: false });
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('open') && changed.get('open') !== undefined) {
      const reason = this.lastReason ?? 'property';
      this.lastReason = undefined;
      this.emit(this.open ? 'prism-open' : 'prism-close', { reason });
    }
  }

  private renderCollapseButton() {
    if (!this.collapsible) return nothing;
    const rtl = this.localize.dir === 'rtl';
    const left = (this.position === 'start') !== rtl;
    const icon = `prism:panel-${left ? 'left' : 'right'}-${this.collapsed ? 'open' : 'close'}`;
    return html`<button
      part="collapse-button"
      class="focus-ring collapse"
      type="button"
      aria-expanded=${this.collapsed ? 'false' : 'true'}
      aria-controls=${this.ids.id('nav')}
      aria-label=${this.localize.term(this.collapsed ? 'expandSidebar' : 'collapseSidebar')}
      @click=${this.onCollapse}
    >
      <prism-icon name=${icon}></prism-icon>
    </button>`;
  }

  override render() {
    const label = this.label || this.localize.term('navigation');
    if (!this.desktop && this.mobileMode === 'hidden') return nothing;
    if (!this.desktop && this.mobileMode === 'bottom-bar')
      return html`<nav part="bottom-bar" class="bottom-bar" aria-label=${label} id=${this.ids.id('nav')}>
        <slot></slot>
      </nav>`;
    const nav = html`<nav part="nav" class="nav" aria-label=${label} id=${this.ids.id('nav')}><slot></slot></nav>`;
    if (this.drawer)
      return html`<prism-modal
        part="drawer"
        class="drawer"
        placement=${this.position}
        heading=${label}
        .strings=${this.strings}
        .open=${this.open}
        @prism-close-request=${this.onDrawerCloseRequest}
        @prism-open=${this.stop}
        @prism-close=${this.stop}
        ><div class="drawer-content">
          <slot name="header"></slot> ${nav}
          <div part="footer" class="footer"><slot name="footer"></slot></div></div
      ></prism-modal>`;
    return html`<div
      part="base"
      class="base prism-sidebar"
      data-collapsed=${this.collapsed ? 'true' : 'false'}
      style=${styleMap({ '--_width': this.width || '256px' })}
    >
      <div part="header" class="header">
        <div class="header-slot"><slot name="header"></slot></div>
        ${this.renderCollapseButton()}
      </div>
      ${nav}
      <div part="footer" class="footer"><slot name="footer"></slot></div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-sidebar': PrismSidebar;
  }
}
