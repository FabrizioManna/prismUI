import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismSize } from '../../core/types.js';
import styles from './prism-switch.css?inline';

let warnedNoName = false;

/**
 * Switch (APG Switch, controlled, form-associated): `<button role="switch">` in the shadow root. A click or tap on
 * the track or the label, `Space` and `Enter` emit ONE `prism-change { checked, value, reason }`, then the native
 * `input` and `change`; the thumb and `aria-checked` move only when the owner sets `checked`. With `loading`
 * (`aria-busy`) activations are ignored and "Updating…" is announced after 1 s.
 *
 * @summary Accessible glass switch.
 * @slot - Label (instead of `label`).
 * @slot on-label - Visible text when on (`aria-hidden`).
 * @slot off-label - Visible text when off (`aria-hidden`).
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-change - Proposed state: `{ checked, value, reason: 'click' | 'keyboard' | 'reset' | 'restore' }`.
 * @csspart base - Row (label + switch), all of it is the target.
 * @csspart track - The `role="switch"` button.
 * @csspart thumb - Thumb.
 * @csspart label - Label.
 * @csspart help-text - Help text.
 * @cssprop --prism-switch-width - Track width.
 * @cssprop --prism-switch-height - Track height.
 * @cssprop --prism-switch-track-bg - Track background (off).
 * @cssprop --prism-switch-track-border-color - Track border (off).
 * @cssprop --prism-switch-track-bg-checked - Track background (on).
 * @cssprop --prism-switch-thumb-bg - Thumb colour (on).
 * @cssprop --prism-switch-thumb-size - Thumb size.
 */
export class PrismSwitch extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-switch';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state. While `prism-change` / native events are dispatched it reads the proposed value. */
  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean, attribute: 'default-checked' }) defaultChecked = false;
  @property() value = 'on';
  @property() label = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ reflect: true }) size: PrismSize = 'md';
  @property({ reflect: true, attribute: 'label-position' }) labelPosition: 'start' | 'end' = 'end';
  /** Pending: state and focus unchanged, activations ignored. */
  @property({ type: Boolean, reflect: true }) loading = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly slots = new HasSlotController(this, ['[default]', 'help-text', 'on-label', 'off-label']);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private keyboardActivation = false;
  private loadingTimer: ReturnType<typeof setTimeout> | undefined;

  private get button(): HTMLButtonElement | null {
    return this.renderRoot?.querySelector('button') ?? null;
  }

  protected override formValue(): string | null {
    return this.checked ? this.value : null;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.button ?? undefined;
    if (this.required && !this.checked) return { flags: { valueMissing: true }, message: 'Required', anchor };
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.validation.reset();
    this.emitChange('checked', this.defaultChecked, {
      reason: 'reset',
      native: false,
      detail: { checked: this.defaultChecked, value: this.value },
    });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    const checked = state !== null;
    this.emitChange('checked', checked, { reason: mode, native: false, detail: { checked, value: this.value } });
  }

  constructor() {
    super();
    this.addEventListener('click', this.onClick);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.loadingTimer);
  }

  protected override firstUpdated(): void {
    if (!warnedNoName && !this.label && !this.slots.test('[default]') && !this.getAttribute('aria-label')) {
      warnedNoName = true;
      console.warn('[prismUI] prism-switch needs a visible label (label attribute or slot) or aria-label.');
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('loading')) {
      clearTimeout(this.loadingTimer);
      if (this.loading)
        this.loadingTimer = setTimeout(() => PrismAnnouncer.announce(this.localize.term('updating')), 1000);
    }
  }

  /** Click on the track or anywhere on the row (label included). */
  private onClick = (e: MouseEvent) => {
    const reason = this.keyboardActivation ? 'keyboard' : 'click';
    this.keyboardActivation = false;
    if ((e.composedPath()[0] as Element | undefined)?.closest?.('[part="help-text"]')) return;
    if (this.isDisabled || this.readonly || this.loading) return;
    this.validation.markTouched();
    const proposed = !this.checked;
    this.emitChange('checked', proposed, { reason, detail: { checked: proposed, value: this.value } });
  };

  override render() {
    const hasLabel = !!this.label || this.slots.test('[default]');
    const hasHelp = !!this.helpText || this.slots.test('help-text');
    const hostLabel = this.getAttribute('aria-label');
    return html`<div part="base" class="base">
        <button
          part="track"
          class="track"
          type="button"
          role="switch"
          data-focus-target
          aria-checked=${this.checked ? 'true' : 'false'}
          aria-labelledby=${ifDefined(hasLabel ? this.ids.id('label') : undefined)}
          aria-label=${ifDefined(!hasLabel && hostLabel ? hostLabel : undefined)}
          aria-describedby=${ifDefined(hasHelp ? this.ids.id('help') : undefined)}
          aria-readonly=${ifDefined(this.readonly ? 'true' : undefined)}
          aria-busy=${ifDefined(this.loading ? 'true' : undefined)}
          aria-required=${ifDefined(this.required ? 'true' : undefined)}
          ?disabled=${this.isDisabled}
          @keydown=${(e: KeyboardEvent) => (this.keyboardActivation = e.key === ' ' || e.key === 'Enter')}
        >
          <span part="thumb" class="thumb">${this.loading ? html`<span class="spinner"></span>` : nothing}</span>
        </button>
        <span part="label" class="label" id=${this.ids.id('label')} ?hidden=${!hasLabel}
          ><slot>${this.label}</slot></span
        >
        <span class="state" aria-hidden="true"><slot name=${this.checked ? 'on-label' : 'off-label'}></slot></span>
      </div>
      <div part="help-text" class="help" id=${this.ids.id('help')} ?hidden=${!hasHelp}>
        <slot name="help-text">${this.helpText}</slot>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-switch': PrismSwitch;
  }
}
