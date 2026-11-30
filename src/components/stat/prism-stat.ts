import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import styles from './prism-stat.css?inline';

export type PrismStatTrend = 'up' | 'down' | 'flat' | '';

export interface PrismStatStrings {
  trendUp: string;
  trendDown: string;
  trendFlat: string;
}

const DEFAULT_STRINGS: Record<string, PrismStatStrings> = {
  en: {
    trendUp: 'Up',
    trendDown: 'Down',
    trendFlat: 'No change',
  },
  it: {
    trendUp: 'In aumento',
    trendDown: 'In calo',
    trendFlat: 'Stabile',
  },
};

/**
 * Displays a KPI metric with a label, formatted value, optional delta/trend indicator, and description.
 *
 * - Numeric values (or numeric strings when `formatOptions` is provided) are formatted with `Intl.NumberFormat`
 *   honouring the closest `lang` attribute.
 * - Trend direction is never conveyed by colour alone: it always pairs a directional icon with visually hidden
 *   localized text (`Up` / `Down` / `No change`).
 * - Set `invert-trend` when a decrease is positive (e.g. error rate or latency).
 * - Static display element: emits no events.
 *
 * @summary KPI statistic card with localized formatting and accessible trend indicator.
 * @slot label - Custom label content (overrides `label` property).
 * @slot icon - Optional decorative icon in the header.
 * @slot description - Custom description content (overrides `description` property).
 * @slot - Optional supplementary content below the description.
 * @csspart base - Outer glass container.
 * @csspart header - Header row holding label and optional icon.
 * @csspart label - Metric label.
 * @csspart icon - Header icon wrapper.
 * @csspart value - Formatted metric value.
 * @csspart delta - Delta and trend badge.
 * @csspart trend-icon - Directional trend icon.
 * @csspart description - Secondary description text.
 * @cssprop --prism-stat-bg - Surface background.
 * @cssprop --prism-stat-border - Border colour.
 * @cssprop --prism-stat-radius - Border radius.
 * @cssprop --prism-stat-padding - Inner padding.
 * @cssprop --prism-stat-shadow - Box shadow.
 */
export class PrismStat extends PrismElement {
  static override tagName = 'prism-stat';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Metric label. */
  @property() label = '';
  /** Metric value (number or string). Formatted with `Intl.NumberFormat` when numeric. */
  @property() value: number | string = '';
  /** Options passed to `Intl.NumberFormat(lang, formatOptions)`. */
  @property({ attribute: false }) formatOptions: Intl.NumberFormatOptions | undefined;
  /** Change text (e.g. `"+5.4%"` or `"-12 ms"`). */
  @property() delta = '';
  /** Trend direction (`'up' | 'down' | 'flat'`). */
  @property({ reflect: true }) trend: PrismStatTrend = '';
  /** Swaps semantic colours so `'down'` is positive and `'up'` is negative. */
  @property({ type: Boolean, reflect: true, attribute: 'invert-trend' }) invertTrend = false;
  /** Secondary description text below the value. */
  @property() description = '';
  /** Component-level localized string overrides. */
  @property({ attribute: false }) strings: Partial<PrismStatStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly slots = new HasSlotController(this, ['label', 'icon', 'description', '[default]']);

  private getString(key: keyof PrismStatStrings): string {
    const lang = this.localize.lang.toLowerCase().split('-')[0] ?? 'en';
    const defaults = DEFAULT_STRINGS[lang] ?? DEFAULT_STRINGS['en']!;
    return this.strings[key] ?? defaults[key];
  }

  private get formattedValue(): string {
    if (typeof this.value === 'number' && Number.isFinite(this.value)) {
      return new Intl.NumberFormat(this.localize.lang, this.formatOptions).format(this.value);
    }
    if (typeof this.value === 'string' && this.formatOptions && this.value.trim() !== '') {
      const parsed = Number(this.value);
      if (Number.isFinite(parsed)) {
        return new Intl.NumberFormat(this.localize.lang, this.formatOptions).format(parsed);
      }
    }
    return String(this.value ?? '');
  }

  private get trendSentiment(): 'positive' | 'negative' | 'neutral' {
    if (this.trend === 'up') return this.invertTrend ? 'negative' : 'positive';
    if (this.trend === 'down') return this.invertTrend ? 'positive' : 'negative';
    return 'neutral';
  }

  private renderTrendIcon() {
    if (this.trend === 'up') {
      return html`<svg
        part="trend-icon"
        class="trend-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        focusable="false"
        aria-hidden="true"
      >
        <path d="M8 12V4"></path>
        <path d="M4 8l4-4 4 4"></path>
      </svg>`;
    }
    if (this.trend === 'down') {
      return html`<svg
        part="trend-icon"
        class="trend-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        focusable="false"
        aria-hidden="true"
      >
        <path d="M8 4v8"></path>
        <path d="M4 8l4 4 4-4"></path>
      </svg>`;
    }
    if (this.trend === 'flat') {
      return html`<svg
        part="trend-icon"
        class="trend-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        focusable="false"
        aria-hidden="true"
      >
        <path d="M3 8h10"></path>
      </svg>`;
    }
    return nothing;
  }

  private get trendLabel(): string {
    if (this.trend === 'up') return this.getString('trendUp');
    if (this.trend === 'down') return this.getString('trendDown');
    if (this.trend === 'flat') return this.getString('trendFlat');
    return '';
  }

  override render() {
    const hasLabel = this.label.trim() !== '' || this.slots.test('label');
    const hasIcon = this.slots.test('icon');
    const hasDelta = this.delta.trim() !== '' || this.trend !== '';
    const hasDescription = this.description.trim() !== '' || this.slots.test('description');

    return html`<div part="base" class="base prism-glass">
      ${
        hasLabel || hasIcon
          ? html`<div part="header" class="header">
              <span part="label" class="label"><slot name="label">${this.label}</slot></span>
              ${hasIcon ? html`<span part="icon" class="icon" aria-hidden="true"><slot name="icon"></slot></span>` : nothing}
            </div>`
          : nothing
      }
      <div class="value-row">
        <span part="value" class="value">${this.formattedValue}</span> ${
          hasDelta
            ? html`<span part="delta" class="delta" data-sentiment=${this.trendSentiment}>
                ${this.renderTrendIcon()}
                ${this.trendLabel ? html`<span class="sr-only">${this.trendLabel}</span>` : nothing}
                ${this.delta ? html`<span>${this.delta}</span>` : nothing}
              </span>`
            : nothing
        }
      </div>
      ${
        hasDescription
          ? html`<p part="description" class="description"><slot name="description">${this.description}</slot></p>`
          : nothing
      } <slot></slot>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-stat': PrismStat;
  }
}
