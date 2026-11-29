import { html, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import type { PrismOverlayReason } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-tooltip.css?inline';

type Side = 'top' | 'bottom' | 'start' | 'end';

/**
 * Tooltip (short, non-interactive description of a trigger) and toggletip (`interaction="toggle"`).
 *
 * Controlled like every overlay (Manager decision, 29/11): hover, focus, tap and Esc only emit
 * `prism-open-request` / `prism-close-request`; the tooltip is visible only while its owner keeps `open` true.
 * `PrismTooltipController` (optional) applies the requests for consumers that do not want to handle them.
 * Hover only with a fine pointer; on touch it is a toggletip (tap opens, tap again / tap outside / Esc / blur close),
 * with no timers. Esc closes it without moving focus and does not reach a parent modal.
 *
 * @summary Accessible tooltip / toggletip.
 * @slot trigger - Element described by the tooltip (or use `for`).
 * @slot content - Rich content (instead of `content`); no interactive elements.
 * @fires prism-open-request - Before showing (hover, focus, tap); cancelable.
 * @fires prism-close-request - Before hiding (pointer, blur, escape, tap, tap-outside); cancelable.
 * @fires prism-open - Became visible.
 * @fires prism-close - Became hidden.
 * @csspart tooltip - Popup (`role="tooltip"`).
 * @csspart arrow - Arrow.
 * @csspart content - Content wrapper.
 * @csspart trigger - Toggletip button (`interaction="toggle"`).
 * @cssprop --prism-tooltip-surface - Background.
 * @cssprop --prism-tooltip-color - Text colour.
 * @cssprop --prism-tooltip-radius - Radius.
 * @cssprop --prism-tooltip-arrow-size - Arrow size.
 * @cssprop --prism-tooltip-max-width - Max width.
 */
export class PrismTooltip extends PrismElement {
  static override tagName = 'prism-tooltip';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property() content = '';
  /** Id of the trigger, in the same tree as the tooltip (instead of the `trigger` slot). */
  @property() for = '';
  @property({ reflect: true }) placement = 'top';
  @property() mode: 'description' | 'label' = 'description';
  @property({ type: Number, attribute: 'show-delay' }) showDelay = 300;
  @property({ type: Number, attribute: 'hide-delay' }) hideDelay = 100;
  @property({ type: Number }) distance = 8;
  @property({ attribute: 'max-width' }) maxWidth = '280px';
  @property({ reflect: true }) interaction: 'hover' | 'toggle' = 'hover';
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly overlay = new OverlayStateController(this);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly internals: ElementInternals | undefined = this.attachInternals?.();
  private trigger: HTMLElement | null = null;
  private descNode: HTMLElement | null = null;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;
  /** Opened by a tap or the toggletip: only tap, tap outside, Esc or blur close it (no timers). */
  private sticky = false;
  private lastPointerType = 'mouse';
  private outsideTapped = false;

  private get isActionTrigger(): boolean {
    return !!this.trigger?.matches('button, a[href], [role="button"], input, select');
  }

  private get text(): string {
    const slotted = Array.from(this.querySelectorAll('[slot="content"]'))
      .map((n) => n.textContent ?? '')
      .join(' ');
    return (this.content || slotted).replace(/\s+/g, ' ').trim();
  }
  private get popup(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part~="tooltip"]') ?? null;
  }
  private get canHover(): boolean {
    return matchMedia('(hover: hover)').matches;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
    document.addEventListener('keydown', this.onDocumentKeydown, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('pointerdown', this.onDocumentPointerDown, true);
    document.removeEventListener('keydown', this.onDocumentKeydown, true);
    this.bindTrigger(null);
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
  }

  /** Emits the request only; the owner (or `PrismTooltipController`) updates `open`. */
  private request(kind: 'open' | 'close', reason: PrismOverlayReason): boolean {
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    if (kind === 'open') {
      if (this.disabled || this.open || !this.text) return false;
      return this.overlay.requestOpen(reason);
    }
    return this.overlay.requestClose(reason);
  }

  // Trigger wiring -------------------------------------------------------------------------------------------------

  private resolveTrigger(): HTMLElement | null {
    if (this.interaction === 'toggle') return this.renderRoot?.querySelector<HTMLElement>('[part~="trigger"]') ?? null;
    if (this.for) return (this.getRootNode() as Document | ShadowRoot).getElementById?.(this.for) ?? null;
    return this.querySelector<HTMLElement>(':scope > [slot="trigger"]');
  }

  private bindTrigger(el: HTMLElement | null) {
    const old = this.trigger;
    if (old === el) return;
    if (old) {
      old.removeEventListener('pointerenter', this.onEnter);
      old.removeEventListener('pointerleave', this.onLeave);
      old.removeEventListener('focusin', this.onFocusIn);
      old.removeEventListener('focusout', this.onFocusOut);
      old.removeEventListener('click', this.onTriggerClick);
      old.removeEventListener('pointerdown', this.onTriggerPointerDown);
    }
    this.trigger = el;
    if (el) {
      el.addEventListener('pointerenter', this.onEnter);
      el.addEventListener('pointerleave', this.onLeave);
      el.addEventListener('focusin', this.onFocusIn);
      el.addEventListener('focusout', this.onFocusOut);
      el.addEventListener('click', this.onTriggerClick);
      el.addEventListener('pointerdown', this.onTriggerPointerDown);
    }
  }

  /** ARIA across trees: a hidden copy of the text next to the trigger, or the host itself with `for`. */
  private syncAria() {
    const t = this.trigger;
    if (!t || this.interaction === 'toggle') return;
    const attr = this.mode === 'label' ? 'aria-labelledby' : 'aria-describedby';
    let id: string;
    if (this.for) {
      if (this.internals) this.internals.role = 'tooltip';
      if (!this.id) this.id = this.ids.id('tooltip');
      id = this.id;
      this.descNode?.remove();
      this.descNode = null;
    } else {
      if (!this.descNode) {
        this.descNode = document.createElement('span');
        this.descNode.setAttribute('data-prism-tooltip-text', '');
        // Slotted into a hidden slot: an unslotted child is outside the flat tree and some engines drop it from naming.
        this.descNode.slot = 'prism-tooltip-text';
        this.descNode.hidden = true;
        this.descNode.id = this.ids.id('text');
        this.append(this.descNode);
      }
      this.descNode.textContent = this.text;
      id = this.descNode.id;
    }
    const ids = new Set((t.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean));
    ids.add(id);
    t.setAttribute(attr, [...ids].join(' '));
  }

  private onTriggerPointerDown = (e: PointerEvent) => {
    this.lastPointerType = e.pointerType || 'mouse';
    this.outsideTapped = false;
  };

  private onEnter = (e: PointerEvent) => {
    clearTimeout(this.hideTimer);
    if (e.pointerType !== 'mouse' || !this.canHover || this.sticky || this.interaction === 'toggle') return;
    clearTimeout(this.showTimer);
    this.showTimer = setTimeout(() => this.request('open', 'hover'), this.showDelay);
  };

  private onLeave = (e: PointerEvent) => {
    clearTimeout(this.showTimer);
    if (e.pointerType !== 'mouse' || this.sticky) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.request('close', 'pointer'), this.hideDelay);
  };

  private onFocusIn = () => {
    if (this.interaction === 'toggle') return;
    // Focus caused by a touch/pen pointerdown emits nothing: the tap (click) decides.
    if (this.lastPointerType === 'touch' || this.lastPointerType === 'pen') return;
    this.request('open', 'focus');
  };

  private onFocusOut = () => {
    if (this.outsideTapped) {
      this.outsideTapped = false;
      return;
    }
    if (this.interaction === 'toggle' && !this.open) return;
    this.request('close', 'blur');
  };

  /** Touch / pen tap (any tap on the toggletip): toggletip behaviour. */
  private onTriggerClick = () => {
    const touch = this.lastPointerType === 'touch' || this.lastPointerType === 'pen';
    this.lastPointerType = 'mouse';
    if (this.interaction !== 'toggle') {
      if (!touch) return;
      // A trigger with an action of its own runs it: the tooltip does not open (its text is in the label).
      if (this.isActionTrigger) return;
    }
    if (this.open) this.request('close', 'tap');
    else this.sticky = this.request('open', 'tap');
  };

  private onDocumentPointerDown = (e: PointerEvent) => {
    if (!this.open || !this.sticky) return;
    const path = e.composedPath();
    if (path.includes(this) || (this.trigger && path.includes(this.trigger))) return;
    // The blur caused by the same tap must not emit a second request.
    this.outsideTapped = this.request('close', 'tap-outside');
  };

  private onDocumentKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !this.open) return;
    // Dismissable (WCAG 1.4.13) without moving focus, and the Esc does not reach a parent overlay.
    e.preventDefault();
    e.stopImmediatePropagation();
    this.request('close', 'escape');
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('open') && !this.open) this.sticky = false;
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.bindTrigger(this.resolveTrigger());
    this.syncAria();
    const popup = this.popup;
    if (!popup) return;
    if (this.open && !popup.matches(':popover-open')) {
      popup.showPopover();
      if (this.interaction === 'toggle' && changed.has('open')) PrismAnnouncer.announce(this.text);
    } else if (!this.open && popup.matches(':popover-open')) popup.hidePopover();
    if (this.open) this.position(popup);
  }

  private position(popup: HTMLElement) {
    const anchor = this.trigger;
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const rtl = getComputedStyle(this).direction === 'rtl';
    const [rawSide, align] = this.placement.split('-') as [Side, string | undefined];
    let side: Side = rawSide;
    const w = popup.offsetWidth;
    const h = popup.offsetHeight;
    const d = this.distance;
    const physical = (s: Side) =>
      s === 'start' ? (rtl ? 'right' : 'left') : s === 'end' ? (rtl ? 'left' : 'right') : s;
    // Flip when there is no room on the requested side.
    const room = { top: r.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right };
    const need = side === 'top' || side === 'bottom' ? h + d : w + d;
    const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', start: 'end', end: 'start' };
    if (room[physical(side)] < need && room[physical(opposite[side])] >= need) side = opposite[side];
    const p = physical(side);
    let x: number;
    let y: number;
    if (p === 'top' || p === 'bottom') {
      y = p === 'top' ? r.top - h - d : r.bottom + d;
      x = align === 'start' ? r.left : align === 'end' ? r.right - w : r.left + (r.width - w) / 2;
    } else {
      x = p === 'left' ? r.left - w - d : r.right + d;
      y = align === 'start' ? r.top : align === 'end' ? r.bottom - h : r.top + (r.height - h) / 2;
    }
    popup.style.left = `${Math.max(4, Math.min(x, innerWidth - w - 4))}px`;
    popup.style.top = `${Math.max(4, Math.min(y, innerHeight - h - 4))}px`;
    popup.dataset['side'] = p;
  }

  override render() {
    return html`${
        this.interaction === 'toggle'
          ? html`<button
              part="trigger"
              class="toggle focus-ring"
              type="button"
              aria-label=${this.localize.term('moreInfo')}
              aria-expanded=${this.open ? 'true' : 'false'}
              ?disabled=${this.disabled}
            >
              <prism-icon name="prism:info"></prism-icon>
            </button>`
          : html`<slot name="trigger" @slotchange=${() => this.requestUpdate()}></slot>`
      } <slot name="prism-tooltip-text" hidden></slot>
      <div
        part="tooltip"
        class="tooltip"
        id=${this.ids.id('popup')}
        role=${this.interaction === 'toggle' ? 'status' : 'tooltip'}
        popover="manual"
        style="--_max-width: ${this.maxWidth}"
        @pointerenter=${() => clearTimeout(this.hideTimer)}
        @pointerleave=${(e: PointerEvent) => this.onLeave(e)}
      >
        <div part="content" class="content"><slot name="content">${this.content}</slot></div>
        <span part="arrow" class="arrow" aria-hidden="true"></span>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-tooltip': PrismTooltip;
  }
}
