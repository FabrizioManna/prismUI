import { html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ContextConsumer } from '@lit/context';
import { PrismElement } from '../prism-element.js';
import { IdController } from '../controllers/id-controller.js';
import { DEFAULT_NAV_CONTEXT, prismNavContext, type PrismNavContext } from './nav-context.js';
import { PrismTooltipController } from '../../components/tooltip/tooltip-controller.js';
import type { PrismTooltip } from '../../components/tooltip/prism-tooltip.js';
import '../../components/tooltip/define.js';

/**
 * Shared base of `prism-nav-item` and `prism-sidebar-item`: a real link (`<a href>`) with `aria-current="page"`
 * from the controlled `current` property. Activation emits the cancelable `prism-navigate { href, originalEvent }`
 * (an SPA router calls `preventDefault()` and routes); modified clicks are left to the browser. A disabled item is
 * a focusable `<a>` without `href`, with `role="link"` and `aria-disabled="true"`, that never navigates.
 * In a collapsed sidebar (`rail`) the label is visually hidden, stays the accessible name, and shows as a
 * `prism-tooltip mode="label"` on hover/focus (the item owns that ephemeral tooltip through PrismTooltipController).
 */
export abstract class PrismNavLinkBase extends PrismElement {
  static override shadowRootOptions: ShadowRootInit = { mode: 'open', delegatesFocus: true };

  @property() href = '';
  /** Controlled by the app or router. */
  @property({ type: Boolean, reflect: true }) current = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Link target (e.g. `_blank`) and rel. */
  @property() target = '';
  @property() rel = '';

  @state() protected nav: PrismNavContext = DEFAULT_NAV_CONTEXT;
  protected readonly ids = new IdController(this);
  private tooltipCtrl?: { el: PrismTooltip; ctrl: PrismTooltipController };

  constructor() {
    super();
    new ContextConsumer(this, {
      context: prismNavContext,
      subscribe: true,
      callback: (v) => (this.nav = v ?? DEFAULT_NAV_CONTEXT),
    });
  }

  /** Plain label text (default slot, without icon/badge). */
  protected get labelText(): string {
    return Array.from(this.childNodes)
      .filter((n) => !(n instanceof Element && n.slot))
      .map((n) => n.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private onClick(event: MouseEvent) {
    if (this.disabled || !this.href) {
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!this.emit('prism-navigate', { href: this.href, originalEvent: event })) event.preventDefault();
  }

  private onKeydown(event: KeyboardEvent) {
    // A disabled item is a link without href: Enter/Space must do nothing (and not scroll the page).
    if (this.disabled && (event.key === ' ' || event.key === 'Enter')) event.preventDefault();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const tip = this.renderRoot.querySelector<PrismTooltip>('prism-tooltip');
    if (tip !== (this.tooltipCtrl?.el ?? null)) {
      this.tooltipCtrl?.ctrl.disconnect();
      this.tooltipCtrl = tip ? { el: tip, ctrl: new PrismTooltipController(tip) } : undefined;
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.tooltipCtrl?.ctrl.disconnect();
    this.tooltipCtrl = undefined;
  }

  override render() {
    const rail = this.nav.layout === 'rail';
    const id = this.ids.id('link');
    return html`<a
        part="base"
        id=${id}
        class="base focus-ring"
        data-layout=${this.nav.layout}
        href=${this.disabled || !this.href ? nothing : this.href}
        target=${this.target && !this.disabled ? this.target : nothing}
        rel=${this.rel && !this.disabled ? this.rel : nothing}
        role=${this.disabled || !this.href ? 'link' : nothing}
        tabindex=${this.disabled || !this.href ? '0' : nothing}
        aria-disabled=${this.disabled ? 'true' : nothing}
        aria-current=${this.current ? 'page' : nothing}
        @click=${this.onClick}
        @keydown=${this.onKeydown}
        ><span part="icon" class="icon"><slot name="icon"></slot></span
        ><span part="label" class=${rail ? 'label sr-only' : 'label'}
          ><slot @slotchange=${() => this.requestUpdate()}></slot></span
        ><span part="badge" class="badge"><slot name="badge"></slot></span></a
      >${
        rail
          ? html`<prism-tooltip for=${id} mode="label" placement="end" content=${this.labelText}></prism-tooltip>`
          : nothing
      }`;
  }
}
