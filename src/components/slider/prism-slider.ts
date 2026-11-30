import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { styleMap } from 'lit/directives/style-map.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { AriaMirror } from '../../core/a11y/aria-mirror.js';
import { isSameValue } from '../../core/controlled.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismSize } from '../../core/types.js';
import '../icon/define.js';
import styles from './prism-slider.css?inline';

export type PrismSliderValue = number | [number, number];

export interface PrismSliderMark {
  value: number;
  label?: string;
}

let warnedNoName = false;

function parseSliderValue(attr: string | null): PrismSliderValue {
  if (attr === null || attr.trim() === '') return 0;
  const trimmed = attr.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length >= 2) {
        const a = Number(parsed[0]);
        const b = Number(parsed[1]);
        if (Number.isFinite(a) && Number.isFinite(b)) return [a, b];
      }
    } catch {
      /* fall through to comma/number parsing */
    }
  }
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return [parts[0] as number, parts[1] as number];
    }
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 0;
}

function stepPrecision(step: number, min: number): number {
  const decimals = (n: number): number => {
    const s = String(n);
    const exp = s.indexOf('e-');
    if (exp !== -1) return Number(s.slice(exp + 2));
    const dot = s.indexOf('.');
    return dot === -1 ? 0 : s.length - dot - 1;
  };
  return Math.max(decimals(step), decimals(min));
}

function normalizeZero(n: number): number {
  return Object.is(n, -0) ? 0 : n;
}

/**
 * Slider (APG Slider & Multi-Thumb Slider, controlled, form-associated).
 *
 * Supports single value (`number`) or range (`[number, number]`, via `range` attribute or tuple `value`),
 * horizontal and vertical orientations, marks with optional labels, RTL, and 44px touch targets.
 *
 * Controlled: dragging updates an ephemeral thumb position and emits `prism-input` followed synchronously
 * by native `input`. Releasing commits with `prism-change { value, previousValue, reason: 'drag' | 'track' }`
 * followed by native `change`; if the owner does not update `value`, the thumb snaps back to `value`.
 * Discrete keyboard steps emit `prism-change { value, previousValue, reason: 'keyboard' }` followed
 * synchronously by native `input` and `change`.
 *
 * Form submission: single mode submits `name=value`; range mode submits two entries under `name`
 * (`FormData.append(name, String(low))` and `FormData.append(name, String(high))`) so `formData.getAll(name)`
 * returns `[String(low), String(high)]`.
 *
 * @summary Accessible glass single-value or range slider.
 * @slot label - Field label (instead of `label`).
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-input - Draft value while dragging: `{ value }`.
 * @fires prism-change - Proposed value: `{ value, previousValue, reason: 'drag' | 'track' | 'keyboard' | 'reset' | 'restore' }`.
 * @fires prism-invalid - Validation failed on submit or reportValidity.
 * @csspart form-control - Outer wrapper.
 * @csspart header - Row containing the label and optional value readout.
 * @csspart label - Visible field label.
 * @csspart required-indicator - Required asterisk.
 * @csspart value - Visible value readout when `show-value` is set.
 * @csspart control - Track and thumbs container (`role="group"` in range mode).
 * @csspart track - Unfilled slider track (`.prism-slider-track`).
 * @csspart range - Filled track segment (`.prism-slider-range`).
 * @csspart thumb - Focusable slider thumb (`role="slider"`).
 * @csspart thumb-min - Lower thumb in range mode.
 * @csspart thumb-max - Upper thumb in range mode.
 * @csspart marks - Container for mark ticks and labels.
 * @csspart mark - Individual mark indicator.
 * @csspart mark-label - Label text of a mark.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @cssprop --prism-slider-track-size - Track thickness.
 * @cssprop --prism-slider-track-bg - Unfilled track background.
 * @cssprop --prism-slider-track-border-color - Track border colour.
 * @cssprop --prism-slider-range-bg - Filled range background.
 * @cssprop --prism-slider-thumb-size - Visual thumb diameter.
 * @cssprop --prism-slider-thumb-bg - Thumb fill colour.
 * @cssprop --prism-slider-thumb-border-color - Thumb border colour.
 * @cssprop --prism-slider-vertical-height - Track height when `orientation="vertical"`.
 */
