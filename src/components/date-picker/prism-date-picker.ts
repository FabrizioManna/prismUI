import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { Calendar } from 'lucide-static';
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
import '../calendar/define.js';
import type { PrismCalendar } from '../calendar/prism-calendar.js';
import {
  formatIsoDate,
  getCalendarStrings,
  isDateInRange,
  isValidIsoDate,
  parseIsoDate,
  todayIso,
  type PrismCalendarStrings,
} from '../calendar/calendar-utils.js';
import type { PrismSize } from '../../core/types.js';
import styles from './prism-date-picker.css?inline';

PrismIcon.register({ 'prism:calendar': Calendar });

/**
 * Parses typed date input into an ISO `yyyy-mm-dd` string, or `null` if unparsable.
 * Accepts ISO `yyyy-mm-dd` and slash/dot/dash separated `dd/mm/yyyy` or `mm/dd/yyyy` depending on locale.
 */
function parseUserDateInput(raw: string, lang: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isValidIsoDate(trimmed)) return trimmed;

  const sep = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  if (!sep) return null;
  const a = Number(sep[1]);
  const b = Number(sep[2]);
  const year = Number(sep[3]);
  const lc = lang.toLowerCase();
  const monthFirst = lc === 'en-us' || lc.startsWith('en-us-');
  const month = monthFirst ? a : b;
  const day = monthFirst ? b : a;
  const iso = formatIsoDate(year, month, day);
  return isValidIsoDate(iso) ? iso : null;
}

/**
 * Form-associated date picker (controlled). On coarse-pointer touch devices it renders a native
 * `<input type="date">`; on fine-pointer devices it renders a text field with a trigger button that
 * opens a controlled popover containing `<prism-calendar>`.
 *
 * Typed text is parsed on commit (blur or Enter): valid dates emit `prism-change` + native `change`;
 * unparsable, out-of-range, or disabled dates emit `prism-invalid { input, reason }` and revert to `value`.
 *
 * @summary Accessible glass date picker.
 * @fires prism-input - Draft text while typing.
 * @fires prism-change - Proposed ISO date (`yyyy-mm-dd`) or empty string (`pick`, `commit`, `enter`, `clear`, `reset`, `restore`).
 * @fires prism-invalid - Rejected typed input (`{ input, reason }`) or form validation failure.
 * @fires prism-open-request - Asks the owner to open the calendar popover (`trigger`).
 * @fires prism-close-request - Asks the owner to close the calendar popover (`select`, `escape`, `outside`, `trigger`).
 * @fires prism-open - `open` became true.
 * @fires prism-close - `open` became false.
 * @csspart form-control - Outer wrapper.
 * @csspart label - Label element.
 * @csspart required-indicator - Required asterisk.
 * @csspart input-wrapper - Field wrapper around the input and trigger button.
 * @csspart input - Native `<input>` (text or date).
 * @csspart trigger - Calendar popover trigger button (fine pointer).
 * @csspart popover - Popover container hosting `<prism-calendar>`.
 * @csspart calendar - Inner `<prism-calendar>` element.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @cssprop --prism-date-picker-bg - Field background (default `--prism-glass-surface-solid-1`).
 * @cssprop --prism-date-picker-border-color - Field border colour.
 * @cssprop --prism-date-picker-radius - Field border radius.
 * @cssprop --prism-date-picker-height - Field height.
 */
