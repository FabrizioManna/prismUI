import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import styles from './prism-divider.css?inline';

export type PrismDividerOrientation = 'horizontal' | 'vertical';
export type PrismDividerAlign = 'start' | 'center' | 'end';
export type PrismDividerSpacing = 'none' | 'sm' | 'md' | 'lg';

/**
 * Visual and semantic separator between sections of content.
 *
 * - Exposes `role="separator"` and `aria-orientation` by default; set `decorative` to hide from assistive technology.
 * - Supports an optional label via the default slot or `label` property (horizontal orientation).
 *
 * @summary Horizontal or vertical content separator.
 * @slot - Optional label text displayed along the divider.
 * @csspart base - Separator container (`role="separator"` when not decorative).
 * @csspart line - Divider line segment.
 * @csspart label - Label wrapper when label content is provided.
 * @cssprop --prism-divider-color - Line colour.
 * @cssprop --prism-divider-thickness - Line thickness (default `1px`).
 * @cssprop --prism-divider-spacing - Outer margin along the cross axis.
 * @cssprop --prism-divider-gap - Gap between the label and adjacent line segments.
 */
export class PrismDivider extends PrismElement {
  static override tagName = 'prism-divider';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Direction of the divider line. */
  @property({ reflect: true }) orientation: PrismDividerOrientation = 'horizontal';
  /** Hides the divider from assistive technology (`aria-hidden="true"`, no `role`). */
  @property({ type: Boolean, reflect: true }) decorative = false;
  /** Optional text label (alternative to the default slot). */
  @property() label = '';
  /** Alignment of the optional label along the divider. */
  @property({ reflect: true }) align: PrismDividerAlign = 'center';
  /** Outer spacing around the divider. */
  @property({ reflect: true }) spacing: PrismDividerSpacing = 'md';

  private readonly slots = new HasSlotController(this, ['[default]']);

  override render() {
    const hasLabel = this.label.trim() !== '' || this.slots.test('[default]');
    const isVertical = this.orientation === 'vertical';

    return html`<div
      part="base"
      class="base"
      role=${this.decorative ? nothing : 'separator'}
      aria-orientation=${this.decorative ? nothing : this.orientation}
      aria-hidden=${this.decorative ? 'true' : nothing}
      ?data-has-label=${hasLabel && !isVertical}
    >
      <span part="line" class="line line-start" aria-hidden="true"></span> ${
        hasLabel && !isVertical
          ? html`<span part="label" class="label"><slot>${this.label}</slot></span>
              <span part="line" class="line line-end" aria-hidden="true"></span>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-divider': PrismDivider;
  }
}
