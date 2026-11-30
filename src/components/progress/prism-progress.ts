import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import styles from './prism-progress.css?inline';

export type PrismProgressVariant = 'linear' | 'circular';
export type PrismProgressTone = 'primary' | 'neutral' | 'info' | 'success' | 'warning' | 'danger';
export type PrismProgressSize = 'sm' | 'md' | 'lg';

let nextId = 0;

/**
 * Determinate or indeterminate progress indicator (`role="progressbar"`).
 *
 * - Determinate mode exposes `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and optional `aria-valuetext`.
 * - Indeterminate mode omits `aria-valuenow` per WAI-ARIA and switches to a slow opacity pulse under
 *   `prefers-reduced-motion: reduce`.
 * - The filled indicator meets WCAG 2.2 AA non-text contrast (>= 3:1) in both light and dark themes and maps
 *   to `Highlight` in forced-colors mode via `.prism-progress-fill`.
 *
 * @summary Linear or circular progress bar.
 * @csspart base - Outer wrapper.
 * @csspart header - Row containing the visible label and percentage value (linear variant).
 * @csspart label - Label element.
 * @csspart value - Formatted percentage or value text.
 * @csspart track - Progress bar track (`role="progressbar"`).
 * @csspart fill - Filled indicator (bar fill or SVG arc).
 * @cssprop --prism-progress-height - Track height for linear variant.
 * @cssprop --prism-progress-size - Diameter for circular variant.
 * @cssprop --prism-progress-radius - Border radius for linear variant.
 * @cssprop --prism-progress-track-bg - Track background colour.
 * @cssprop --prism-progress-fill-bg - Fill colour (overrides `tone`).
 * @cssprop --prism-progress-duration - Indeterminate animation duration.
 */
export class PrismProgress extends PrismElement {
  static override tagName = 'prism-progress';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Current value (ignored in `indeterminate` mode). */
  @property({ type: Number }) value = 0;
  /** Minimum value. */
  @property({ type: Number }) min = 0;
  /** Maximum value. */
  @property({ type: Number }) max = 100;
  /** Accessible label for the progress bar. */
  @property() label = '';
  /** Hides the label visually while keeping it accessible to assistive technology. */
  @property({ type: Boolean, reflect: true, attribute: 'label-hidden' }) labelHidden = false;
  /** Custom `aria-valuetext` (e.g. "Step 2 of 5"). */
  @property({ attribute: 'value-text' }) valueText = '';
  /** Displays the formatted percentage (or `valueText`) visibly. */
  @property({ type: Boolean, reflect: true, attribute: 'show-value' }) showValue = false;
  /** Switches to an indeterminate loading state (`aria-valuenow` omitted). */
  @property({ type: Boolean, reflect: true }) indeterminate = false;
  /** Visual style: `'linear'` bar or `'circular'` ring. */
  @property({ reflect: true }) variant: PrismProgressVariant = 'linear';
  /** Semantic colour tone for the filled indicator. */
  @property({ reflect: true }) tone: PrismProgressTone = 'primary';
  /** Track thickness / circular diameter size. */
  @property({ reflect: true }) size: PrismProgressSize = 'md';
  /** Component-level localized string overrides. */
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly labelId = `prism-progress-label-${++nextId}`;

  private get safeRange(): { min: number; max: number; clamped: number; fraction: number } {
    const min = Number.isFinite(this.min) ? this.min : 0;
    const max = Number.isFinite(this.max) && this.max > min ? this.max : min + 100;
    const raw = Number.isFinite(this.value) ? this.value : min;
    const clamped = Math.min(max, Math.max(min, raw));
    const fraction = (clamped - min) / (max - min);
    return { min, max, clamped, fraction };
  }

  private get formattedPercent(): string {
    const { fraction } = this.safeRange;
    return new Intl.NumberFormat(this.localize.lang, { style: 'percent' }).format(fraction);
  }

  override render() {
    const { min, max, clamped, fraction } = this.safeRange;
    const pct = Math.round(fraction * 10000) / 100;
    const resolvedLabel = this.label.trim() || this.localize.term('loading');
    const hasVisibleLabel = this.label.trim() !== '' && !this.labelHidden;
    const displayValue = this.valueText.trim() || this.formattedPercent;

    if (this.variant === 'circular') {
      const dashArray = this.indeterminate ? '30 100' : `${pct} 100`;
      return html`<div part="base" class="base circular">
        <div
          part="track"
          class="ring"
          role="progressbar"
          aria-labelledby=${hasVisibleLabel ? this.labelId : nothing}
          aria-label=${hasVisibleLabel ? nothing : resolvedLabel}
          aria-valuemin=${this.indeterminate ? nothing : min}
          aria-valuemax=${this.indeterminate ? nothing : max}
          aria-valuenow=${this.indeterminate ? nothing : clamped}
          aria-valuetext=${this.valueText.trim() || nothing}
        >
          <svg viewBox="0 0 36 36" focusable="false" aria-hidden="true">
            <circle class="ring-track" cx="18" cy="18" r="15"></circle>
            <circle
              part="fill"
              class="ring-fill prism-progress-fill"
              cx="18"
              cy="18"
              r="15"
              pathLength="100"
              stroke-dasharray=${dashArray}
            ></circle>
          </svg>
          ${
            this.showValue && !this.indeterminate
              ? html`<span part="value" class="ring-value" aria-hidden="true">${displayValue}</span>`
              : nothing
          }
        </div>
        ${hasVisibleLabel ? html`<span id=${this.labelId} part="label" class="label">${this.label}</span>` : nothing}
      </div>`;
    }

    return html`<div part="base" class="base linear">
      ${
        hasVisibleLabel || (this.showValue && !this.indeterminate)
          ? html`<div part="header" class="header">
              ${
                hasVisibleLabel
                  ? html`<span id=${this.labelId} part="label" class="label">${this.label}</span>`
                  : html`<span></span>`
              }
              ${
                this.showValue && !this.indeterminate
                  ? html`<span part="value" class="value" aria-hidden="true">${displayValue}</span>`
                  : nothing
              }
            </div>`
          : nothing
      }
      <div
        part="track"
        class="track"
        role="progressbar"
        aria-labelledby=${hasVisibleLabel ? this.labelId : nothing}
        aria-label=${hasVisibleLabel ? nothing : resolvedLabel}
        aria-valuemin=${this.indeterminate ? nothing : min}
        aria-valuemax=${this.indeterminate ? nothing : max}
        aria-valuenow=${this.indeterminate ? nothing : clamped}
        aria-valuetext=${this.valueText.trim() || nothing}
      >
        <div
          part="fill"
          class="fill prism-progress-fill"
          style=${this.indeterminate ? nothing : `inline-size: ${pct}%`}
        ></div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-progress': PrismProgress;
  }
}
