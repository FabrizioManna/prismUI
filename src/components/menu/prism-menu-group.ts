import { html, css, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';

/**
 * Named group of menu items (`role="group"`), e.g. a set of radio items.
 *
 * @summary Menu group.
 * @slot - `prism-menu-item` elements.
 * @csspart label - Visible group label.
 */
export class PrismMenuGroup extends PrismElement {
  static override tagName = 'prism-menu-group';
  static override styles = [
    PrismElement.styles,
    css`
      :host {
        display: block;
      }
      .label {
        padding: var(--prism-space-1) var(--prism-menu-item-padding-inline, var(--prism-space-3));
        color: var(--prism-color-text-secondary);
        font-size: var(--prism-text-xs);
        font-weight: var(--prism-weight-medium);
      }
    `,
  ];

  @property() label = '';
  private readonly internals: ElementInternals = this.attachInternals();

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.internals.role = 'group';
    this.internals.ariaLabel = this.label || null;
  }

  override render() {
    return html`${this.label ? html`<div part="label" class="label" aria-hidden="true">${this.label}</div>` : ''}<slot
      ></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-menu-group': PrismMenuGroup;
  }
}
