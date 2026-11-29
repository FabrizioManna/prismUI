import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismStrings, PrismStringKey } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-toast.css?inline';

export type PrismToastVariant = 'info' | 'success' | 'warning' | 'danger';

export const TOAST_ICONS: Record<PrismToastVariant, string> = {
  info: 'prism:info',
  success: 'prism:circle-check',
  warning: 'prism:triangle-alert',
  danger: 'prism:alert',
};
export const TOAST_PREFIX: Record<PrismToastVariant, PrismStringKey> = {
  info: 'prefixInfo',
  success: 'prefixSuccess',
  warning: 'prefixWarning',
  danger: 'errorPrefix',
};

/** Minimum time left when a paused timer resumes (ux-spec §4.3). */
const MIN_RESUME = 2000;

/**
 * Auto duration from the visual tokens (ux-spec §4.3): 6 s (warning 8 s), +1 s every 120 characters beyond the first
 * 100, between 5 s and 10 s. `danger` and toasts with an action never time out.
 */
export function toastAutoDuration(variant: PrismToastVariant, text: string): number {
  const base = variant === 'warning' ? 8000 : 6000;
  const extra = Math.max(0, Math.ceil((text.length - 100) / 120)) * 1000;
  return Math.min(10000, Math.max(5000, base + extra));
}

/**
 * A single toast (presentational; used by `prism-toast-region` or alone in the page). Controlled: it never removes
 * itself. The close button, `Esc` (focus inside), a horizontal swipe and the end of its timer only emit
 * `prism-toast-dismiss { id, reason }`; the action emits `prism-action { id }`. The owner removes the toast.
 *
 * Timer (ephemeral state): `duration` in ms (`-1` = automatic, `0` = persistent), never for `danger` or with an
 * action; paused while hovered, focused, touched or the page is hidden, it resumes with the time left (≥ 2 s).
 *
 * @summary Glass toast.
 * @slot - Message (instead of the `message` property).
 * @slot icon - Custom icon.
 * @fires prism-toast-dismiss - `{ id, reason: 'timeout' | 'close-button' | 'escape' | 'swipe' }` (not cancelable).
 * @fires prism-action - The action was activated: `{ id }`.
 * @csspart base - The toast surface.
 * @csspart icon - Intent icon.
 * @csspart heading - Heading.
 * @csspart message - Message.
 * @csspart action - Action button.
 * @csspart close-button - Close button.
 * @cssprop --prism-toast-surface - Surface (`--prism-glass-surface-solid-3`).
 * @cssprop --prism-toast-width - Width from `sm`.
 * @cssprop --prism-toast-radius - Corner radius.
 * @cssprop --prism-toast-accent-color - Accent stripe (`--prism-color-<variant>`).
 */
