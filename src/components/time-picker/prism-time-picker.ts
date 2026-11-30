import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { Clock } from 'lucide-static';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import { DismissController } from '../../core/controllers/dismiss-controller.js';
import { MediaQueryController, PRISM_MEDIA } from '../../core/controllers/media-query-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { PrismIcon } from '../icon/prism-icon.js';
import '../icon/define.js';
import type { PrismSize } from '../../core/types.js';
import {
  formatTimeDisplay,
  generateTimeOptions,
  getTimePickerStrings,
  isTimeInRange,
  parseIsoTime,
  parseUserTimeInput,
  resolveHourCycle,
  timePartsToSeconds,
  type PrismTimePickerStrings,
  type TimeOption,
} from './time-utils.js';
import styles from './prism-time-picker.css?inline';

export type { PrismTimePickerStrings } from './time-utils.js';

PrismIcon.register({ 'prism:clock': Clock });

/**
 * Form-associated time picker (controlled). On coarse-pointer touch devices it renders a native
 * `<input type="time">`; on fine-pointer devices it renders a combobox text field + trigger button
 * with a controlled APG listbox popover of step-generated times.
 *
 * Typed text is parsed on commit (blur or Enter): valid 24h or 12h times emit `prism-change` + native
 * `change`; unparsable or out-of-range times emit `prism-invalid { input, reason }` and revert to `value`.
 *
 * @summary Accessible glass time picker.
 * @fires prism-input - Draft text while typing.
 * @fires prism-change - Proposed time (`HH:mm` or `HH:mm:ss`) or empty string (`pick`, `commit`, `enter`, `clear`, `reset`, `restore`).
 * @fires prism-invalid - Rejected typed input (`{ input, reason }`) or form validation failure.
 * @fires prism-open-request - Asks the owner to open the time listbox (`trigger`).
 * @fires prism-close-request - Asks the owner to close the time listbox (`select`, `escape`, `outside`, `trigger`, `tab`).
 * @fires prism-open - `open` became true.
 * @fires prism-close - `open` became false.
 * @csspart form-control - Outer wrapper.
 * @csspart label - Label element.
 * @csspart required-indicator - Required asterisk.
 * @csspart input-wrapper - Field wrapper around the input and trigger button.
 * @csspart input - Native `<input>` (text combobox or time).
 * @csspart trigger - Listbox toggle button (fine pointer).
 * @csspart listbox - Popover listbox of times.
 * @csspart option - Individual time option in the listbox.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @cssprop --prism-time-picker-bg - Field background (default `--prism-glass-surface-solid-1`).
 * @cssprop --prism-time-picker-border-color - Field border colour.
 * @cssprop --prism-time-picker-radius - Field border radius.
 * @cssprop --prism-time-picker-height - Field height.
 */
