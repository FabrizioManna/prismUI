import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismCheckbox } from './prism-checkbox.js';
import styles from './prism-checkbox-group.css?inline';

/**
 * Group of `prism-checkbox` (controlled, form-associated). `value` is the list of checked values: the group
 * checks its children from it. A child's click emits ONE `prism-change { value, previousValue, reason }` from
 * the group with the proposed list, then the native `input` and `change`. `select-all` adds a "Select all"
 * checkbox whose mixed state is derived from `value`.
 *
 * @summary Accessible checkbox group (fieldset + legend).
 * @slot - `prism-checkbox` elements.
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-change - Proposed list of values (click, keyboard, select-all, reset, restore).
 * @csspart form-control - Fieldset.
 * @csspart label - Legend.
 * @csspart select-all - "Select all" checkbox.
 * @csspart items - Wrapper of the checkboxes.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 */
export class PrismCheckboxGroup extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-checkbox-group';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled list of checked values. */
  @property({ attribute: false }) value: string[] = [];
  @property({ attribute: false }) defaultValue: string[] = [];
  @property() label = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property({ reflect: true }) orientation: 'vertical' | 'horizontal' = 'vertical';
  @property({ type: Boolean, attribute: 'select-all' }) selectAll = false;
  @property({ attribute: 'select-all-label' }) selectAllLabel = '';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);

  private get items(): PrismCheckbox[] {
    return Array.from(this.querySelectorAll<PrismCheckbox>('prism-checkbox'));
  }
  private get enabledValues(): string[] {
    return this.items.filter((c) => !c.disabled).map((c) => c.value);
  }

  protected override formValue(): FormData | null {
    const data = new FormData();
    for (const v of this.value) data.append(this.name, v);
    return data;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.items[0] ?? undefined;
    if (this.required && this.value.length === 0)
      return { flags: { valueMissing: true }, message: this.errorText || 'Required', anchor };
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.validation.reset();
    this.emitChange('value', [...this.defaultValue], { reason: 'reset', native: false });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (state instanceof FormData)
      this.emitChange('value', state.getAll(this.name).map(String), { reason: mode, native: false });
  }

  /** Called by a child checkbox instead of emitting its own `prism-change`. */
  handleChildRequest(checkbox: PrismCheckbox, checked: boolean, reason: 'click' | 'keyboard'): void {
    if (this.isDisabled || this.readonly) return;
    this.validation.markTouched();
    const rest = this.value.filter((v) => v !== checkbox.value);
    const next = checked
      ? this.items.map((c) => c.value).filter((v) => v === checkbox.value || rest.includes(v))
      : rest;
    this.emitChange('value', next, { reason });
  }

  private onSelectAll = (_cb: PrismCheckbox, checked: boolean) => {
    if (this.isDisabled || this.readonly) return;
    this.validation.markTouched();
    const enabled = this.enabledValues;
    // Disabled values keep their state; enabled ones are all added or all removed.
    const kept = this.value.filter((v) => !enabled.includes(v));
    this.emitChange('value', checked ? [...kept, ...enabled] : kept, { reason: 'select-all' });
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.syncChildren();
  }

  private syncChildren() {
    for (const c of this.items) {
      c.checked = this.value.includes(c.value);
      if (this.formDisabled || this.disabled) c.setAttribute('aria-disabled', 'true');
    }
  }

  override render() {
    const showError = this.validation.showError && !!this.errorText;
    const describedBy = [this.helpText && this.ids.id('help'), showError && this.ids.id('error')]
      .filter(Boolean)
      .join(' ');
    const enabled = this.enabledValues;
    const selectedEnabled = enabled.filter((v) => this.value.includes(v)).length;
    const all = enabled.length > 0 && selectedEnabled === enabled.length;
    const some = selectedEnabled > 0 && !all;
    return html`<fieldset
      part="form-control"
      class="form-control"
      ?disabled=${this.isDisabled}
      aria-describedby=${ifDefined(describedBy || undefined)}
      aria-invalid=${ifDefined(this.validation.showError ? 'true' : undefined)}
      aria-required=${ifDefined(this.required ? 'true' : undefined)}
    >
      <legend part="label" class="label" ?hidden=${!this.label}>
        ${this.label}${this.required ? html`<span class="required" aria-hidden="true">*</span>` : nothing}
      </legend>
      ${
        this.selectAll
          ? html`<prism-checkbox
              part="select-all"
              class="select-all"
              label=${this.selectAllLabel || this.localize.term('selectAll')}
              .checked=${all}
              .indeterminate=${some}
              .requestHandler=${this.onSelectAll}
              ?disabled=${this.isDisabled}
            ></prism-checkbox>`
          : nothing
      }
      <div part="items" class="items"><slot @slotchange=${() => this.requestUpdate()}></slot></div>
      <div part="error-text" class="error" id=${this.ids.id('error')} ?hidden=${!showError}>${this.errorText}</div>
      <div part="help-text" class="help" id=${this.ids.id('help')} ?hidden=${!this.helpText}>${this.helpText}</div>
    </fieldset>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-checkbox-group': PrismCheckboxGroup;
  }
}
