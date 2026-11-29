import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-tab.css?inline';

/**
 * Tab of a `prism-tabs`. The host is the `tab` (ElementInternals); `aria-selected` follows the `value` of the
 * tabs. With `closable` it shows a "Close {label}" button (not a Tab stop; `Delete` does the same) that emits
 * `prism-remove { name }` from the tabs.
 *
 * In nav mode (set by `prism-tabs[nav]`) the host has no role and renders a real link (`href`) with
 * `aria-current="page"` when selected; `closable` is ignored.
 *
 * @summary Tab.
 * @slot - Label.
 * @slot prefix - Leading icon.
 * @slot suffix - Trailing content (e.g. a badge).
 * @csspart base - Tab body.
 * @csspart close-button - Close button.
 * @cssprop --prism-tab-padding - Inline padding.
 * @cssprop --prism-tab-color-selected - Text colour when selected.
 */
export class PrismTab extends PrismElement {
  static override tagName = 'prism-tab';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ reflect: true }) name = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) closable = false;
  /** Link target (nav mode only). */
  @property() href = '';
  /** Set by `prism-tabs` from its `nav`. */
  @property({ type: Boolean, attribute: false }) nav = false;
  /** Set by `prism-tabs` from its `value`. */
  @property({ type: Boolean, reflect: true }) selected = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly localize = new LocalizeController(this);
  private readonly internals: ElementInternals = this.attachInternals();

  get labelText(): string {
    let t = '';
    for (const n of Array.from(this.childNodes))
      if (n.nodeType === Node.TEXT_NODE || (n instanceof Element && !n.slot)) t += n.textContent ?? '';
    return t.replace(/\s+/g, ' ').trim();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.nav) {
      // The link inside carries the semantics; the host is a plain wrapper.
      this.internals.role = null;
      this.removeAttribute('aria-selected');
      this.removeAttribute('aria-disabled');
      return;
    }
    this.internals.role = 'tab';
    // Host attributes (light DOM IDREFs and states readable from outside).
    this.setAttribute('aria-selected', String(this.selected));
    if (this.disabled) this.setAttribute('aria-disabled', 'true');
    else this.removeAttribute('aria-disabled');
  }

  private onClose = (e: MouseEvent) => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('prism-tab-close-click', { bubbles: true }));
  };

  override render() {
    if (this.nav)
      return html`<a
        part="base"
        class="base"
        href=${this.disabled || !this.href ? nothing : this.href}
        aria-current=${this.selected ? 'page' : nothing}
        aria-disabled=${this.disabled ? 'true' : nothing}
        ><slot name="prefix"></slot> <span class="label"><slot></slot></span> <slot name="suffix"></slot
      ></a>`;
    return html`<div part="base" class="base">
      <slot name="prefix"></slot> <span class="label"><slot></slot></span> <slot name="suffix"></slot> ${
        this.closable
          ? html`<button
              part="close-button"
              class="close"
              type="button"
              tabindex="-1"
              aria-label=${this.localize.term('closeTab', { label: this.labelText })}
              ?disabled=${this.disabled}
              @click=${this.onClose}
            >
              <prism-icon name="prism:x"></prism-icon>
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-tab': PrismTab;
  }
}
