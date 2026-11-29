import { css } from 'lit';
import { PrismElement } from '../../core/prism-element.js';

/**
 * Separator between menu items (`role="separator"`).
 *
 * @summary Menu separator.
 */
export class PrismMenuSeparator extends PrismElement {
  static override tagName = 'prism-menu-separator';
  static override styles = [
    PrismElement.styles,
    css`
      :host {
        display: block;
        block-size: 1px;
        margin-block: var(--prism-space-1);
        background: var(--prism-control-border);
      }
    `,
  ];

  private readonly internals: ElementInternals = this.attachInternals();

  override connectedCallback(): void {
    super.connectedCallback();
    this.internals.role = 'separator';
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-menu-separator': PrismMenuSeparator;
  }
}
