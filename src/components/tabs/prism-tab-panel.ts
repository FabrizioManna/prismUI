import { html, css, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';

/**
 * Panel of a `prism-tabs` (`role="tabpanel"`, labelled by its tab). Shown only when its `name` is the `value` of
 * the tabs (`hidden` otherwise).
 *
 * @summary Tab panel.
 * @slot - Content.
 * @csspart base - Panel body.
 */
export class PrismTabPanel extends PrismElement {
  static override tagName = 'prism-tab-panel';
  static override styles = [
    PrismElement.styles,
    css`
      :host {
        display: block;
      }
      :host([hidden]) {
        display: none;
      }
      :host(:focus-visible) {
        outline: var(--prism-focus-ring-width) solid var(--prism-focus-ring-outer);
        outline-offset: var(--prism-focus-ring-offset);
      }
      .base {
        padding-block: var(--prism-space-3);
      }
    `,
  ];

  @property({ reflect: true }) name = '';
  private readonly internals: ElementInternals = this.attachInternals();

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.internals.role = 'tabpanel';
  }

  override render() {
    return html`<div part="base" class="base"><slot></slot></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-tab-panel': PrismTabPanel;
  }
}