export class PrismToast extends PrismElement {
  static override tagName = 'prism-toast';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ attribute: 'toast-id', reflect: true }) toastId = '';
  @property({ reflect: true }) variant: PrismToastVariant = 'info';
  @property() heading = '';
  @property() message = '';
  @property({ attribute: 'action-label' }) actionLabel = '';
  @property({ type: Boolean, reflect: true, attribute: 'no-close-button' }) noCloseButton = false;
  /** ms; -1 = automatic, 0 = persistent. */
  @property({ type: Number }) duration = -1;
  /** Set by the region: multiplies the duration (1–10). */
  @property({ type: Number, attribute: 'duration-scale' }) durationScale = 1;
  /** Set by the region: no timeout request at all. */
  @property({ type: Boolean, attribute: 'no-auto-dismiss' }) noAutoDismiss = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private remaining = 0;
  private startedAt = 0;
  private fired = false;
  private readonly pauses = new Set<string>();
  private swipe: { id: number; x: number; dx: number } | null = null;

  constructor() {
    super();
    this.addEventListener('pointerenter', () => this.pause('hover'));
    this.addEventListener('pointerleave', () => this.resume('hover'));
    this.addEventListener('focusin', () => this.pause('focus'));
    this.addEventListener('focusout', (e) => {
      if (!this.contains(e.relatedTarget as Node) && !this.renderRoot.contains(e.relatedTarget as Node))
        this.resume('focus');
    });
    this.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.stopPropagation();
      this.dismiss('escape');
    });
  }

  get intent(): PrismToastVariant {
    return this.variant in TOAST_ICONS ? this.variant : 'info';
  }

  /** Effective timeout in ms (0 = none). */
  get effectiveDuration(): number {
    if (this.noAutoDismiss || this.intent === 'danger' || this.actionLabel) return 0;
    const base =
      this.duration >= 0 ? this.duration : toastAutoDuration(this.intent, `${this.heading} ${this.messageText}`);
    const scale = Math.min(10, Math.max(1, Number(this.durationScale) || 1));
    return base * scale;
  }

  /** Message text (property or slotted). */
  get messageText(): string {
    return (this.message || this.textContent || '').replace(/\s+/g, ' ').trim();
  }

  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('[part="base"]')?.focus(options);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.onVisibility);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.clear();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const keys = ['duration', 'durationScale', 'noAutoDismiss', 'variant', 'actionLabel', 'message', 'heading'];
    if (!this.fired && keys.some((k) => changed.has(k as keyof PrismToast))) this.restart();
  }

  private onVisibility = () => (document.hidden ? this.pause('hidden') : this.resume('hidden'));

  private clear() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
  private restart() {
    this.clear();
    this.remaining = this.effectiveDuration;
    if (document.hidden) this.pauses.add('hidden');
    if (this.remaining > 0 && this.pauses.size === 0) this.run();
  }
  private run() {
    this.startedAt = Date.now();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.fired = true;
      this.dismiss('timeout');
    }, this.remaining);
  }
  private pause(reason: string) {
    const wasRunning = this.timer !== undefined;
    this.pauses.add(reason);
    if (!wasRunning) return;
    this.clear();
    this.remaining = Math.max(0, this.remaining - (Date.now() - this.startedAt));
  }
  private resume(reason: string) {
    if (!this.pauses.delete(reason) || this.pauses.size || this.fired) return;
    if (this.effectiveDuration <= 0 || this.timer !== undefined) return;
    this.remaining = Math.max(this.remaining, MIN_RESUME);
    this.run();
  }

  private dismiss(reason: 'timeout' | 'close-button' | 'escape' | 'swipe') {
    this.emit('prism-toast-dismiss', { id: this.toastId, reason });
  }

  private onAction = () => {
    this.emit('prism-action', { id: this.toastId });
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || (e.composedPath()[0] as Element).closest?.('button')) return;
    this.pause('touch');
    this.swipe = { id: e.pointerId, x: e.clientX, dx: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  private onPointerMove = (e: PointerEvent) => {
    if (!this.swipe || e.pointerId !== this.swipe.id) return;
    this.swipe.dx = e.clientX - this.swipe.x;
    (e.currentTarget as HTMLElement).style.translate = `${this.swipe.dx}px 0`;
  };
  private onPointerEnd = (e: PointerEvent) => {
    if (!this.swipe || e.pointerId !== this.swipe.id) return;
    const base = e.currentTarget as HTMLElement;
    const passed = Math.abs(this.swipe.dx) >= base.offsetWidth * 0.3;
    this.swipe = null;
    base.style.translate = '';
    this.resume('touch');
    if (passed && e.type === 'pointerup') this.dismiss('swipe');
  };

  override render() {
    const intent = this.intent;
    return html`<div
      part="base"
      class="base"
      tabindex="-1"
      @pointerdown=${this.onPointerDown}
      @pointermove=${this.onPointerMove}
      @pointerup=${this.onPointerEnd}
      @pointercancel=${this.onPointerEnd}
    >
      <span part="icon" class="icon" aria-hidden="true"
        ><slot name="icon"><prism-icon name=${TOAST_ICONS[intent]}></prism-icon></slot
      ></span>
      <div class="text">
        <span class="sr-only">${this.localize.term(TOAST_PREFIX[intent])}</span>
        ${this.heading ? html`<strong part="heading" class="heading">${this.heading}</strong>` : nothing}
        <div part="message" class="message">${this.message}<slot></slot></div>
      </div>
      ${
        this.actionLabel
          ? html`<button part="action" class="action" type="button" @click=${this.onAction}>
              ${this.actionLabel}
            </button>`
          : nothing
      }
      ${
        this.noCloseButton
          ? nothing
          : html`<button
              part="close-button"
              class="close"
              type="button"
              aria-label=${this.localize.term('closeToast')}
              @click=${() => this.dismiss('close-button')}
            >
              <prism-icon name="prism:x"></prism-icon>
            </button>`
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-toast': PrismToast;
  }
}
