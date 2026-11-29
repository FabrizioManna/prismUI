import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import type { PrismSize } from '../../core/types.js';
import type { PrismRadio } from './prism-radio.js';
import styles from './prism-radio-group.css?inline';

/**
 * Radio group (APG Radio Group, controlled, form-associated). A click or tap on a radio, `Space`, the arrows and
 * `Home`/`End` only propose a value: `prism-change { value, previousValue, reason }` from the group, then the native
 * `input` and `change`. `aria-checked` and the single `tabindex="0"` follow `value`; if the owner does not apply
 * the request, the arrow moved the focus but the selection stays. In `readonly` the arrows only move the focus.
 *
 * @summary Accessible glass radio group.
 * @slot - `prism-radio` elements.
 * @slot label - Group label (instead of `label`).
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-change - Proposed value: `{ value, previousValue, reason: 'click' | 'keyboard' | 'reset' | 'restore' }`.
 * @csspart form-control - Wrapper.
 * @csspart label - Visible group label.
 * @csspart items - Wrapper of the radios.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @cssprop --prism-radio-group-gap - Gap between radios.
 */
export class PrismRadioGroup extends FormAssociatedMixin(PrismElement) {
  static override tagName = 'prism-radio-group';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state: value of the selected radio. While events are dispatched it reads the proposed value. */
  @property() value = '';
  @property({ attribute: 'default-value' }) defaultValue = '';
  @property() label = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property({ reflect: true }) orientation: 'vertical' | 'horizontal' = 'vertical';
  @property({ reflect: true }) appearance: 'default' | 'card' | 'button' = 'default';
  @property({ reflect: true }) size: PrismSize = 'md';

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly ids = new IdController(this);

  constructor() {
    super();
    this.addEventListener('click', this.onClick);
    this.addEventListener('keydown', this.onKeydown);
  }

  get radios(): PrismRadio[] {
    return Array.from(this.querySelectorAll<PrismRadio>('prism-radio'));
  }
  private get enabled(): PrismRadio[] {
    return this.radios.filter((r) => !r.isDisabled);
  }

  protected override formValue(): string | null {
    return this.value || null;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.enabled[0] ?? undefined;
    if (this.required && !this.value)
      return { flags: { valueMissing: true }, message: this.errorText || 'Required', anchor };
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.validation.reset();
    this.emitChange('value', this.defaultValue, { reason: 'reset', native: false });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    this.emitChange('value', typeof state === 'string' ? state : '', { reason: mode, native: false });
  }

  private radioFrom(e: Event): PrismRadio | undefined {
    return e
      .composedPath()
      .find((n): n is PrismRadio => n instanceof HTMLElement && n.localName === 'prism-radio' && this.contains(n));
  }

  private propose(radio: PrismRadio, reason: 'click' | 'keyboard') {
    if (this.isDisabled || this.readonly || radio.isDisabled || radio.value === this.value) return;
    this.validation.markTouched();
    this.emitChange('value', radio.value, { reason });
  }

  private onClick = (e: MouseEvent) => {
    const radio = this.radioFrom(e);
    if (!radio) return;
    if (!radio.isDisabled && !this.isDisabled) radio.focus();
    this.propose(radio, 'click');
  };

  private onKeydown = (e: KeyboardEvent) => {
    const radio = this.radioFrom(e);
    if (!radio || this.isDisabled) return;
    if (e.key === ' ') {
      e.preventDefault();
      this.propose(radio, 'keyboard');
      return;
    }
    const enabled = this.enabled;
    if (!enabled.length) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const i = enabled.indexOf(radio);
    let target: PrismRadio | undefined;
    if (e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight'))
      target = enabled[(i + 1) % enabled.length];
    else if (e.key === 'ArrowUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft'))
      target = enabled[(i - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') target = enabled[0];
    else if (e.key === 'End') target = enabled[enabled.length - 1];
    else return;
    e.preventDefault();
    if (!target) return;
    target.focus();
    this.propose(target, 'keyboard');
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.syncRadios();
    if (this.internals) {
      this.internals.role = 'radiogroup';
      this.internals.ariaLabel = this.label || null;
      this.internals.ariaRequired = this.required ? 'true' : null;
      this.internals.ariaInvalid = this.validation.showError ? 'true' : null;
      this.internals.ariaReadOnly = this.readonly ? 'true' : null;
    }
  }

  private syncRadios() {
    const radios = this.radios;
    const groupDisabled = this.isDisabled;
    for (const r of radios) {
      r.groupDisabled = groupDisabled;
      r.dataset['appearance'] = this.appearance;
      r.dataset['size'] = this.size;
      r.checked = !!this.value && r.value === this.value;
    }
    // Exactly one Tab stop: the selected radio, or the first enabled one.
    const enabled = radios.filter((r) => !r.disabled && !groupDisabled);
    const stop = enabled.find((r) => r.checked) ?? enabled[0];
    for (const r of radios) {
      // Disabled radios get no tabindex at all: -1 would still let a click focus them (BUG-RADIO-01).
      if (r.disabled || groupDisabled) r.removeAttribute('tabindex');
      else r.tabIndex = r === stop ? 0 : -1;
    }
  }

  override render() {
    const showError = this.validation.showError && !!this.errorText;
    return html`<div part="form-control" class="form-control">
      <div part="label" class="label" id=${this.ids.id('label')} ?hidden=${!this.label} aria-hidden="true">
        <slot name="label">${this.label}</slot>${
          this.required ? html`<span class="required" aria-hidden="true">*</span>` : nothing
        }
      </div>
      <div part="items" class="items"><slot @slotchange=${() => this.syncRadios()}></slot></div>
      <div part="error-text" class="error" ?hidden=${!showError}>${this.errorText}</div>
      <div part="help-text" class="help" ?hidden=${!this.helpText}><slot name="help-text">${this.helpText}</slot></div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-radio-group': PrismRadioGroup;
  }
}
