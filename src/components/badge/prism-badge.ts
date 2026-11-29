import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-badge.css?inline';

/**
 * Static label for a status, a category or a count. Not interactive: with `removable` it contains a single
 * "Remove {label}" button that emits `prism-remove` (not cancelable); the badge stays until its owner removes it
 * (and moves the focus, e.g. to the next chip or to the field that holds them).
 *
 * Colour is never the only information: use text, an icon or `status-label` (screen-reader text). A `dot` badge
 * needs `label`.
 *
 * @summary Glass badge / chip.
 * @slot - Label.
 * @slot prefix - Leading icon (decorative).
 * @fires prism-remove - The remove button was activated: `{ value }`.
 * @csspart base - Badge.
 * @csspart prefix - Icon wrapper.
 * @csspart dot - The dot (with `dot`).
 * @csspart remove-button - Remove button.
 * @cssprop --prism-badge-bg - Background.
 * @cssprop --prism-badge-color - Text colour.
 * @cssprop --prism-badge-border-color - Border colour.
 * @cssprop --prism-badge-radius - Radius.
 * @cssprop --prism-badge-glow - Glow (`appearance="solid"` only).
 */
export class PrismBadge extends PrismElement {
  static override tagName = 'prism-badge';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ reflect: true }) variant: 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' = 'neutral';
  /** `soft` (alias `subtle`) uses the `*-subtle` tokens, `solid` the full colour, `outline` a border. */
  @property({ reflect: true }) appearance: 'soft' | 'subtle' | 'solid' | 'outline' = 'soft';
  @property({ reflect: true }) size: 'sm' | 'md' = 'md';
  @property({ type: Boolean, reflect: true }) pill = false;
  @property({ type: Boolean, reflect: true }) dot = false;
  /** Accessible text (required with `dot`). */
  @property() label = '';
  @property({ type: Number }) count: number | undefined;
  @property({ type: Number }) max = 99;
  /** Value carried by `prism-remove`. */
  @property() value = '';
  @property({ type: Boolean, reflect: true }) removable = false;
  @property({ attribute: 'remove-label' }) removeLabel = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Screen-reader text for the meaning of the colour (e.g. "Status: error"). */
  @property({ attribute: 'status-label' }) statusLabel = '';
  /** Announces `count` changes politely. */
  @property({ type: Boolean }) announce = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private warnedDot = false;

  private get text(): string {
    if (this.label) return this.label;
    let t = '';
    for (const n of Array.from(this.childNodes))
      if (n.nodeType === Node.TEXT_NODE || (n instanceof Element && !n.slot)) t += n.textContent ?? '';
    return t.replace(/\s+/g, ' ').trim() || this.countText;
  }
  private get countText(): string {
    if (this.count === undefined || this.count === null || Number.isNaN(this.count)) return '';
    return this.count > this.max ? `${this.max}+` : String(this.count);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.dot && !this.label && !this.warnedDot) {
      this.warnedDot = true;
      console.warn('[prismUI] <prism-badge dot>: set `label` so the meaning is available to screen readers.');
    }
    if (this.announce && changed.has('count') && changed.get('count') !== undefined && this.countText)
      PrismAnnouncer.announce(this.label ? `${this.label}: ${this.countText}` : this.countText);
  }

  private onRemove = () => {
    if (this.disabled) return;
    this.emit('prism-remove', { value: this.value || this.text });
  };

  override render() {
    if (this.dot)
      return html`<span part="base dot" class="base dot"
        >${this.label ? html`<span class="sr-only">${this.label}</span>` : nothing}</span
      >`;
    return html`<span part="base" class="base">
      <span part="prefix" class="prefix"><slot name="prefix"></slot></span>
      <span class="label"><slot>${this.countText}</slot></span>
      ${this.statusLabel ? html`<span class="sr-only">${this.statusLabel}</span>` : nothing}
      ${
        this.removable
          ? html`<button
              part="remove-button"
              class="remove focus-ring"
              type="button"
              aria-label=${this.removeLabel || this.localize.term('remove', { label: this.text })}
              ?disabled=${this.disabled}
              @click=${this.onRemove}
            >
              <prism-icon name="prism:x"></prism-icon>
            </button>`
          : nothing
      }
    </span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-badge': PrismBadge;
  }
}
