import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { isSameValue } from '../../core/controlled.js';
import '../icon/define.js';
import {
  addDays,
  addMonthsToDate,
  addMonthsToYearMonth,
  buildMonthGrid,
  formatFullDateLabel,
  formatIsoDate,
  formatMonthHeading,
  formatWeekdayHeaders,
  formatYearMonth,
  getCalendarStrings,
  getLocaleFirstDayOfWeek,
  isDateInRange,
  isValidIsoDate,
  parseIsoDate,
  parseYearMonth,
  todayIso,
  type PrismCalendarStrings,
} from './calendar-utils.js';
import styles from './prism-calendar.css?inline';

export type { PrismCalendarStrings } from './calendar-utils.js';

/**
 * Accessible APG calendar date grid (`role="grid"`) with roving tabindex, keyboard navigation
 * (Arrow keys, Home/End, PageUp/PageDown, Shift+PageUp/Shift+PageDown) and locale-aware month/weekday names.
 *
 * Controlled: selecting a date emits `prism-change` (`{ value, previousValue, reason }`) and changing the
 * displayed month emits `prism-view-change` (`{ viewMonth, previousViewMonth, reason }`). Neither property
 * is mutated by the component; the owner updates `value` and `viewMonth`.
 *
 * @summary Accessible glass calendar date grid.
 * @fires prism-change - Proposed ISO date (`yyyy-mm-dd`) when a day is selected (`reason: 'click' | 'keyboard'`).
 * @fires prism-view-change - Proposed visible month (`yyyy-mm`) when navigating months (`reason: 'prev' | 'next' | 'keyboard'`).
 * @csspart base - Outer calendar surface.
 * @csspart header - Header bar with navigation buttons and month heading.
 * @csspart heading - Current month and year heading.
 * @csspart nav-prev - Previous month button.
 * @csspart nav-next - Next month button.
 * @csspart grid - Calendar `<table>` with `role="grid"`.
 * @csspart weekday - Weekday column header cell.
 * @csspart day - Day button inside each gridcell.
 * @cssprop --prism-calendar-bg - Surface background (default `--prism-glass-surface-solid-2`).
 * @cssprop --prism-calendar-radius - Border radius (default `--prism-radius-xl`).
 * @cssprop --prism-calendar-cell-size - Day cell inline and block size (default `--prism-target-min`).
 * @cssprop --prism-calendar-day-radius - Day button border radius (default `--prism-radius-md`).
 */
export class PrismCalendar extends FocusableMixin(PrismElement) {
  static override tagName = 'prism-calendar';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Selected ISO date (`yyyy-mm-dd`). Controlled. */
  @property() value = '';

  /** Minimum selectable ISO date (`yyyy-mm-dd`). */
  @property() min?: string;

  /** Maximum selectable ISO date (`yyyy-mm-dd`). */
  @property() max?: string;

  /** Displayed month (`yyyy-mm`). Controlled; falls back to `value` month or current month when empty. */
  @property({ attribute: 'view-month' }) viewMonth = '';

  /** First day of week (0 = Sunday .. 6 = Saturday). Derived from locale when omitted. */
  @property({ type: Number, attribute: 'first-day-of-week' }) firstDayOfWeek?: number;

