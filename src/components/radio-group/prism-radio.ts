import { html, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import styles from './prism-radio.css?inline';

/**
 * Option of a `prism-radio-group` (not form-associated). The host is the `radio` (ElementInternals), so an
 * external `<label for>` works; `checked` is set by the group from its `value` (never by the radio itself).
 *
 * @summary Radio option.
 * @slot - Label (instead of `label`).
 * @slot description - Secondary text.
 * @csspart base - Row (or card / segment).
 * @csspart control - Circle.
 * @csspart checked-icon - Inner dot.
 * @csspart label - Label.
 * @csspart description - Description.
 * @cssprop --prism-radio-size - Circle size.
 * @cssprop --prism-radio-dot-color - Dot colour.
 * @cssprop --prism-radio-border-color - Circle border.
 */
export class PrismRadio extends PrismElement {
  static override tagName = 'prism-radio';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ reflect: true }) value = '';
  @property() label = '';
  @property() description = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Set by the group from its `value`. */
  @property({ type: Boolean, reflect: true }) checked = false;
  /** Set by the group when it is disabled. */
  @property({ type: Boolean, attribute: false }) groupDisabled = false;

  private readonly internals: ElementInternals = this.attachInternals();
  private readonly slots = new HasSlotController(this, ['description']);

  get isDisabled(): boolean {
    return this.disabled || this.groupDisabled;
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.internals.role = 'radio';
    this.internals.ariaChecked = String(this.checked);
    this.internals.ariaDisabled = this.isDisabled ? 'true' : null;
    // Host attributes (states readable from outside).
    this.setAttribute('aria-checked', String(this.checked));
    if (this.isDisabled) this.setAttribute('aria-disabled', 'true');
    else this.removeAttribute('aria-disabled');
    this.toggleAttribute('data-disabled', this.isDisabled);
  }

  override render() {
    const hasDescription = !!this.description || this.slots.test('description');
    return html`<div part="base" class="base">
      <span part="control" class="control"><span part="checked-icon" class="dot"></span></span>
      <span class="text">
        <span part="label" class="label"><slot>${this.label}</slot></span>
        <span part="description" class="description" ?hidden=${!hasDescription}
          ><slot name="description">${this.description}</slot></span
        >
      </span>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-radio': PrismRadio;
  }
}
