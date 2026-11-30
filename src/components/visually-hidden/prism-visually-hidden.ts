import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import styles from './prism-visually-hidden.css?inline';

/**
 * Hides content visually while keeping it accessible to screen readers and other assistive technologies.
 *
 * - With `focusable`, the content becomes visible when it or any focusable descendant receives focus
 *   (ideal for skip-to-content links).
 *
 * @summary Visually hidden accessible content wrapper.
 * @slot - Content hidden visually but exposed to assistive technology.
 * @csspart base - Inner slot wrapper.
 */
export class PrismVisuallyHidden extends PrismElement {
  static override tagName = 'prism-visually-hidden';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Reveals the content visually when the element or a slotted descendant receives focus. */
  @property({ type: Boolean, reflect: true }) focusable = false;

  override render() {
    return html`<span part="base" class="base"><slot></slot></span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-visually-hidden': PrismVisuallyHidden;
  }
}