  /** Optional accessible label for the calendar grid (falls back to month heading). */
  @property() label = '';

  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) readonly = false;

  /** Predicate returning `true` for dates (`yyyy-mm-dd`) that cannot be selected. */
  @property({ attribute: false }) isDateDisabled?: (isoDate: string) => boolean;

  /** Localized UI string overrides. */
  @property({ attribute: false }) strings: Partial<PrismCalendarStrings> = {};

  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);

  /** Ephemeral roving focus date (`yyyy-mm-dd`) within the displayed month. */
  @state() private focusedDate = '';
  /** Pending focus target after a keyboard month-change request awaits owner confirmation. */
  private pendingFocusDate: string | null = null;

  private get effectiveViewMonth(): { year: number; month: number; ym: string } {
    const parsedView = this.viewMonth ? parseYearMonth(this.viewMonth) : null;
    if (parsedView) return { ...parsedView, ym: formatYearMonth(parsedView.year, parsedView.month) };
    const parsedVal = this.value ? parseIsoDate(this.value) : null;
    if (parsedVal)
      return { year: parsedVal.year, month: parsedVal.month, ym: formatYearMonth(parsedVal.year, parsedVal.month) };
    const today = parseIsoDate(todayIso())!;
    return { year: today.year, month: today.month, ym: formatYearMonth(today.year, today.month) };
  }

  private get effectiveFirstDay(): number {
    if (typeof this.firstDayOfWeek === 'number' && this.firstDayOfWeek >= 0 && this.firstDayOfWeek <= 6) {
      return Math.floor(this.firstDayOfWeek);
    }
    return getLocaleFirstDayOfWeek(this.localize.lang);
  }

  private isDayDisabled(iso: string): boolean {
    if (this.disabled) return true;
    if (!isDateInRange(iso, this.min, this.max)) return true;
    if (this.isDateDisabled?.(iso)) return true;
    return false;
  }

  private defaultFocusDateForMonth(year: number, month: number): string {
    const ym = formatYearMonth(year, month);
    if (this.value && isValidIsoDate(this.value) && this.value.startsWith(ym)) return this.value;
    const today = todayIso();
    if (today.startsWith(ym)) return today;
    return formatIsoDate(year, month, 1);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const { year, month, ym } = this.effectiveViewMonth;
    if (this.pendingFocusDate && this.pendingFocusDate.startsWith(ym)) {
      this.focusedDate = this.pendingFocusDate;
      return;
    }
    if (!this.focusedDate || !this.focusedDate.startsWith(ym)) {
      this.focusedDate = this.defaultFocusDateForMonth(year, month);
    } else if (changed.has('value') && this.value && this.value.startsWith(ym)) {
      this.focusedDate = this.value;
    }
  }

  protected override updated(): void {
    if (this.pendingFocusDate) {
      const target = this.pendingFocusDate;
      const { ym } = this.effectiveViewMonth;
      if (target.startsWith(ym)) {
        this.pendingFocusDate = null;
        this.focusDayButton(target);
      }
    }
  }

  private focusDayButton(iso: string): void {
    const btn = this.renderRoot.querySelector<HTMLButtonElement>(`button.day[data-date="${iso}"]`);
    btn?.focus();
  }

  private requestViewChange(targetYM: string, reason: 'prev' | 'next' | 'keyboard'): void {
    const currentYM = this.effectiveViewMonth.ym;
    if (targetYM === currentYM) return;
    this.emit('prism-view-change', {
      viewMonth: targetYM,
      previousViewMonth: currentYM,
      reason,
    });
  }

  private selectDate(iso: string, reason: 'click' | 'keyboard'): void {
    if (this.disabled || this.readonly || this.isDayDisabled(iso)) return;
    if (isSameValue(this.value, iso)) return;
    this.emit('prism-change', {
      value: iso,
      previousValue: this.value,
      reason,
    });
  }

  private moveFocusTo(targetIso: string): void {
    const targetYM = targetIso.slice(0, 7);
    const currentYM = this.effectiveViewMonth.ym;
    if (targetYM === currentYM) {
      this.focusedDate = targetIso;
      this.updateComplete.then(() => this.focusDayButton(targetIso));
    } else {
      this.pendingFocusDate = targetIso;
      this.requestViewChange(targetYM, 'keyboard');
      // If the owner does not change viewMonth, clear pendingFocusDate after a microtask
      queueMicrotask(() => {
        if (this.pendingFocusDate === targetIso && !this.effectiveViewMonth.ym.startsWith(targetYM)) {
          this.pendingFocusDate = null;
        }
      });
    }
  }

  private onGridKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    const target = event.target as HTMLElement | null;
    const currentIso = target?.getAttribute('data-date') || this.focusedDate;
    if (!currentIso || !isValidIsoDate(currentIso)) return;

    const rtl = this.localize.dir === 'rtl';
    let nextIso: string;

    switch (event.key) {
      case 'ArrowRight':
        nextIso = addDays(currentIso, rtl ? -1 : 1);
        break;
      case 'ArrowLeft':
        nextIso = addDays(currentIso, rtl ? 1 : -1);
        break;
      case 'ArrowDown':
        nextIso = addDays(currentIso, 7);
        break;
      case 'ArrowUp':
        nextIso = addDays(currentIso, -7);
        break;
      case 'Home': {
        const parts = parseIsoDate(currentIso)!;
        const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
        const diff = (dow - this.effectiveFirstDay + 7) % 7;
        nextIso = addDays(currentIso, -diff);
        break;
      }
      case 'End': {
        const parts = parseIsoDate(currentIso)!;
        const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
        const diff = 6 - ((dow - this.effectiveFirstDay + 7) % 7);
        nextIso = addDays(currentIso, diff);
        break;
      }
      case 'PageUp':
        nextIso = addMonthsToDate(currentIso, event.shiftKey ? -12 : -1);
        break;
      case 'PageDown':
        nextIso = addMonthsToDate(currentIso, event.shiftKey ? 12 : 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.selectDate(currentIso, 'keyboard');
        return;
      default:
        return;
    }

    if (nextIso) {
      event.preventDefault();
      this.moveFocusTo(nextIso);
    }
  }

  private onDayClick(iso: string, outside: boolean): void {
    if (this.disabled || this.isDayDisabled(iso)) return;
    if (outside) {
      this.requestViewChange(iso.slice(0, 7), iso < this.effectiveViewMonth.ym ? 'prev' : 'next');
    } else {
      this.focusedDate = iso;
    }
    this.selectDate(iso, 'click');
  }

  override render() {
    const lang = this.localize.lang;
    const strs = getCalendarStrings(lang, this.strings);
    const { year, month, ym } = this.effectiveViewMonth;
    const firstDay = this.effectiveFirstDay;
    const weeks = buildMonthGrid(year, month, firstDay);
    const weekdays = formatWeekdayHeaders(lang, firstDay);
    const headingText = formatMonthHeading(year, month, lang);
    const headingId = this.ids.id('heading');
    const today = todayIso();

    const prevYM = addMonthsToYearMonth(ym, -1);
    const nextYM = addMonthsToYearMonth(ym, 1);

    return html`<div part="base" class="calendar prism-glass" role="group" aria-label=${this.label || strs.calendar}>
      <div part="header" class="header">
        <button
          type="button"
          part="nav-prev"
          class="nav-button prism-focusable"
          ?disabled=${this.disabled}
          aria-label=${strs.previousMonth}
          @click=${() => this.requestViewChange(prevYM, 'prev')}
        >
          <prism-icon name="prism:chevron-left" mirror-rtl></prism-icon>
        </button>
        <div part="heading" class="heading" id=${headingId} aria-live="polite">${headingText}</div>
        <button
          type="button"
          part="nav-next"
          class="nav-button prism-focusable"
          ?disabled=${this.disabled}
          aria-label=${strs.nextMonth}
          @click=${() => this.requestViewChange(nextYM, 'next')}
        >
          <prism-icon name="prism:chevron-right" mirror-rtl></prism-icon>
        </button>
      </div>
      <table
        part="grid"
        class="grid"
        role="grid"
        aria-labelledby=${headingId}
        aria-readonly=${this.readonly ? 'true' : nothing}
        @keydown=${this.onGridKeydown}
      >
        <thead>
          <tr>
            ${weekdays.map((w) => html`<th part="weekday" class="weekday" scope="col" abbr=${w.long}>${w.short}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${weeks.map(
            (week) =>
              html`<tr>
                ${week.map((cell) => {
                  const isSelected = Boolean(this.value) && cell.iso === this.value;
                  const isToday = cell.iso === today;
                  const isDisabled = this.isDayDisabled(cell.iso);
                  const isFocusTarget = cell.iso === this.focusedDate;
                  const fullLabel = formatFullDateLabel(cell.iso, lang);
                  return html`<td class="cell" role="gridcell" aria-selected=${isSelected ? 'true' : 'false'}>
                    <button
                      type="button"
                      part="day"
                      class="day prism-focusable"
                      data-date=${cell.iso}
                      ?data-focus-target=${isFocusTarget}
                      tabindex=${isFocusTarget ? '0' : '-1'}
                      aria-label=${fullLabel}
                      aria-current=${isToday ? 'date' : nothing}
                      aria-disabled=${isDisabled ? 'true' : nothing}
                      ?data-selected=${isSelected}
                      ?data-today=${isToday}
                      ?data-outside=${cell.outside}
                      @focus=${() => {
                        if (!cell.outside) this.focusedDate = cell.iso;
                      }}
                      @click=${() => this.onDayClick(cell.iso, cell.outside)}
                    >
                      ${cell.day}
                    </button>
                  </td>`;
                })}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-calendar': PrismCalendar;
  }
}