export class PrismDatePicker extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-date-picker';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled ISO date value (`yyyy-mm-dd`) or `''`. */
  @property() value = '';

  /** Default value used on form reset. */
  @property({ attribute: 'default-value' }) defaultValue = '';

  /** Controlled popover open state (fine-pointer mode). */
  @property({ type: Boolean, reflect: true }) open = false;

  @property() label = '';
  @property() placeholder = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property() min?: string;
  @property() max?: string;
  @property({ reflect: true }) size: PrismSize = 'md';
  @property({ type: Number, attribute: 'first-day-of-week' }) firstDayOfWeek?: number;
  @property({ attribute: false }) isDateDisabled?: (isoDate: string) => boolean;
  @property({ attribute: false }) strings: Partial<PrismCalendarStrings> = {};

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly overlay = new OverlayStateController(this);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly coarseQuery = new MediaQueryController(this, PRISM_MEDIA.coarse);

  /** Ephemeral uncommitted text draft in fine-pointer mode. */
  @state() private draft: string | null = null;
  /** Ephemeral displayed month for the inner calendar popover. */
  @state() private viewMonth = '';

  constructor() {
    super();
    new DismissController(this, () => {
      if (!this.useNative) this.overlay.requestClose('outside');
    });
  }

  private get useNative(): boolean {
    return this.coarseQuery.matches;
  }

  private get inputEl(): HTMLInputElement | null {
    return this.renderRoot?.querySelector<HTMLInputElement>('input[part~="input"]') ?? null;
  }

  private get popoverEl(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part~="popover"]') ?? null;
  }

  private get calendarEl(): PrismCalendar | null {
    return this.renderRoot?.querySelector<PrismCalendar>('prism-calendar') ?? null;
  }

  protected override formValue(): string {
    return this.value;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.inputEl ?? undefined;
    const strs = getCalendarStrings(this.localize.lang, this.strings);
    if (this.required && !this.value) {
      return { flags: { valueMissing: true }, message: strs.chooseDate, anchor };
    }
    if (this.value && !isValidIsoDate(this.value)) {
      return { flags: { badInput: true }, message: strs.invalidDate, anchor };
    }
    if (this.value && this.min && isValidIsoDate(this.min) && this.value < this.min) {
      return { flags: { rangeUnderflow: true }, message: strs.dateOutOfRange, anchor };
    }
    if (this.value && this.max && isValidIsoDate(this.max) && this.value > this.max) {
      return { flags: { rangeOverflow: true }, message: strs.dateOutOfRange, anchor };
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
      const parsed = this.value ? parseIsoDate(this.value) : null;
      const base = parsed
        ? `${String(parsed.year).padStart(4, '0')}-${String(parsed.month).padStart(2, '0')}`
        : todayIso().slice(0, 7);
      this.viewMonth = base;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.useNative) return;
    const popup = this.popoverEl;
    if (!popup) return;
    if (changed.has('open')) {
      if (this.open) {
        if (!popup.matches(':popover-open')) popup.showPopover();
        this.positionPopover(popup);
        queueMicrotask(() => this.calendarEl?.focus());
      } else {
        const hadFocusInside = popup.contains(this.shadowRoot?.activeElement ?? null);
        if (popup.matches(':popover-open')) popup.hidePopover();
        if (hadFocusInside) this.inputEl?.focus();
      }
    }
  }

  private positionPopover(popup: HTMLElement): void {
    const anchor = this.renderRoot.querySelector<HTMLElement>('[part~="input-wrapper"]');
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const below = innerHeight - r.bottom;
    const w = popup.offsetWidth || 320;
    const h = popup.offsetHeight || 340;
    popup.style.left = `${Math.max(0, Math.min(r.left, innerWidth - w))}px`;
    if (below < h && r.top > below) {
      popup.style.top = `${Math.max(0, r.top - h - 4)}px`;
    } else {
      popup.style.top = `${r.bottom + 4}px`;
    }
  }

  private onNativeInput(event: Event): void {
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
    const strs = getCalendarStrings(this.localize.lang, this.strings);
    const trimmed = raw.trim();

    if (trimmed === '') {
      if (this.value !== '') {
        this.emitChange('value', '', { reason: viaEnter ? 'enter' : 'clear', native: 'change' });
      }
      return;
    }

    const parsed = parseUserDateInput(trimmed, this.localize.lang);
    if (!parsed) {
      this.emit('prism-invalid', { input: raw, reason: 'parse', message: strs.invalidDate });
      return;
    }
    if (!isDateInRange(parsed, this.min, this.max)) {
      this.emit('prism-invalid', { input: raw, reason: 'range', message: strs.dateOutOfRange });
      return;
    }
    if (this.isDateDisabled?.(parsed)) {
      this.emit('prism-invalid', { input: raw, reason: 'disabled', message: strs.dateUnavailable });
      return;
    }

    this.emitChange('value', parsed, { reason: viaEnter ? 'enter' : 'commit', native: 'change' });
  }

  private onTextKeydown(event: KeyboardEvent): void {
    if (this.isDisabled) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.commitDraft(true);
    } else if (event.key === 'Escape' && this.open) {
      event.preventDefault();
      event.stopPropagation();
      this.overlay.requestClose('escape');
    } else if (
      (event.key === 'ArrowDown' || (event.altKey && event.key === 'ArrowDown')) &&
      !this.open &&
      !this.readonly
    ) {
      event.preventDefault();
      this.overlay.requestOpen('trigger');
    }
  }

  private onPopoverKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open) {
      event.preventDefault();
      event.stopPropagation();
      this.overlay.requestClose('escape');
    }
  }

  private onTriggerClick(): void {
    if (this.isDisabled || this.readonly) return;
    if (this.open) this.overlay.requestClose('trigger');
    else this.overlay.requestOpen('trigger');
  }

  private onCalendarChange(event: CustomEvent<{ value: string }>): void {
    event.stopPropagation();
    this.draft = null;
    this.validation.markTouched();
    this.emitChange('value', event.detail.value, { reason: 'pick', native: 'input-change' });
    this.overlay.requestClose('select');
  }

  private onCalendarViewChange(event: CustomEvent<{ viewMonth: string }>): void {
    event.stopPropagation();
    this.viewMonth = event.detail.viewMonth;
  }

  override render() {
    const lang = this.localize.lang;
    const strs = getCalendarStrings(lang, this.strings);
    const inputId = this.ids.id('input');
    const helpId = this.ids.id('help');
    const errorId = this.ids.id('error');
    const popoverId = this.ids.id('popover');
    const showError = this.validation.showError;
    const errorMsg = this.errorText || (showError ? this.validationMessage : '');
    const describedBy = [this.helpText ? helpId : '', showError && errorMsg ? errorId : ''].filter(Boolean).join(' ');
    const displayValue = this.draft ?? this.value;
    const native = this.useNative;

    return html`<div part="form-control" class="form-control">
      ${
        this.label
          ? html`<label part="label" class="label" for=${inputId}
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
                type="date"
                data-focus-target
                .value=${live(this.value)}
                min=${ifDefined(this.min)}
                max=${ifDefined(this.max)}
                ?disabled=${this.isDisabled}
                ?readonly=${this.readonly}
                ?required=${this.required}
                aria-invalid=${showError ? 'true' : nothing}
                aria-describedby=${describedBy || nothing}
                @input=${(e: Event) => e.stopPropagation()}
                @change=${this.onNativeInput}
              />`
            : html`<input
                  part="input"
                  class="input"
                  id=${inputId}
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  data-focus-target
                  .value=${live(displayValue)}
                  placeholder=${this.placeholder || 'YYYY-MM-DD'}
                  ?disabled=${this.isDisabled}
                  ?readonly=${this.readonly}
                  ?required=${this.required}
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
                  ?disabled=${this.isDisabled || this.readonly}
                  aria-label=${strs.chooseDate}
                  aria-haspopup="dialog"
                  aria-expanded=${this.open ? 'true' : 'false'}
                  aria-controls=${popoverId}
                  @click=${this.onTriggerClick}
                >
                  <prism-icon name="prism:calendar"></prism-icon>
                </button>`
        }
      </div>
      ${
        !native
          ? html`<div
              part="popover"
              class="popover prism-popover"
              id=${popoverId}
              popover="manual"
              role="dialog"
              aria-label=${strs.calendar}
              @keydown=${this.onPopoverKeydown}
            >
              ${
                this.open
                  ? html`<prism-calendar
                      part="calendar"
                      lang=${lang}
                      .value=${this.value}
                      .viewMonth=${this.viewMonth}
                      min=${ifDefined(this.min)}
                      max=${ifDefined(this.max)}
                      first-day-of-week=${ifDefined(this.firstDayOfWeek)}
                      .isDateDisabled=${this.isDateDisabled}
                      .strings=${this.strings}
                      @prism-change=${this.onCalendarChange}
                      @prism-view-change=${this.onCalendarViewChange}
                    ></prism-calendar>`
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
    'prism-date-picker': PrismDatePicker;
  }
}