export class PrismSlider extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-slider';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled value (`number` for single, `[number, number]` for range). */
  @property({ converter: { fromAttribute: parseSliderValue } }) value: PrismSliderValue = 0;
  /** Default value used by `form.reset()`. */
  @property({ attribute: 'default-value', converter: { fromAttribute: parseSliderValue } })
  defaultValue?: PrismSliderValue;
  /** Enables two-thumb range mode (also inferred automatically when `value` is a tuple). */
  @property({ type: Boolean, reflect: true }) range = false;
  @property({ type: Number }) min = 0;
  @property({ type: Number }) max = 100;
  @property({ type: Number }) step = 1;
  @property({ attribute: false }) marks: PrismSliderMark[] = [];
  @property() label = '';
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  @property({ reflect: true }) orientation: 'horizontal' | 'vertical' = 'horizontal';
  @property({ reflect: true }) size: PrismSize = 'md';
  @property({ type: Boolean, attribute: 'show-value' }) showValue = false;
  /** Explicit `aria-valuetext` for single-thumb mode (overridden by `formatValue`). */
  @property({ attribute: 'value-text' }) valueText = '';
  /** Formats values for `aria-valuetext` and the visible value readout. */
  @property({ attribute: false }) formatValue?: (value: number) => string;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  public readonly validation = new ValidationController(this, () => this.internals);
  private readonly slots = new HasSlotController(this, ['label', 'help-text']);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly mirror = new AriaMirror(this, () => this.internals);

  /** Ephemeral drag value while a pointer drag is active; cleared on release. */
  @state() private dragValue: PrismSliderValue | null = null;
  @state() private activeThumb: 0 | 1 | null = null;
  private dragPointerId: number | null = null;
  private dragMoved = false;
  private dragOrigin: 'thumb' | 'track' = 'thumb';

  public get isRange(): boolean {
    return this.range || Array.isArray(this.value);
  }

  private get effectiveStep(): number {
    return Number.isFinite(this.step) && this.step > 0 ? this.step : 1;
  }

  private get effectiveMin(): number {
    return Number.isFinite(this.min) ? this.min : 0;
  }

  private get effectiveMax(): number {
    const min = this.effectiveMin;
    return Number.isFinite(this.max) && this.max > min ? this.max : min + 100;
  }

  private get largeStep(): number {
    const span = this.effectiveMax - this.effectiveMin;
    const step = this.effectiveStep;
    const raw = span / 10;
    const snapped = Math.round(raw / step) * step;
    const precision = stepPrecision(step, this.effectiveMin);
    return normalizeZero(Number(Math.max(step, snapped).toFixed(precision)));
  }

  private clampAndSnap(raw: number): number {
    const min = this.effectiveMin;
    const max = this.effectiveMax;
    const step = this.effectiveStep;
    const clamped = Math.min(max, Math.max(min, raw));
    const steps = Math.round((clamped - min) / step);
    const snapped = Math.min(max, Math.max(min, min + steps * step));
    const precision = stepPrecision(step, min);
    return normalizeZero(Number(snapped.toFixed(precision)));
  }

  private normalizeTuple(val: PrismSliderValue): [number, number] {
    if (Array.isArray(val)) {
      const a = this.clampAndSnap(Number(val[0]));
      const b = this.clampAndSnap(Number(val[1]));
      return a <= b ? [a, b] : [b, a];
    }
    const single = this.clampAndSnap(Number(val));
    return [single, this.effectiveMax];
  }

  private normalizeSingle(val: PrismSliderValue): number {
    const n = Array.isArray(val) ? Number(val[0]) : Number(val);
    return this.clampAndSnap(Number.isFinite(n) ? n : this.effectiveMin);
  }

  /** Value currently shown on screen (ephemeral drag value if dragging, else controlled `value`). */
  private get displayedTuple(): [number, number] {
    return this.normalizeTuple(this.dragValue ?? this.value);
  }

  private get displayedSingle(): number {
    return this.normalizeSingle(this.dragValue ?? this.value);
  }

  private get trackEl(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part="track"]') ?? null;
  }

  private thumbEl(index: 0 | 1): HTMLElement | null {
    const thumbs = this.renderRoot?.querySelectorAll<HTMLElement>('[role="slider"]');
    return thumbs?.[index] ?? null;
  }

  private percentOf(val: number): number {
    const min = this.effectiveMin;
    const max = this.effectiveMax;
    if (max <= min) return 0;
    return ((val - min) / (max - min)) * 100;
  }

  private valueTextFor(val: number): string | undefined {
    if (this.formatValue) return this.formatValue(val);
    const mark = this.marks.find((m) => m.value === val && m.label);
    if (mark?.label) return mark.label;
    if (!this.isRange && this.valueText) return this.valueText;
    return undefined;
  }

  private formatDisplayValue(): string {
    const fmt = (n: number): string => (this.formatValue ? this.formatValue(n) : String(n));
    if (this.isRange) {
      const [low, high] = this.displayedTuple;
      return `${fmt(low)} – ${fmt(high)}`;
    }
    return fmt(this.displayedSingle);
  }

  private slottedLabelText(): string {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('slot[name="label"]');
    if (!slot) return '';
    return slot
      .assignedNodes({ flatten: true })
      .map((n) => (n.textContent ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }

  protected override formValue(): FormDataEntryValue | FormData | null {
    if (this.isRange) {
      if (!this.name) return null;
      const [low, high] = this.normalizeTuple(this.value);
      const fd = new FormData();
      fd.append(this.name, String(low));
      fd.append(this.name, String(high));
      return fd;
    }
    return String(this.normalizeSingle(this.value));
  }

  protected override formState(): FormDataEntryValue | FormData | null {
    if (this.isRange) {
      const [low, high] = this.normalizeTuple(this.value);
      return `${low},${high}`;
    }
    return String(this.normalizeSingle(this.value));
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.thumbEl(0) ?? undefined;
    if (this.required) {
      const missing = Array.isArray(this.value)
        ? !Number.isFinite(this.value[0]) || !Number.isFinite(this.value[1])
        : !Number.isFinite(this.value);
      if (missing) {
        return { flags: { valueMissing: true }, message: this.errorText || this.localize.term('required'), anchor };
      }
    }
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.clearDrag();
    this.validation.reset();
    const target: PrismSliderValue =
      this.defaultValue !== undefined
        ? this.isRange
          ? this.normalizeTuple(this.defaultValue)
          : this.normalizeSingle(this.defaultValue)
        : this.isRange
          ? [this.effectiveMin, this.effectiveMax]
          : this.effectiveMin;
    this.emitChange('value', target, { reason: 'reset', native: false });
  }

  protected override restoreFrom(state: FormDataEntryValue | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (state === null) return;
    if (this.isRange) {
      let nums: number[] = [];
      if (typeof state === 'string') {
        nums = state.split(',').map((s) => Number(s.trim()));
      } else if (state instanceof FormData) {
        nums = Array.from(state.values()).map((v) => Number(v));
      }
      if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
        const proposed = this.normalizeTuple([nums[0] as number, nums[1] as number]);
        this.emitChange('value', proposed, { reason: mode, native: false });
      }
      return;
    }
    const raw =
      typeof state === 'string'
        ? Number(state)
        : state instanceof FormData
          ? Number(Array.from(state.values())[0])
          : NaN;
    if (Number.isFinite(raw)) {
      this.emitChange('value', this.clampAndSnap(raw), { reason: mode, native: false });
    }
  }

  protected override firstUpdated(): void {
    if (
      !warnedNoName &&
      !this.label &&
      !this.slots.test('label') &&
      !this.mirror.hostLabel &&
      !this.getAttribute('aria-label')
    ) {
      warnedNoName = true;
      console.warn('[prismUI] prism-slider needs a visible label (label attribute or slot) or aria-label.');
    }
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('disabled') && this.isDisabled) {
      this.clearDrag();
    }
  }

  private clearDrag(): void {
    this.dragValue = null;
    this.activeThumb = null;
    this.dragPointerId = null;
    this.dragMoved = false;
  }

  private valueFromPointer(clientX: number, clientY: number): number {
    const track = this.trackEl;
    if (!track) return this.effectiveMin;
    const rect = track.getBoundingClientRect();
    let ratio: number;
    if (this.orientation === 'vertical') {
      ratio = rect.height > 0 ? (rect.bottom - clientY) / rect.height : 0;
    } else {
      const rtl = getComputedStyle(this).direction === 'rtl';
      ratio = rect.width > 0 ? (rtl ? (rect.right - clientX) / rect.width : (clientX - rect.left) / rect.width) : 0;
    }
    const clampedRatio = Math.min(1, Math.max(0, ratio));
    const raw = this.effectiveMin + clampedRatio * (this.effectiveMax - this.effectiveMin);
    return this.clampAndSnap(raw);
  }

  private proposedForThumb(thumbIndex: 0 | 1, rawVal: number, base: PrismSliderValue): PrismSliderValue {
    if (!this.isRange) return this.clampAndSnap(rawVal);
    const [low, high] = this.normalizeTuple(base);
    if (thumbIndex === 0) {
      return [Math.min(high, this.clampAndSnap(rawVal)), high];
    }
    return [low, Math.max(low, this.clampAndSnap(rawVal))];
  }

  private pickThumbForValue(targetVal: number): 0 | 1 {
    if (!this.isRange) return 0;
    const [low, high] = this.displayedTuple;
    const dLow = Math.abs(targetVal - low);
    const dHigh = Math.abs(targetVal - high);
    if (dLow < dHigh) return 0;
    if (dHigh < dLow) return 1;
    // Tie (e.g. overlapping thumbs): pick the one that can move toward targetVal.
    return targetVal >= high ? 1 : 0;
  }

  private onThumbPointerDown(thumbIndex: 0 | 1, event: PointerEvent): void {
    if (event.button !== 0 || this.isDisabled || this.readonly) return;
    event.preventDefault();
    event.stopPropagation();
    const thumb = event.currentTarget as HTMLElement;
    thumb.focus();
    thumb.setPointerCapture?.(event.pointerId);
    this.dragPointerId = event.pointerId;
    this.activeThumb = thumbIndex;
    this.dragOrigin = 'thumb';
    this.dragMoved = false;
    this.dragValue = this.isRange ? [...this.normalizeTuple(this.value)] : this.normalizeSingle(this.value);
  }

  private onControlPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.isDisabled || this.readonly) return;
    // Thumb pointerdowns stopPropagation, so this handles track/mark/control clicks.
    event.preventDefault();
    const markEl = (event.target as Element | null)?.closest?.<HTMLElement>('[data-mark-value]');
    const markVal = markEl ? Number(markEl.dataset['markValue']) : NaN;
    const targetVal = Number.isFinite(markVal) ? markVal : this.valueFromPointer(event.clientX, event.clientY);
    const thumbIndex = this.pickThumbForValue(targetVal);
    const thumb = this.thumbEl(thumbIndex);
    thumb?.focus();
    const control = event.currentTarget as HTMLElement;
    control.setPointerCapture?.(event.pointerId);
    this.dragPointerId = event.pointerId;
    this.activeThumb = thumbIndex;
    this.dragOrigin = 'track';
    this.dragMoved = false;
    const proposed = this.proposedForThumb(thumbIndex, targetVal, this.value);
    this.dragValue = proposed;
    if (!isSameValue(proposed, this.isRange ? this.normalizeTuple(this.value) : this.normalizeSingle(this.value))) {
      this.emitInput('value', proposed);
    }
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId || this.activeThumb === null) return;
    const targetVal = this.valueFromPointer(event.clientX, event.clientY);
    const base = this.dragValue ?? this.value;
    const proposed = this.proposedForThumb(this.activeThumb, targetVal, base);
    if (!isSameValue(proposed, this.dragValue)) {
      this.dragMoved = true;
      this.dragValue = proposed;
      this.emitInput('value', proposed);
    }
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId || this.activeThumb === null) return;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture?.(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
    const proposed = this.dragValue;
    const reason = this.dragOrigin === 'track' && !this.dragMoved ? 'track' : 'drag';
    this.clearDrag();
    this.validation.markTouched();
    if (proposed !== null) {
      this.emitChange('value', proposed, { reason, native: 'change' });
    }
  }

  private onPointerCancel(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId) return;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture?.(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
    this.clearDrag();
  }

  private onThumbKeydown(thumbIndex: 0 | 1, event: KeyboardEvent): void {
    if (this.isDisabled || this.readonly) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const currentVal = this.isRange ? this.normalizeTuple(this.value)[thumbIndex] : this.normalizeSingle(this.value);
    const minBound = this.isRange && thumbIndex === 1 ? this.normalizeTuple(this.value)[0] : this.effectiveMin;
    const maxBound = this.isRange && thumbIndex === 0 ? this.normalizeTuple(this.value)[1] : this.effectiveMax;

    let nextVal: number;
    const incKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const decKey = rtl ? 'ArrowRight' : 'ArrowLeft';

    switch (event.key) {
      case 'ArrowUp':
      case incKey:
        nextVal = Math.min(maxBound, this.clampAndSnap(currentVal + this.effectiveStep));
        break;
      case 'ArrowDown':
      case decKey:
        nextVal = Math.max(minBound, this.clampAndSnap(currentVal - this.effectiveStep));
        break;
      case 'PageUp':
        nextVal = Math.min(maxBound, this.clampAndSnap(currentVal + this.largeStep));
        break;
      case 'PageDown':
        nextVal = Math.max(minBound, this.clampAndSnap(currentVal - this.largeStep));
        break;
      case 'Home':
        nextVal = minBound;
        break;
      case 'End':
        nextVal = maxBound;
        break;
      default:
        return;
    }

    event.preventDefault();
    const proposed = this.proposedForThumb(thumbIndex, nextVal, this.value);
    this.validation.markTouched();
    this.emitChange('value', proposed, { reason: 'keyboard', native: 'input-change' });
  }

  private renderThumb(
    index: 0 | 1,
    val: number,
    minVal: number,
    maxVal: number,
    hasLabel: boolean,
    describedBy: string,
  ) {
    const pct = this.percentOf(val);
    const posStyle =
      this.orientation === 'vertical'
        ? styleMap({ insetBlockEnd: `${pct}%` })
        : styleMap({ insetInlineStart: `${pct}%` });
    const valueText = this.valueTextFor(val);
    const baseLabel = this.label || this.slottedLabelText() || this.mirror.hostLabel;
    const rangeLabel =
      index === 0
        ? baseLabel
          ? this.localize.term('rangeMin', { label: baseLabel })
          : this.localize.term('rangeMinShort')
        : baseLabel
          ? this.localize.term('rangeMax', { label: baseLabel })
          : this.localize.term('rangeMaxShort');

    const partName = this.isRange ? (index === 0 ? 'thumb thumb-min' : 'thumb thumb-max') : 'thumb';
    const isActive = this.activeThumb === index;

    return html`<div
      part=${partName}
      class="thumb prism-focusable"
      role="slider"
      data-focus-target=${ifDefined(index === 0 ? '' : undefined)}
      data-thumb=${index}
      ?data-active=${isActive}
      tabindex=${ifDefined(this.isDisabled ? undefined : '0')}
      style=${posStyle}
      aria-valuemin=${minVal}
      aria-valuemax=${maxVal}
      aria-valuenow=${val}
      aria-valuetext=${ifDefined(valueText)}
      aria-orientation=${this.orientation}
      aria-labelledby=${ifDefined(!this.isRange && hasLabel ? this.ids.id('label') : undefined)}
      aria-label=${ifDefined(this.isRange ? rangeLabel : !hasLabel && this.mirror.hostLabel ? this.mirror.hostLabel : undefined)}
      aria-describedby=${ifDefined(describedBy || undefined)}
      aria-disabled=${ifDefined(this.isDisabled ? 'true' : undefined)}
      aria-readonly=${ifDefined(this.readonly ? 'true' : undefined)}
      aria-invalid=${this.validation.showError ? 'true' : 'false'}
      @pointerdown=${(e: PointerEvent) => this.onThumbPointerDown(index, e)}
      @pointermove=${this.onPointerMove}
      @pointerup=${this.onPointerUp}
      @pointercancel=${this.onPointerCancel}
      @keydown=${(e: KeyboardEvent) => this.onThumbKeydown(index, e)}
    >
      <span class="thumb-visual" aria-hidden="true"></span>
    </div>`;
  }

  override render() {
    const hasLabel = !!this.label || this.slots.test('label');
    const hasHelp = !!this.helpText || this.slots.test('help-text');
    const showError = this.validation.showError && !!this.errorText;
    const describedBy = [hasHelp && this.ids.id('help'), showError && this.ids.id('error')].filter(Boolean).join(' ');

    const isRange = this.isRange;
    const min = this.effectiveMin;
    const max = this.effectiveMax;

    let startPct: number;
    let endPct: number;
    let low = min;
    let high = max;
    let single = min;

    if (isRange) {
      [low, high] = this.displayedTuple;
      startPct = this.percentOf(low);
      endPct = this.percentOf(high);
    } else {
      single = this.displayedSingle;
      startPct = 0;
      endPct = this.percentOf(single);
    }

    const rangeStyle =
      this.orientation === 'vertical'
        ? styleMap({ insetBlockEnd: `${startPct}%`, blockSize: `${Math.max(0, endPct - startPct)}%` })
        : styleMap({ insetInlineStart: `${startPct}%`, inlineSize: `${Math.max(0, endPct - startPct)}%` });

    const validMarks = this.marks.filter((m) => Number.isFinite(m.value) && m.value >= min && m.value <= max);
    const hasMarkLabels = validMarks.some((m) => !!m.label);

    return html`<div part="form-control" class="form-control" ?data-invalid=${this.validation.showError}>
      <div part="header" class="header" ?hidden=${!hasLabel && !this.showValue}>
        <span part="label" class="label" id=${this.ids.id('label')} ?hidden=${!hasLabel}>
          <slot name="label">${this.label}</slot>
          ${this.required ? html`<span part="required-indicator" class="required" aria-hidden="true">*</span>` : nothing}
        </span>
        ${this.showValue ? html`<span part="value" class="value">${this.formatDisplayValue()}</span>` : nothing}
      </div>
      <div
        part="control"
        class="control"
        ?data-has-mark-labels=${hasMarkLabels}
        role=${ifDefined(isRange ? 'group' : undefined)}
        aria-labelledby=${ifDefined(isRange && hasLabel ? this.ids.id('label') : undefined)}
        aria-label=${ifDefined(isRange && !hasLabel && this.mirror.hostLabel ? this.mirror.hostLabel : undefined)}
        aria-describedby=${ifDefined(isRange && describedBy ? describedBy : undefined)}
        @pointerdown=${this.onControlPointerDown}
        @pointermove=${this.onPointerMove}
        @pointerup=${this.onPointerUp}
        @pointercancel=${this.onPointerCancel}
      >
        <div part="track" class="track prism-slider-track">
          <div part="range" class="range prism-slider-range" style=${rangeStyle}></div>
          ${
            validMarks.length > 0
              ? html`<div part="marks" class="marks" aria-hidden="true">
                  ${validMarks.map((mark) => {
                    const pct = this.percentOf(mark.value);
                    const inRange = isRange ? mark.value >= low && mark.value <= high : mark.value <= single;
                    const markStyle =
                      this.orientation === 'vertical'
                        ? styleMap({ insetBlockEnd: `${pct}%` })
                        : styleMap({ insetInlineStart: `${pct}%` });
                    return html`<span
                      part="mark"
                      class="mark"
                      data-mark-value=${mark.value}
                      ?data-active=${inRange}
                      style=${markStyle}
                    >
                      <span class="mark-tick"></span>
                      ${mark.label ? html`<span part="mark-label" class="mark-label">${mark.label}</span>` : nothing}
                    </span>`;
                  })}
                </div>`
              : nothing
          }
          ${
            isRange
              ? html`
                  ${this.renderThumb(0, low, min, high, hasLabel, describedBy)}
                  ${this.renderThumb(1, high, low, max, hasLabel, describedBy)}
                `
              : this.renderThumb(0, single, min, max, hasLabel, describedBy)
          }
        </div>
      </div>
      <div class="messages" ?hidden=${!showError && !hasHelp}>
        <div part="error-text" class="error" id=${this.ids.id('error')} ?hidden=${!showError}>
          <prism-icon name="prism:alert" part="error-icon"></prism-icon><span>${this.errorText}</span>
        </div>
        <div part="help-text" class="help" id=${this.ids.id('help')} ?hidden=${!hasHelp}>
          <slot name="help-text">${this.helpText}</slot>
        </div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-slider': PrismSlider;
  }
}
