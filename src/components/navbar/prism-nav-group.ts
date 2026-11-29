import { unsafeCSS } from 'lit';
import { PrismNavGroupBase } from '../../core/nav/nav-group-base.js';
import styles from '../../core/nav/nav-group.css?inline';

/**
 * Disclosure group of a `prism-navbar` (APG Disclosure Navigation, never `role="menu"`): a flyout below its
 * button in the bar, an inline disclosure in the mobile panel. Controlled by `expanded`.
 *
 * @summary Navbar submenu (disclosure).
 * @slot - `prism-nav-item` elements.
 * @slot icon - Leading icon.
 * @slot label - Rich label (instead of `label`).
 * @fires prism-expanded-change - `{ expanded, previousExpanded, reason: 'trigger' | 'hover' | 'escape' | 'outside' }`.
 * @csspart trigger - Disclosure button.
 * @csspart icon - Icon wrapper.
 * @csspart label - Label.
 * @csspart chevron - Chevron icon.
 * @csspart panel - List of links (flyout or inline).
 */
export class PrismNavGroup extends PrismNavGroupBase {
  static override tagName = 'prism-nav-group';
  static override styles = [PrismNavGroupBase.styles, unsafeCSS(styles)];
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-nav-group': PrismNavGroup;
  }
}
