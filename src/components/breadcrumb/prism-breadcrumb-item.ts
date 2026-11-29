import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';

/**
 * One level of a `prism-breadcrumb` (declarative, like `<option>`): the breadcrumb reads `href`, `current` and the
 * text and renders the real `<li>` / `<a>` in its own shadow root, so list, links, separators and the collapsed
 * forms stay in one accessible tree. It renders nothing itself.
 *
 * @summary Breadcrumb level.
 * @slot - Label (text).
 */
export class PrismBreadcrumbItem extends PrismElement {
  static override tagName = 'prism-breadcrumb-item';

  @property({ reflect: true }) href = '';
  /** Current page (default: the last item). Controlled by the app or router. */
  @property({ type: Boolean, reflect: true }) current = false;

  override connectedCallback(): void {
    super.connectedCallback();
    // Data only: never shown where it is (the parent renders it).
    this.hidden = true;
  }

  /** Plain label text. */
  get label(): string {
    return (this.textContent ?? '').replace(/\s+/g, ' ').trim();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-breadcrumb-item': PrismBreadcrumbItem;
  }
}
