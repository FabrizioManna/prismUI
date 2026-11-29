import { html, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import { TOAST_PREFIX, type PrismToast, type PrismToastVariant } from './prism-toast.js';
import styles from './prism-toast-region.css?inline';

export interface PrismToastItem {
  id: string;
  variant?: PrismToastVariant;
  heading?: string;
  message: string;
  /** ms; 0 = persistent; ignored for `danger` and with an action. Omitted = automatic. */
  duration?: number;
  actionLabel?: string;
  /** ux-spec form of the action. */
  action?: { label: string };
  noCloseButton?: boolean;
}

export type PrismToastPosition =
  'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end';

const BELOW_SM = '(max-width: 639.98px)';

const deepActive = (): Element | null => {
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};

/**
 * Toast region. Purely controlled: it draws the `toasts` list it receives and never adds, queues or removes
 * anything. Timeout, close button, `Esc` and swipe only emit `prism-toast-dismiss { id, reason }`; the action emits
 * `prism-action { id }`; the owner removes the item from `toasts`. `prism-open { id }` / `prism-close { id }`
 * notify an id that became visible / left the list.
 *
 * `max-visible` is presentational only: the first N items are drawn (default 1 below `sm`, 3 from `sm`); the
 * others stay in the owner's list, unannounced and with their timer not started, until a visible one is removed.
 * The two live regions (`role="status"` and `role="alert"`) exist before the first toast; a newly visible toast is
 * written to the polite one (`danger` → assertive). Toasts never take focus; `F6` moves focus to the first toast
 * and, when the owner removes the focused toast, focus goes to the next one or back where it was.
 *
 * Shown in the top layer (`popover="manual"`). Below `sm` it is at the bottom, full width, above the safe area.
 *
 * @summary Toast region.
 * @slot - Optional `prism-toast` children managed by the owner.
 * @fires prism-toast-dismiss - `{ id, reason: 'timeout' | 'close-button' | 'escape' | 'swipe' }`.
 * @fires prism-action - `{ id }`.
 * @fires prism-open - `{ id }` became visible.
 * @fires prism-close - `{ id }` left the list.
 * @csspart region - The `role="region"` landmark.
 * @csspart list - The stack of toasts (also `stack`).
 * @csspart live-polite - `role="status"` live region.
 * @csspart live-assertive - `role="alert"` live region.
 * @cssprop --prism-toast-width - Toast width from `sm`.
 * @cssprop --prism-toast-region-gap - Gap between toasts.
 * @cssprop --prism-toast-region-offset - Distance from the viewport edges.
 */
export class PrismToastRegion extends PrismElement {
  static override tagName = 'prism-toast-region';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state: the toasts to show, in order. */
  @property({ attribute: false }) toasts: PrismToastItem[] = [];
  @property({ reflect: true }) position: PrismToastPosition = 'bottom-end';
  /** Presentational limit; unset = 1 below `sm`, 3 from `sm`. */
  @property({ type: Number, attribute: 'max-visible' }) maxVisible?: number;
  @property({ type: Number, attribute: 'duration-scale' }) durationScale = 1;
  @property({ type: Boolean, attribute: 'no-auto-dismiss' }) noAutoDismiss = false;
  @property() label = '';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private shownIds = new Set<string>();
  private focusedId: string | null = null;
  private focusedIndex = -1;
  private returnFocus: HTMLElement | null = null;

  get visibleToasts(): PrismToastItem[] {
    const limit =
      this.maxVisible !== undefined && this.maxVisible !== null && !Number.isNaN(this.maxVisible)
        ? Math.max(0, Math.floor(this.maxVisible))
        : this.belowSm.matches
          ? 1
          : 3;
    return this.toasts.slice(0, limit);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('keydown', this.onDocumentKeydown);
    if ('showPopover' in this) {
      this.popover = 'manual';
      try {
        this.showPopover();
      } catch {
        /* already open or not supported */
      }
    }
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.onDocumentKeydown);
  }

  private toastEls(): PrismToast[] {
    return Array.from(this.renderRoot?.querySelectorAll<PrismToast>('prism-toast') ?? []);
  }

  private onDocumentKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'F6' || e.defaultPrevented) return;
    const first = this.toastEls()[0] ?? this.querySelector<PrismToast>('prism-toast');
    if (!first) return;
    e.preventDefault();
    const active = deepActive();
    if (!active || !(this.renderRoot.contains(active) || this.contains(active) || first.shadowRoot?.contains(active)))
      this.returnFocus = active instanceof HTMLElement ? active : null;
    first.focus();
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const active = deepActive();
    const els = this.toastEls();
    const i = els.findIndex((t) => t === active || t.shadowRoot?.contains(active) || t.contains(active));
    this.focusedId = i >= 0 ? els[i]!.toastId : null;
    this.focusedIndex = i;
    this.toggleAttribute('data-compact', this.belowSm.matches);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const visible = this.visibleToasts;
    const listed = new Set(this.toasts.map((t) => t.id));
    for (const t of visible)
      if (!this.shownIds.has(t.id)) {
        this.announce(t);
        this.emit('prism-open', { id: t.id });
      }
    for (const id of this.shownIds) if (!listed.has(id)) this.emit('prism-close', { id });
    this.shownIds = new Set(visible.map((t) => t.id));

    // The owner removed the focused toast: next toast, or back to where focus was before F6.
    if (this.focusedId !== null && !this.shownIds.has(this.focusedId)) {
      const active = deepActive();
      if (!active || active === document.body) {
        const els = this.toastEls();
        const next = els[Math.min(this.focusedIndex, els.length - 1)];
        if (next) next.focus();
        else if (this.returnFocus?.isConnected) this.returnFocus.focus();
        if (!next) this.returnFocus = null;
      }
    }
    this.focusedId = null;
  }

  private announce(t: PrismToastItem) {
    const variant = t.variant ?? 'info';
    const live = this.renderRoot.querySelector<HTMLElement>(
      variant === 'danger' ? '[part="live-assertive"]' : '[part="live-polite"]',
    );
    if (!live) return;
    const msg = document.createElement('div');
    msg.textContent = [this.localize.term(TOAST_PREFIX[variant] ?? 'prefixInfo'), t.heading, t.message]
      .filter(Boolean)
      .join(' ');
    live.append(msg);
    while (live.childElementCount > 3) live.firstElementChild!.remove();
  }

  override render() {
    return html`<div
      part="region"
      class="region"
      role="region"
      aria-label=${this.label || this.localize.term('notifications')}
    >
      <div part="live-polite" class="sr-only" role="status" aria-live="polite" aria-atomic="false"></div>
      <div part="live-assertive" class="sr-only" role="alert" aria-live="assertive" aria-atomic="false"></div>
      <div part="list stack" class="list">
        ${repeat(
          this.visibleToasts,
          (t) => t.id,
          (t) =>
            html`<prism-toast
              .toastId=${t.id}
              .variant=${t.variant ?? 'info'}
              .heading=${t.heading ?? ''}
              .message=${t.message}
              .actionLabel=${t.actionLabel ?? t.action?.label ?? ''}
              .noCloseButton=${!!t.noCloseButton}
              .duration=${t.duration ?? -1}
              .durationScale=${this.durationScale}
              .noAutoDismiss=${this.noAutoDismiss}
              .strings=${this.strings}
            ></prism-toast>`,
        )} <slot></slot>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-toast-region': PrismToastRegion;
  }
}
