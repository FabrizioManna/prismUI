import { unsafeCSS } from 'lit';
import { PrismNavGroupBase } from '../../core/nav/nav-group-base.js';
import styles from '../../core/nav/nav-group.css?inline';

/**
 * Disclosure group of a `prism-sidebar`: inline when the sidebar is expanded or in the drawer, a flyout next to its
 * button when collapsed (Esc requests closing and focus returns to the button). Controlled by `expanded`.
 *
 * @summary Sidebar group (disclosure).
 * @slot - `prism-sidebar-item` elements.
 * @slot icon - Icon (shown alone when the sidebar is collapsed).
 * @slot label - Rich label (instead of `label`).
 * @fires prism-expanded-change - `{ expanded, previousExpanded, reason: 'trigger' | 'escape' | 'outside' }`.
 * @csspart trigger - Disclosure button.
 * @csspart icon - Icon wrapper.
 * @csspart label - Label.
 * @csspart chevron - Chevron icon.
 * @csspart panel - Items (inline or flyout).
 */
export class PrismSidebarGroup extends PrismNavGroupBase {
  static override tagName = 'prism-sidebar-group';
  static override styles = [PrismNavGroupBase.styles, unsafeCSS(styles)];
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-sidebar-group': PrismSidebarGroup;
  }
}
