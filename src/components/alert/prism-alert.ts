import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismStrings, PrismStringKey } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-alert.css?inline';

export type PrismAlertVariant = 'info' | 'success' | 'warning' | 'danger';

const ICONS: Record<PrismAlertVariant, string> = {
  info: 'prism:info',
  success: 'prism:circle-check',
  warning: 'prism:triangle-alert',
  danger: 'prism:alert',
};
const PREFIX: Record<PrismAlertVariant, PrismStringKey> = {
  info: 'prefixInfo',
  success: 'prefixSuccess',
  warning: 'prefixWarning',
  danger: 'errorPrefix',
};

/**
 * In-page, persistent message (not in the top layer; temporary notifications are toasts). Controlled: there is no
 * visibility property, the alert exists while the app keeps it in the DOM. With `dismissible`, the close button and
 * `Esc` (focus inside) only emit `prism-close-request { reason }`; the app removes the alert or sets `hidden`, and
 * moves the focus if it was inside.
 *
 * No live role by default (an alert present at load is static content); `live="polite"` gives the host
 * `role="status"`, `live="assertive"` `role="alert"`. The variant is not colour only: icon per intent and a
 * localised screen-reader prefix ("Error:", "Warning:", …).
 *
 * @summary Accessible glass alert.
 * @slot - Message.
 * @slot heading - Heading (instead of the `heading` property).
 * @slot icon - Custom icon.
 * @slot actions - App buttons.
 * @fires prism-close-request - Close button or `Esc`: `{ reason: 'close-button' | 'escape' }` (cancelable).
 * @csspart base - The alert surface.
 * @csspart icon - Intent icon.
 * @csspart content - Heading, message and actions.
 * @csspart heading - Heading.
 * @csspart message - Message.
 * @csspart actions - Actions container.
 * @csspart close-button - Close button.
 * @cssprop --prism-alert-bg - Background (`--prism-color-<variant>-subtle`).
 * @cssprop --prism-alert-color - Text colour (`--prism-color-<variant>-on-subtle`).
 * @cssprop --prism-alert-border-color - Border colour (`--prism-color-<variant>`).
 * @cssprop --prism-alert-accent-color - Icon colour (default `--prism-color-<variant>-on-subtle`, for 3:1 in dark).
 * @cssprop --prism-alert-radius - Corner radius.
 * @cssprop --prism-alert-padding - Padding.
 * @cssprop --prism-alert-icon-size - Icon size.
 */
export class PrismAlert extends PrismElement {
  static override tagName = 'prism-alert';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ reflect: true }) variant: PrismAlertVariant = 'info';
  @property() heading = '';
  /** 1–6 gives the heading `role="heading"` with that level; 0 = bold text without a heading role. */
  @property({ type: Number, attribute: 'heading-level' }) headingLevel = 0;
  @property({ type: Boolean, reflect: true }) dismissible = false;
  @property({ type: Boolean, reflect: true, attribute: 'no-icon' }) noIcon = false;
  @property({ reflect: true }) layout: 'inline' | 'banner' = 'inline';
  @property() live: 'off' | 'polite' | 'assertive' = 'off';
  @property({ attribute: 'close-label' }) closeLabel = '';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly slots = new HasSlotController(this, ['heading', 'actions']);
  private readonly internals: ElementInternals = this.attachInternals();

  constructor() {
    super();
    this.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.dismissible || e.defaultPrevented) return;
      e.stopPropagation();
      this.emit('prism-close-request', { reason: 'escape' });
    });
  }

  private get intent(): PrismAlertVariant {
    return this.variant in ICONS ? this.variant : 'info';
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('live'))
      this.internals.role = this.live === 'assertive' ? 'alert' : this.live === 'polite' ? 'status' : null;
  }

  private onClose = () => {
    this.emit('prism-close-request', { reason: 'close-button' });
  };

  private renderHeading() {
    if (!this.heading && !this.slots.test('heading')) return nothing;
    const content = html`<slot name="heading">${this.heading}</slot>`;
    const level = Math.round(this.headingLevel);
    return level >= 1 && level <= 6
      ? html`<div part="heading" class="heading" role="heading" aria-level=${level}>${content}</div>`
      : html`<strong part="heading" class="heading">${content}</strong>`;
  }

  override render() {
    const intent = this.intent;
    return html`<div part="base" class="base">
      ${
        this.noIcon
          ? nothing
          : html`<span part="icon" class="icon" aria-hidden="true"
              ><slot name="icon"><prism-icon name=${ICONS[intent]}></prism-icon></slot
            ></span>`
      }
      <div part="content" class="content">
        <div class="text">
          <span class="sr-only">${this.localize.term(PREFIX[intent])}</span> ${this.renderHeading()}
          <div part="message" class="message"><slot></slot></div>
        </div>
        <div part="actions" class="actions" ?hidden=${!this.slots.test('actions')}><slot name="actions"></slot></div>
      </div>
      ${
        this.dismissible
          ? html`<button
              part="close-button"
              class="close"
              type="button"
              aria-label=${this.closeLabel || this.localize.term('closeAlert')}
              @click=${this.onClose}
            >
              <prism-icon name="prism:x"></prism-icon>
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-alert': PrismAlert;
  }
}
