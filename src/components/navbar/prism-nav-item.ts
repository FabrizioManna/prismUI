import { unsafeCSS } from 'lit';
import { PrismNavLinkBase } from '../../core/nav/nav-link-base.js';
import styles from '../../core/nav/nav-link.css?inline';

/**
 * Link of a `prism-navbar` (also inside a `prism-nav-group`). `current` (controlled by the app or router) sets
 * `aria-current="page"`; activation emits the cancelable `prism-navigate { href, originalEvent }`.
 *
 * @summary Navbar link.
 * @slot - Label.
 * @slot icon - Leading icon (decorative).
 * @slot badge - Trailing badge.
 * @fires prism-navigate - The link was activated `{ href, originalEvent }` (cancelable, for SPA routers).
 * @csspart base - The `<a>`.
 * @csspart icon - Icon wrapper.
 * @csspart label - Label wrapper.
 * @csspart badge - Badge wrapper.
 * @cssprop --prism-nav-item-current-color - Current item text/indicator colour.
 */
export class PrismNavItem extends PrismNavLinkBase {
  static override tagName = 'prism-nav-item';
  static override styles = [PrismNavLinkBase.styles, unsafeCSS(styles)];
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-nav-item': PrismNavItem;
  }
}
