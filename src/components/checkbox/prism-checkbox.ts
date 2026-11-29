import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import type { PrismSize } from '../../core/types.js';
import '../icon/define.js';
import styles from './prism-checkbox.css?inline';

/** Receives a child's toggle request instead of a `prism-change` from the child (group, select-all). */
export interface PrismCheckboxRequestHandler {
  (checkbox: PrismCheckbox, checked: boolean, reason: 'click' | 'keyboard'): void;
}

/**
 * Checkbox (controlled, form-associated). A click or `Space` on the box or the label proposes the new state:
 * `prism-change { checked, indeterminate: false, value, reason }`, then the native `input` and `change`.
 * The box shows `checked` / `indeterminate` as received: the browser's own toggle is canceled.
 * Inside a `prism-checkbox-group` the request goes to the group, which emits its own `prism-change`.
 *
 * @summary Accessible glass checkbox.
 * @slot - Label (instead of `label`).
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-change - Proposed state (click, keyboard, reset, restore).
 * @csspart base - Clickable row (`<label>`).
 * @csspart control - Box.
 * @csspart checked-icon - Check mark.
 * @csspart indeterminate-icon - Dash for the mixed state.
 * @csspart label - Label.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @cssprop --prism-checkbox-size - Box size.
 * @cssprop --prism-checkbox-radius - Box radius.
 * @cssprop --prism-checkbox-bg - Box background.
 * @cssprop --prism-checkbox-bg-checked - Checked background.
 * @cssprop --prism-checkbox-border-color - Box border.
 * @cssprop --prism-checkbox-check-color - Check mark colour.
 */
export class PrismCheckbox extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-checkbox';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state. While `prism-change` / native events are dispatched it reads the proposed value. */
  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean, attribute: 'default-checked' }) defaultChecked = false;
  /** Controlled mixed state (set by the owner, never computed). */
  @property({ type: Boolean, reflect: true }) indeterminate = false;
  @property() value = 'on';
  @property({ reflect: true }) label = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property({ reflect: true }) size: PrismSize = 'md';
  /** Set by a container (select-all) to receive the request instead of a `prism-change`. */
  @property({ attribute: false }) requestHandler?: PrismCheckboxRequestHandler;

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly slots = new HasSlotController(this, ['[default]', 'help-text']);
  private readonly ids = new IdController(this);
  private keyboardActivation = false;

  private get inputEl(): HTMLInputElement | null {
    return this.renderRoot?.querySelector('input') ?? null;
  }

  /** The group that owns this checkbox, if any. */
  private get group(): (HTMLElement & { name: string; handleChildRequest: PrismCheckboxRequestHandler }) | null {
    const g = this.parentElement?.closest('prism-checkbox-group');
    return (g as never) ?? null;
  }

  protected override formValue(): string | null {
    if (this.group?.name) return null; // the group submits the values
    return this.checked ? this.value : null;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.inputEl ?? undefined;
    if (this.required && !this.checked)
      return { flags: { valueMissing: true }, message: this.inputEl?.validationMessage || 'Required', anchor };
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.validation.reset();
    if (this.group) return; // the group resets its value
    this.emitChange('checked', this.defaultChecked, {
      reason: 'reset',
      native: false,
      detail: { checked: this.defaultChecked, indeterminate: false, value: this.value },
    });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (this.group) return;
    const checked = state !== null;
    this.emitChange('checked', checked, {
      reason: mode,
      native: false,
      detail: { checked, indeterminate: false, value: this.value },
    });
  }

  /** The browser toggles the native box: cancel it and turn the click into a request. */
  private onClick(event: MouseEvent) {
    event.preventDefault();
    const reason = this.keyboardActivation ? 'keyboard' : 'click';
    this.keyboardActivation = false;
    if (this.isDisabled || this.readonly) return;
    this.validation.markTouched();
    const proposed = this.indeterminate ? true : !this.checked;
    const handler = this.requestHandler ?? this.group?.handleChildRequest.bind(this.group);
    if (handler) handler(this, proposed, reason);
    else
      this.emitChange('checked', proposed, {
        reason,
        detail: { checked: proposed, indeterminate: false, value: this.value },
      });
    // The native box is restored after the click dispatch: realign it to the properties afterwards.
    setTimeout(() => this.realign());
  }

  private realign() {
    const input = this.inputEl;
    if (!input) return;
    input.checked = this.checked;
    input.indeterminate = this.indeterminate;
  }

  override render() {
    const hasHelp = !!this.helpText || this.slots.test('help-text');
    const showError = this.validation.showError && !!this.errorText;
    const describedBy = [hasHelp && this.ids.id('help'), showError && this.ids.id('error')].filter(Boolean).join(' ');
    return html`<label part="base" class="base">
        <span part="control" class="control prism-control">
          <input
            class="input"
            type="checkbox"
            data-focus-target
            .checked=${live(this.checked)}
            .indeterminate=${live(this.indeterminate)}
            ?disabled=${this.isDisabled}
            ?required=${this.required}
            aria-readonly=${ifDefined(this.readonly ? 'true' : undefined)}
            aria-invalid=${this.validation.showError ? 'true' : 'false'}
            aria-describedby=${ifDefined(describedBy || undefined)}
            @click=${this.onClick}
            @keydown=${(e: KeyboardEvent) => (this.keyboardActivation = e.key === ' ')}
            @input=${(e: Event) => e.stopPropagation()}
            @change=${(e: Event) => e.stopPropagation()}
          />
          ${
            this.indeterminate
              ? html`<prism-icon
                  part="indeterminate-icon"
                  class="icon"
                  name="prism:minus"
                  aria-hidden="true"
                ></prism-icon>`
              : this.checked
                ? html`<prism-icon part="checked-icon" class="icon" name="prism:check" aria-hidden="true"></prism-icon>`
                : nothing
          }
        </span>
        <span part="label" class="label"><slot>${this.label}</slot></span>
      </label>
      <div part="error-text" class="error" id=${this.ids.id('error')} ?hidden=${!showError}>${this.errorText}</div>
      <div part="help-text" class="help" id=${this.ids.id('help')} ?hidden=${!hasHelp}>
        <slot name="help-text">${this.helpText}</slot>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-checkbox': PrismCheckbox;
  }
}