export class PrismTimePicker extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-time-picker';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled time value (`HH:mm` or `HH:mm:ss` when `step` includes seconds) or `''`. */
  @property() value = '';

  /** Default value used on form reset. */
  @property({ attribute: 'default-value' }) defaultValue = '';

  /** Controlled listbox open state (fine-pointer mode). */
  @property({ type: Boolean, reflect: true }) open = false;

  @property() label = '';
  @property() placeholder = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property() min?: string;
  @property() max?: string;
  /** Interval between options in minutes (default `30`; values with fractional minutes enable seconds). */
  @property({ type: Number }) step = 30;
  /** Display hour cycle (`'12'` or `'24'`). Derived from locale when omitted. */
  @property({ attribute: 'hour-cycle' }) hourCycle: '12' | '24' | '' = '';
  @property({ reflect: true }) size: PrismSize = 'md';
  @property({ attribute: false }) strings: Partial<PrismTimePickerStrings> = {};

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly overlay = new OverlayStateController(this);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly coarseQuery = new MediaQueryController(this, PRISM_MEDIA.coarse);

  @state() private draft: string | null = null;
  @state() private activeIndex = -1;

  constructor() {
    super();
    new DismissController(this, () => {
      if (!this.useNative) this.overlay.requestClose('outside');
    });
  }

  private get useNative(): boolean {
    return this.coarseQuery.matches;
  }

  private get includeSeconds(): boolean {
    const stepSeconds = Math.max(1, Math.round((this.step > 0 ? this.step : 30) * 60));
    return stepSeconds % 60 !== 0;
  }

  private get effectiveHourCycle(): '12' | '24' {
    return resolveHourCycle(this.localize.lang, this.hourCycle);
  }

  private get options(): TimeOption[] {
    return generateTimeOptions(this.step, this.localize.lang, this.effectiveHourCycle, this.min, this.max);
  }

  private get inputEl(): HTMLInputElement | null {
    return this.renderRoot?.querySelector<HTMLInputElement>('input[part~="input"]') ?? null;
  }

  private get listboxEl(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part~="listbox"]') ?? null;
  }

  protected override formValue(): string {
    return this.value;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.inputEl ?? undefined;
    const strs = getTimePickerStrings(this.localize.lang, this.strings);
    if (this.required && !this.value) {
      return { flags: { valueMissing: true }, message: strs.chooseTime, anchor };
    }
    if (this.value) {
      const p = parseIsoTime(this.value);
      if (!p) return { flags: { badInput: true }, message: strs.invalidTime, anchor };
      const sec = timePartsToSeconds(p);
      if (this.min) {
        const minP = parseIsoTime(this.min);
        if (minP && sec < timePartsToSeconds(minP)) {
          return { flags: { rangeUnderflow: true }, message: strs.timeOutOfRange, anchor };
        }
      }
      if (this.max) {
        const maxP = parseIsoTime(this.max);
        if (maxP && sec > timePartsToSeconds(maxP)) {
          return { flags: { rangeOverflow: true }, message: strs.timeOutOfRange, anchor };
        }
      }
    }
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.draft = null;
    this.validation.reset();
    this.emitChange('value', this.defaultValue, { reason: 'reset', native: false });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') {
      this.draft = null;
      this.emitChange('value', state, { reason: mode, native: false });
    }
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('value') && this.draft !== null && this.draft === this.value) {
      this.draft = null;
    }
    if (changed.has('open') && this.open) {
      const opts = this.options;
      const idx = opts.findIndex((o) => o.value === this.value);
      this.activeIndex = idx >= 0 ? idx : opts.length > 0 ? 0 : -1;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.useNative) return;
    const popup = this.listboxEl;
    if (!popup) return;
    if (changed.has('open')) {
      if (this.open) {
        if (!popup.matches(':popover-open')) popup.showPopover();
        this.positionPopover(popup);
        this.scrollActiveIntoView();
      } else if (popup.matches(':popover-open')) {
        popup.hidePopover();
      }
    } else if (this.open) {
      this.scrollActiveIntoView();
    }
  }

  private positionPopover(popup: HTMLElement): void {
    const anchor = this.renderRoot.querySelector<HTMLElement>('[part~="input-wrapper"]');
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const below = innerHeight - r.bottom;
    popup.style.minWidth = `${r.width}px`;
    const w = popup.offsetWidth || r.width;
    const h = popup.offsetHeight || 240;
    popup.style.left = `${Math.max(0, Math.min(r.left, innerWidth - w))}px`;
    if (below < h && r.top > below) {
      popup.style.top = `${Math.max(0, r.top - h - 4)}px`;
    } else {
      popup.style.top = `${r.bottom + 4}px`;
    }
  }

  private scrollActiveIntoView(): void {
    const active = this.renderRoot.querySelector<HTMLElement>('[part~="option"][data-active]');
    active?.scrollIntoView({ block: 'nearest' });
  }

  private onNativeChange(event: Event): void {
    event.stopPropagation();
    if (this.isDisabled || this.readonly) return;
    const target = event.target as HTMLInputElement;
    const proposed = target.value;
    this.validation.markTouched();
    this.emitChange('value', proposed, { reason: proposed ? 'pick' : 'clear', native: 'input-change' });
  }

  private onTextInput(event: Event): void {
    event.stopPropagation();
    if (this.isDisabled || this.readonly) return;
    const target = event.target as HTMLInputElement;
    this.draft = target.value;
    this.emitInput('value', target.value);
  }

  private commitDraft(viaEnter: boolean): void {
    if (this.draft === null) return;
    const raw = this.draft;
    this.draft = null;
    this.validation.markTouched();
    const strs = getTimePickerStrings(this.localize.lang, this.strings);
    const trimmed = raw.trim();

    if (trimmed === '') {
      if (this.value !== '') {
        this.emitChange('value', '', { reason: viaEnter ? 'enter' : 'clear', native: 'change' });
      }
      return;
    }

    const parsed = parseUserTimeInput(trimmed, this.includeSeconds);
    if (!parsed) {
      this.emit('prism-invalid', { input: raw, reason: 'parse', message: strs.invalidTime });
      return;
    }
    if (!isTimeInRange(parsed, this.min, this.max)) {
      this.emit('prism-invalid', { input: raw, reason: 'range', message: strs.timeOutOfRange });
      return;
    }

    this.emitChange('value', parsed, { reason: viaEnter ? 'enter' : 'commit', native: 'change' });
  }

  private selectOption(option: TimeOption): void {
    if (this.isDisabled || this.readonly) return;
    this.draft = null;
    this.validation.markTouched();
    this.emitChange('value', option.value, { reason: 'pick', native: 'input-change' });
    this.overlay.requestClose('select');
  }

  private onTextKeydown(event: KeyboardEvent): void {
    if (this.isDisabled) return;
    const opts = this.options;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.open) {
        if (!this.readonly) this.overlay.requestOpen('trigger');
      } else if (opts.length > 0) {
        this.activeIndex = (this.activeIndex + 1) % opts.length;
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open) {
        if (!this.readonly) this.overlay.requestOpen('trigger');
      } else if (opts.length > 0) {
        this.activeIndex = (this.activeIndex - 1 + opts.length) % opts.length;
      }
    } else if (event.key === 'Home' && this.open && opts.length > 0) {
      event.preventDefault();
      this.activeIndex = 0;
    } else if (event.key === 'End' && this.open && opts.length > 0) {
      event.preventDefault();
      this.activeIndex = opts.length - 1;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (this.open && this.draft === null && this.activeIndex >= 0 && opts[this.activeIndex]) {
        this.selectOption(opts[this.activeIndex]!);
      } else {
        this.commitDraft(true);
        if (this.open) this.overlay.requestClose('select');
      }
    } else if (event.key === 'Escape' && this.open) {
      event.preventDefault();
      event.stopPropagation();
      this.overlay.requestClose('escape');
    } else if (event.key === 'Tab' && this.open) {
      this.overlay.requestClose('tab');
    }
  }

  private onTriggerClick(): void {
    if (this.isDisabled || this.readonly) return;
    if (this.open) this.overlay.requestClose('trigger');
    else this.overlay.requestOpen('trigger');
    this.inputEl?.focus();
  }

  override render() {
    const lang = this.localize.lang;
    const strs = getTimePickerStrings(lang, this.strings);
    const inputId = this.ids.id('input');
    const helpId = this.ids.id('help');
    const errorId = this.ids.id('error');
    const listboxId = this.ids.id('listbox');
    const showError = this.validation.showError;
    const errorMsg = this.errorText || (showError ? this.validationMessage : '');
    const describedBy = [this.helpText ? helpId : '', showError && errorMsg ? errorId : ''].filter(Boolean).join(' ');
    const native = this.useNative;
    const incSec = this.includeSeconds;
    const hc = this.effectiveHourCycle;
    const formattedValue = this.value ? formatTimeDisplay(this.value, lang, hc, incSec) : '';
    const displayValue = this.draft ?? formattedValue;
    const opts = this.open && !native ? this.options : [];
    const activeOptId =
      this.open && this.activeIndex >= 0 && this.activeIndex < opts.length
        ? `${listboxId}-opt-${this.activeIndex}`
        : undefined;
    const nativeStep = Math.max(1, Math.round((this.step > 0 ? this.step : 30) * 60));

    return html`<div part="form-control" class="form-control">
      ${
        this.label
          ? html`<label part="label" class="label" id=${this.ids.id('label')} for=${inputId}
              >${this.label}${
                this.required
                  ? html`<span part="required-indicator" class="required" aria-hidden="true">*</span>`
                  : nothing
              }</label
            >`
          : nothing
      }
      <div
        part="input-wrapper"
        class="wrapper prism-input prism-glass"
        ?data-invalid=${showError}
        ?data-native=${native}
      >
        ${
          native
            ? html`<input
                part="input"
                class="input"
                id=${inputId}
                type="time"
                data-focus-target
                .value=${live(this.value)}
                min=${ifDefined(this.min)}
                max=${ifDefined(this.max)}
                step=${nativeStep}
                ?disabled=${this.isDisabled}
                ?readonly=${this.readonly}
                ?required=${this.required}
                aria-invalid=${showError ? 'true' : nothing}
                aria-describedby=${describedBy || nothing}
                @input=${(e: Event) => e.stopPropagation()}
                @change=${this.onNativeChange}
              />`
            : html`<input
                  part="input"
                  class="input"
                  id=${inputId}
                  type="text"
                  role="combobox"
                  autocomplete="off"
                  data-focus-target
                  .value=${live(displayValue)}
                  placeholder=${this.placeholder || (incSec ? 'HH:MM:SS' : 'HH:MM')}
                  ?disabled=${this.isDisabled}
                  ?readonly=${this.readonly}
                  ?required=${this.required}
                  aria-autocomplete="list"
                  aria-haspopup="listbox"
                  aria-expanded=${this.open ? 'true' : 'false'}
                  aria-controls=${listboxId}
                  aria-activedescendant=${ifDefined(activeOptId)}
                  aria-labelledby=${this.label ? this.ids.id('label') : nothing}
                  aria-label=${!this.label ? strs.chooseTime : nothing}
                  aria-invalid=${showError ? 'true' : nothing}
                  aria-describedby=${describedBy || nothing}
                  @input=${this.onTextInput}
                  @blur=${() => this.commitDraft(false)}
                  @keydown=${this.onTextKeydown}
                />
                <button
                  type="button"
                  part="trigger"
                  class="trigger prism-focusable"
                  tabindex="-1"
                  ?disabled=${this.isDisabled || this.readonly}
                  aria-label=${strs.chooseTime}
                  aria-expanded=${this.open ? 'true' : 'false'}
                  aria-controls=${listboxId}
                  @mousedown=${(e: MouseEvent) => e.preventDefault()}
                  @click=${this.onTriggerClick}
                >
                  <prism-icon name="prism:clock"></prism-icon>
                </button>`
        }
      </div>
      ${
        !native
          ? html`<div
              part="listbox"
              class="listbox prism-popover prism-glass"
              id=${listboxId}
              popover="manual"
              role="listbox"
              aria-label=${this.label || strs.chooseTime}
            >
              ${
                this.open
                  ? opts.length > 0
                    ? opts.map((opt, idx) => {
                        const isSelected = opt.value === this.value;
                        const isActive = idx === this.activeIndex;
                        // eslint-disable-next-line lit-a11y/click-events-have-key-events
                        return html`<div
                          part="option"
                          class="option"
                          id="${listboxId}-opt-${idx}"
                          role="option"
                          data-value=${opt.value}
                          aria-selected=${isSelected ? 'true' : 'false'}
                          ?data-active=${isActive}
                          @mousedown=${(e: MouseEvent) => e.preventDefault()}
                          @click=${() => this.selectOption(opt)}
                        >
                          <span>${opt.label}</span>
                          ${isSelected ? html`<prism-icon name="prism:check" size="sm"></prism-icon>` : nothing}
                        </div>`;
                      })
                    : html`<div class="empty">${strs.noTimes}</div>`
                  : nothing
              }
            </div>`
          : nothing
      }
      ${
        this.helpText || (showError && errorMsg)
          ? html`<div class="messages">
              ${
                showError && errorMsg
                  ? html`<div part="error-text" class="error" id=${errorId} role="alert">
                      <prism-icon name="prism:alert" size="sm"></prism-icon> <span>${errorMsg}</span>
                    </div>`
                  : nothing
              }
              ${this.helpText ? html`<div part="help-text" class="help" id=${helpId}>${this.helpText}</div>` : nothing}
            </div>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-time-picker': PrismTimePicker;
  }
}
