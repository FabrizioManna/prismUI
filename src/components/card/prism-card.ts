import { html, nothing, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import type { PrismChangeReason } from '../../core/events.js';
import '../checkbox/define.js';
import styles from './prism-card.css?inline';

/**
 * Glass surface that groups related content. Static by default.
 *
 * - `href` (or `interactive` with `href`): the heading becomes the only link, stretched over the whole card with a
 *   pseudo-element (the card is never a link or a button itself); footer actions stay separate tab stops above it.
 *   Activating it emits `prism-navigate { href }` (cancelable: an SPA router calls `preventDefault()`).
 * - `selectable`: an internal checkbox named after the heading emits `prism-change { selected }` (not cancelable);
 *   the card shows `selected` from its property only.
 * - `orientation="horizontal"` applies from a 640px wide container up; below it stays vertical.
 *
 * @summary Glass card.
 * @slot media - Image or illustration.
 * @slot heading - Title (alias: `header`).
 * @slot subtitle - Secondary line under the title.
 * @slot header-actions - Actions next to the title.
 * @slot - Body.
 * @slot footer - Actions.
 * @fires prism-change - Proposed `selected` (with `selectable`).
 * @fires prism-navigate - The main link was activated (cancelable).
 * @csspart base - Card.
 * @csspart media - Media wrapper.
 * @csspart header - Header.
 * @csspart heading - Heading.
 * @csspart subtitle - Subtitle.
 * @csspart selection - Selection checkbox (`prism-checkbox`).
 * @csspart body - Body.
 * @csspart footer - Footer.
 * @cssprop --prism-card-surface - Background.
 * @cssprop --prism-card-border - Border colour.
 * @cssprop --prism-card-radius - Radius.
 * @cssprop --prism-card-padding - Padding.
 * @cssprop --prism-card-shadow - Shadow.
 * @cssprop --prism-card-blur - Backdrop blur.
 */
export class PrismCard extends PrismElement {
  static override tagName = 'prism-card';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property() as: 'div' | 'article' | 'section' = 'div';
  @property() heading = '';
  @property({ type: Number, attribute: 'heading-level' }) headingLevel = 3;
  @property() subtitle = '';
  @property({ reflect: true }) variant: 'glass' | 'outlined' | 'elevated' = 'glass';
  @property({ type: Number, reflect: true }) elevation = 2;
  @property({ reflect: true }) padding: 'none' | 'sm' | 'md' | 'lg' = 'md';
  @property({ reflect: true }) orientation: 'vertical' | 'horizontal' = 'vertical';
  @property() href = '';
  @property() target = '';
  /** Kept for API compatibility: a card is interactive when it has `href`. */
  @property({ type: Boolean, reflect: true }) interactive = false;
  @property({ type: Boolean, reflect: true }) selectable = false;
  /** Controlled state. */
  @property({ type: Boolean, reflect: true }) selected = false;
  @property({ type: Boolean, reflect: true }) loading = false;

  @state() private headingText = '';
  private readonly slots = new HasSlotController(this, ['subtitle', 'footer']);

  private syncHeadingText = () => {
    const slotted = Array.from(this.querySelectorAll(':scope > [slot="heading"], :scope > [slot="header"]'))
      .map((n) => n.textContent ?? '')
      .join(' ');
    this.headingText = (this.heading || slotted).replace(/\s+/g, ' ').trim();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.syncHeadingText();
  }

  private onLinkClick = (event: MouseEvent) => {
    const allowed = this.emit('prism-navigate', { href: this.href, originalEvent: event });
    if (!allowed) event.preventDefault();
  };

  private onSelectionRequest = (_cb: unknown, proposed: boolean, reason: PrismChangeReason) => {
    this.emit('prism-change', { value: proposed, previousValue: this.selected, selected: proposed, reason });
  };

  override render() {
    const level = Math.min(6, Math.max(1, Math.round(this.headingLevel) || 3));
    const title = html`<slot name="heading" @slotchange=${this.syncHeadingText}></slot
      ><slot name="header" @slotchange=${this.syncHeadingText}></slot>${this.heading}`;
    return html`<div
      part="base"
      class="base prism-glass"
      role=${this.as === 'div' ? nothing : this.as}
      aria-busy=${this.loading ? 'true' : nothing}
    >
      <div part="media" class="media"><slot name="media"></slot></div>
      <div class="content">
        <div part="header" class="header">
          ${
            this.selectable
              ? html`<prism-checkbox
                  part="selection"
                  class="selection"
                  label=${this.headingText}
                  .checked=${this.selected}
                  .requestHandler=${this.onSelectionRequest}
                ></prism-checkbox>`
              : nothing
          }
          <div class="titles">
            <div part="heading" class="heading" role="heading" aria-level=${level}>
              ${
                this.href
                  ? html`<a
                      class="link focus-ring"
                      href=${this.href}
                      target=${this.target || nothing}
                      @click=${this.onLinkClick}
                      >${title}</a
                    >`
                  : title
              }
            </div>
            <p part="subtitle" class="subtitle" ?hidden=${!this.subtitle && !this.slots.test('subtitle')}>
              <slot name="subtitle">${this.subtitle}</slot>
            </p>
          </div>
          <div class="header-actions"><slot name="header-actions"></slot></div>
        </div>
        <div part="body" class="body"><slot></slot></div>
        <div part="footer" class="footer" ?hidden=${!this.slots.test('footer')}><slot name="footer"></slot></div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-card': PrismCard;
  }
}
