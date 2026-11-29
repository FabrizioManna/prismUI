import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import type { PrismOverlayReason } from '../../core/events.js';
import type { PrismMenu } from './prism-menu.js';
import '../icon/define.js';
import styles from './prism-menu-item.css?inline';

/**
 * Item of a `prism-menu`. The host is the `menuitem` / `menuitemcheckbox` / `menuitemradio` (ElementInternals).
 * Controlled: `checked` and `open` (its submenu) change only through their properties.
 *
 * - `normal`: `Enter`, `Space` or a click emit `prism-action { value, item }` and the menu requests its close
 *   (`reason: 'select'`).
 * - `checkbox` / `radio`: emit `prism-change { value, checked }` (proposed state). `Enter` or a click also request the
 *   close; `Space` (and a tap in the mobile sheet) keeps the menu open. A checked radio emits nothing.
 * - With a `prism-menu` in the `submenu` slot: `→` (`←` in RTL), `Enter`, `Space` or a click emit
 *   `prism-open-request` on the item; `←` / `Esc` in the submenu emit `prism-close-request`.
 * - `disabled` = `aria-disabled`: focusable, emits nothing.
 *
 * @summary Menu command.
 * @slot - Label.
 * @slot prefix - Leading icon.
 * @slot submenu - A nested `prism-menu`.
 * @fires prism-action - Activation of a `normal` item.
 * @fires prism-change - Proposed `checked` of a checkbox/radio item.
 * @fires prism-open-request - Asks to open the submenu.
 * @fires prism-close-request - Asks to close the submenu.
 * @csspart base - Row.
 * @csspart checkmark - Check of checkbox/radio items.
 * @csspart prefix - Icon wrapper.
 * @csspart label - Label.
 * @csspart shortcut - Shortcut text.
 * @csspart submenu-icon - Chevron of an item with submenu.
 * @cssprop --prism-menu-item-height - Minimum row height.
 * @cssprop --prism-menu-item-padding-inline - Inline padding.
 * @cssprop --prism-menu-item-hover-bg - Hover / focus background.
 * @cssprop --prism-menu-item-danger-color - Text colour of `variant="danger"`.
 */
export class PrismMenuItem extends PrismElement {
  static override tagName = 'prism-menu-item';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  @property({ reflect: true }) value = '';
  @property({ reflect: true }) type: 'normal' | 'checkbox' | 'radio' = 'normal';
  /** Controlled state (checkbox/radio). */
  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ reflect: true }) variant: 'default' | 'danger' = 'default';
  @property({ reflect: true }) size: 'sm' | 'md' = 'md';
  @property() shortcut = '';
  @property() description = '';
  /** Controlled state of the submenu. */
  @property({ type: Boolean, reflect: true }) open = false;

  private readonly overlay = new OverlayStateController(this);
  private readonly internals: ElementInternals = this.attachInternals();

  constructor() {
    super();
    this.addEventListener('click', this.onClick);
  }

  /** Menu this item belongs to. */
  get menu(): PrismMenu | null {
    return this.parentElement?.closest('prism-menu') ?? null;
  }
  get submenu(): PrismMenu | null {
    return this.querySelector<PrismMenu>(':scope > prism-menu[slot="submenu"]');
  }
  get hasSubmenu(): boolean {
    return !!this.submenu;
  }
  /** Visible label text (without submenu and prefix). */
  get labelText(): string {
    let text = '';
    for (const n of Array.from(this.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) text += n.textContent;
      else if (n instanceof Element && !n.slot) text += n.textContent;
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  /** Emits the submenu request on the item (its `open` is the submenu state). */
  requestSubmenu(kind: 'open' | 'close', reason: PrismOverlayReason) {
    if (kind === 'open') {
      if (this.disabled) return;
      if (this.open) this.submenu?.focusItem(this.submenu.items[0]);
      else this.overlay.requestOpen(reason);
    } else this.overlay.requestClose(reason);
  }

  /** Runs the item for a key or a pointer activation (called by the menu). */
  activate(how: 'enter' | 'space' | 'click' | 'arrow') {
    if (this.disabled) return;
    if (this.hasSubmenu) {
      this.requestSubmenu('open', how === 'click' ? 'trigger' : 'keyboard');
      return;
    }
    if (how === 'arrow') return;
    const root = this.menu?.rootMenu;
    let closes = how === 'enter' || (how === 'click' && !root?.inSheet);
    if (this.type === 'normal') {
      this.emit('prism-action', { value: this.value, item: this });
      closes = true;
    } else {
      if (this.type === 'radio' && this.checked) return closes ? root?.requestDismiss('select') : undefined;
      this.emit('prism-change', {
        value: this.value,
        previousValue: this.value,
        checked: this.type === 'radio' ? true : !this.checked,
        reason: how === 'click' ? 'click' : 'keyboard',
      });
    }
    if (closes) root?.requestDismiss('select');
  }

  private onClick = (event: MouseEvent) => {
    // Clicks inside the submenu belong to its items.
    if (event.composedPath().find((n) => n instanceof HTMLElement && n.localName === 'prism-menu-item') !== this)
      return;
    if (!this.menu?.open) return;
    this.menu.focusItem(this);
    this.activate('click');
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const role = this.type === 'checkbox' ? 'menuitemcheckbox' : this.type === 'radio' ? 'menuitemradio' : 'menuitem';
    this.internals.role = role;
    this.internals.ariaChecked = this.type === 'normal' ? null : String(this.checked);
    // ARIA states as host attributes as well (readable by tests and by older engines without ARIA reflection).
    this.toggleAttr('aria-disabled', this.disabled ? 'true' : null);
    this.toggleAttr('aria-keyshortcuts', this.shortcut || null);
    const sub = this.submenu;
    this.toggleAttr('aria-haspopup', sub ? 'menu' : null);
    this.toggleAttr('aria-expanded', sub ? String(this.open) : null);
    if (changed.has('open') && sub) {
      sub.open = this.open; // the submenu follows the item state
      this.menu?.requestUpdate();
    }
  }

  private toggleAttr(name: string, value: string | null) {
    if (value === null) this.removeAttribute(name);
    else if (this.getAttribute(name) !== value) this.setAttribute(name, value);
  }

  override render() {
    const check = this.type !== 'normal';
    return html`<div part="base" class="base">
        ${
          check
            ? html`<span part="checkmark" class="checkmark" aria-hidden="true"
                >${
                  this.checked
                    ? this.type === 'radio'
                      ? html`<span class="dot"></span>`
                      : html`<prism-icon name="prism:check"></prism-icon>`
                    : nothing
                }</span
              >`
            : nothing
        } <span part="prefix" class="prefix"><slot name="prefix"></slot></span>
        <span part="label" class="label"
          ><slot></slot>${this.description ? html`<span class="description">${this.description}</span>` : nothing}</span
        >
        ${
          this.shortcut
            ? html`<span part="shortcut" class="shortcut" aria-hidden="true">${this.shortcut}</span>`
            : nothing
        }
        ${
          this.hasSubmenu
            ? html`<prism-icon part="submenu-icon" class="submenu-icon" name="prism:chevron-down"></prism-icon>`
            : nothing
        }
      </div>
      <slot name="submenu" @slotchange=${() => this.requestUpdate()}></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-menu-item': PrismMenuItem;
  }
}
