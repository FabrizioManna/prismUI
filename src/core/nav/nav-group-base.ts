import { html, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ContextConsumer, ContextProvider } from '@lit/context';
import { PrismElement } from '../prism-element.js';
import { IdController } from '../controllers/id-controller.js';
import { DEFAULT_NAV_CONTEXT, prismNavContext, type PrismNavContext } from './nav-context.js';
import { composedContains, deepActive } from './composed.js';
import '../../components/icon/define.js';

const HOVER_OPEN_MS = 150;
const HOVER_CLOSE_MS = 300;

export type PrismNavGroupReason = 'trigger' | 'hover' | 'escape' | 'outside';

/**
 * Shared base of `prism-nav-group` and `prism-sidebar-group`: an APG Disclosure (button with `aria-expanded` +
 * `aria-controls`, never `role="menu"`). Controlled: the button, Esc, focus/click outside and hover only emit
 * `prism-expanded-change { expanded, previousExpanded, reason }`; the panel shows only from the `expanded` property.
 *
 * - Flyout (navbar bar, collapsed sidebar): Esc requests closing (and does not reach outer overlays), focus or a
 *   pointer leaving the group requests closing (`outside`); when the owner actually closes it with focus inside,
 *   focus returns to the button. With the navbar `open-on-hover` and `(hover: hover)`, the mouse requests
 *   opening after 150 ms and closing 300 ms after leaving button **and** panel (no timeout while over it).
 * - Inline (drawers, expanded sidebar): a plain disclosure; Esc is left to the drawer.
 */
export abstract class PrismNavGroupBase extends PrismElement {
  @property() label = '';
  /** Controlled. */
  @property({ type: Boolean, reflect: true }) expanded = false;
  @property({ type: Boolean, reflect: true }) disabled = false;

  @state() protected nav: PrismNavContext = DEFAULT_NAV_CONTEXT;
  protected readonly ids = new IdController(this);
  /** Items inside a flyout are a vertical list with labels; inline groups pass the parent layout through. */
  private readonly provider = new ContextProvider(this, {
    context: prismNavContext,
    initialValue: DEFAULT_NAV_CONTEXT,
  });
  private hoverTimer: ReturnType<typeof setTimeout> | undefined;
  private restoreFocus = false;

  constructor() {
    super();
    new ContextConsumer(this, {
      context: prismNavContext,
      subscribe: true,
      callback: (v) => (this.nav = v ?? DEFAULT_NAV_CONTEXT),
    });
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('focusout', this.onFocusOut);
    this.addEventListener('pointerenter', this.onPointerEnter);
    this.addEventListener('pointerleave', this.onPointerLeave);
  }

  /** Flyout (popover-like panel) rather than inline disclosure. */
  protected get flyout(): boolean {
    return this.nav.layout === 'bar' || this.nav.layout === 'rail';
  }

  private request(expanded: boolean, reason: PrismNavGroupReason) {
    clearTimeout(this.hoverTimer);
    if (expanded === this.expanded || this.disabled) return;
    this.emit('prism-expanded-change', { expanded, previousExpanded: this.expanded, reason });
  }

  private onTrigger() {
    this.request(!this.expanded, 'trigger');
  }

  private onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || !this.expanded || !this.flyout) return;
    event.preventDefault();
    event.stopPropagation();
    this.request(false, 'escape');
  };

  private onFocusOut = (event: FocusEvent) => {
    if (!this.expanded || !this.flyout) return;
    const next = event.relatedTarget as Node | null;
    if (next && !composedContains(this, next)) this.request(false, 'outside');
  };

  private onDocPointerDown = (event: PointerEvent) => {
    if (this.expanded && this.flyout && !event.composedPath().includes(this)) this.request(false, 'outside');
  };

  private hoverEnabled(event: PointerEvent): boolean {
    return this.nav.openOnHover && this.flyout && event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches;
  }

  private onPointerEnter = (event: PointerEvent) => {
    if (!this.hoverEnabled(event)) return;
    clearTimeout(this.hoverTimer);
    if (!this.expanded) this.hoverTimer = setTimeout(() => this.request(true, 'hover'), HOVER_OPEN_MS);
  };

  private onPointerLeave = (event: PointerEvent) => {
    if (!this.hoverEnabled(event)) return;
    clearTimeout(this.hoverTimer);
    if (this.expanded) this.hoverTimer = setTimeout(() => this.request(false, 'hover'), HOVER_CLOSE_MS);
  };

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('pointerdown', this.onDocPointerDown, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.hoverTimer);
    document.removeEventListener('pointerdown', this.onDocPointerDown, true);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    this.provider.setValue({ ...this.nav, layout: this.flyout ? 'panel' : this.nav.layout });
    if (changed.has('expanded') && !this.expanded && changed.get('expanded') === true) {
      const panel = this.renderRoot?.querySelector('[part~="panel"]');
      const active = deepActive();
      this.restoreFocus = !!panel && (composedContains(panel, active) || composedContains(this, active));
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.restoreFocus) {
      this.restoreFocus = false;
      this.renderRoot.querySelector<HTMLElement>('[part~="trigger"]')?.focus();
    }
  }

  override focus(options?: FocusOptions): void {
    const trigger = this.renderRoot?.querySelector<HTMLElement>('[part~="trigger"]');
    if (trigger) trigger.focus(options);
    else super.focus(options);
  }

  override render() {
    const rail = this.nav.layout === 'rail';
    return html`<button
        part="trigger"
        class="trigger focus-ring"
        type="button"
        data-layout=${this.nav.layout}
        aria-expanded=${this.expanded ? 'true' : 'false'}
        aria-controls=${this.ids.id('panel')}
        ?disabled=${this.disabled}
        @click=${this.onTrigger}
      >
        <span part="icon" class="icon"><slot name="icon"></slot></span>
        <span part="label" class=${rail ? 'label sr-only' : 'label'}>${this.label}<slot name="label"></slot></span>
        <prism-icon part="chevron" class="chevron" name="prism:chevron-down"></prism-icon>
      </button>
      <div
        part="panel"
        id=${this.ids.id('panel')}
        class=${classMap({ panel: true, flyout: this.flyout, glass: this.flyout })}
        data-layout=${this.nav.layout}
        ?hidden=${!this.expanded}
      >
        <slot></slot>
      </div>`;
  }
}
