import { unsafeCSS } from 'lit';
import { PrismNavLinkBase } from '../../core/nav/nav-link-base.js';
import base from '../../core/nav/nav-link.css?inline';
import styles from './prism-sidebar-item.css?inline';

/**
 * Link of a `prism-sidebar` (icon + label + optional badge). `current` (controlled) sets `aria-current="page"`;
 * activation emits the cancelable `prism-navigate { href, originalEvent }`. In a collapsed sidebar only the icon is
 * visible: the label stays the accessible name and shows as a tooltip on hover/focus.
 *
 * @summary Sidebar link.
 * @slot - Label.
 * @slot icon - Icon (needed for the collapsed sidebar and the bottom bar).
 * @slot badge - Badge / counter.
 * @fires prism-navigate - The link was activated `{ href, originalEvent }` (cancelable, for SPA routers).
 * @csspart base - The `<a>`.
 * @csspart icon - Icon wrapper.
 * @csspart label - Label wrapper.
 * @csspart badge - Badge wrapper.
 */
export class PrismSidebarItem extends PrismNavLinkBase {
  static override tagName = 'prism-sidebar-item';
  static override styles = [PrismNavLinkBase.styles, unsafeCSS(base), unsafeCSS(styles)];
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-sidebar-item': PrismSidebarItem;
  }
}
