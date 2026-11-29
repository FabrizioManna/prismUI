import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import { DismissController } from '../../core/controllers/dismiss-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { TypeaheadController } from '../../core/controllers/typeahead-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismOverlayReason } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import type { PrismMenuItem } from './prism-menu-item.js';
import '../icon/define.js';
import styles from './prism-menu.css?inline';

const BELOW_SM = '(max-width: 639.98px)';

/** Deep active element, crossing open shadow roots. */
export function deepActive(): Element | null {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
}

const isItem = (n: unknown): n is PrismMenuItem => n instanceof HTMLElement && n.localName === 'prism-menu-item';
const isMenu = (n: unknown): n is PrismMenu => n instanceof HTMLElement && n.localName === 'prism-menu';

/**
 * Menu button with command items (APG Menu Button + Menu). Purely controlled: the trigger, the keyboard, a click
 * outside and the item activation only emit cancelable `prism-open-request` / `prism-close-request`; the menu
 * opens and closes only when its owner sets `open`. Checkbox/radio items emit `prism-change` and show `checked`
 * from their property. `Enter` (or a click) on an item always requests the close (`reason: 'select'`); `Space` on a
 * checkbox/radio item keeps the menu open. A `prism-menu` in an item's `submenu` slot is a submenu (its state is
 * the item's `open`). Below `sm` (`mobile="auto"`) the menu is a bottom action sheet, submenus replace its content.
 *
 * Requests of submenu items bubble through the root menu: check `event.target` in a shared listener.
 *
 * @summary Accessible glass menu button.
 * @slot trigger - Button that opens the menu (root menu only).
 * @slot - `prism-menu-item`, `prism-menu-group`, `prism-menu-separator`.
 * @fires prism-open-request - Asks the owner to open (trigger, keyboard).
 * @fires prism-close-request - Asks the owner to close (select, escape, outside, tab, close-button).
 * @fires prism-open - `open` became true.
 * @fires prism-close - `open` became false.
 * @csspart menu - The `role="menu"` panel (popover).
 * @csspart sheet - Bottom action sheet dialog (mobile).
 * @csspart cancel - "Cancel" button of the sheet.
 * @csspart back - "Back" button of a submenu shown in the sheet.
 * @cssprop --prism-menu-surface - Panel background.
 * @cssprop --prism-menu-padding - Panel padding.
 */
export class PrismMenu extends PrismElement {
  static override tagName = 'prism-menu';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state. */
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ reflect: true }) placement = 'bottom-start';
  @property() label = '';
  @property() mobile: 'auto' | 'popover' | 'sheet' = 'auto';
  @property({ type: Number }) distance = 4;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly overlay = new OverlayStateController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly typeahead = new TypeaheadController();
  private focusIntent: 'first' | 'last' = 'first';
  private shownAs: 'popover' | 'sheet' | 'inline' | null = null;

  constructor() {
    super();
    new DismissController(this, () => {
      if (!this.isSubmenu && this.shownAs === 'popover') this.request('close', 'outside');
    });
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('click', this.onTriggerClick);
  }

  /** Item that owns this menu when it is a submenu. */
  get parentItem(): PrismMenuItem | null {
    const p = this.parentElement;
    return this.slot === 'submenu' && isItem(p) ? p : null;
  }
  get isSubmenu(): boolean {
    return !!this.parentItem;
  }
  /** Outermost menu. */
  get rootMenu(): PrismMenu {
    const parent = this.parentItem?.menu;
    return parent ? parent.rootMenu : this;
  }
  /** Shown inside the root's bottom sheet. */
  get inSheet(): boolean {
    const root = this.rootMenu;
    return root === this ? this.shownAs === 'sheet' || (!this.open && this.useSheet) : root.inSheet;
  }
  private get useSheet(): boolean {
    const mode = this.mobile || 'auto';
    return mode === 'sheet' || (mode === 'auto' && this.belowSm.matches);
  }
  get triggerEl(): HTMLElement | null {
    return this.isSubmenu ? null : this.querySelector<HTMLElement>(':scope > [slot="trigger"]');
  }
  private get panelEl(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part~="menu"]') ?? null;
  }
  private get sheetEl(): HTMLDialogElement | null {
    return this.renderRoot?.querySelector<HTMLDialogElement>('dialog[part~="sheet"]') ?? null;
  }

  /** Items of this menu (not of its submenus), in DOM order. */
  get items(): PrismMenuItem[] {
    return Array.from(this.querySelectorAll('prism-menu-item')).filter(
      (i) => isItem(i) && i.parentElement?.closest('prism-menu') === this,
    ) as PrismMenuItem[];
  }

  private request(kind: 'open' | 'close', reason: PrismOverlayReason) {
    if (kind === 'open') this.overlay.requestOpen(reason);
    else this.overlay.requestClose(reason);
  }

  /** Asks to close this menu (root) or this submenu (through its item). */
  requestDismiss(reason: PrismOverlayReason) {
    const item = this.parentItem;
    if (item) item.requestSubmenu('close', reason);
    else this.request('close', reason);
  }

  focusItem(item: PrismMenuItem | undefined) {
    if (!item) return;
    for (const i of this.items) i.tabIndex = i === item ? 0 : -1;
    item.focus({ preventScroll: false });
  }

  private onTriggerClick = (event: MouseEvent) => {
    if (this.isSubmenu || !(event.target as Element).closest?.('[slot="trigger"]')) return;
    if (!this.open) this.request('open', 'trigger');
    else this.request('close', 'trigger');
  };

  private onKeydown = (event: KeyboardEvent) => {
    const target = event.target as Element;
    if (!this.isSubmenu && target.closest?.('[slot="trigger"]') && target.parentElement === this) {
      if (this.open) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.focusIntent = event.key === 'ArrowUp' ? 'last' : 'first';
        this.request('open', 'keyboard');
      } else if (event.key === 'Enter' || event.key === ' ') this.focusIntent = 'first'; // the click follows
      return;
    }
    if (!this.open) return;
    const path = event.composedPath();
    const item = path.find(isItem);
    if (!item || item.menu !== this) {
      if (event.key === 'Escape' && path.includes(this)) {
        event.preventDefault();
        event.stopPropagation();
        this.requestDismiss('escape');
      } else if (event.key === 'Tab' && !this.isSubmenu) this.onTab(event);
      return;
    }
    const items = this.items;
    const idx = items.indexOf(item);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let handled = true;
    switch (event.key) {
      case 'ArrowDown':
        this.focusItem(items[(idx + 1) % items.length]);
        break;
      case 'ArrowUp':
        this.focusItem(items[(idx - 1 + items.length) % items.length]);
        break;
      case 'Home':
        this.focusItem(items[0]);
        break;
      case 'End':
        this.focusItem(items[items.length - 1]);
        break;
      case 'Enter':
        item.activate('enter');
        break;
      case ' ':
        item.activate('space');
        break;
      case 'Escape':
        this.requestDismiss('escape');
        break;
      default:
        if (event.key === forward && item.hasSubmenu) item.activate('arrow');
        else if (event.key === back && this.isSubmenu) this.requestDismiss('keyboard');
        else if (TypeaheadController.accepts(event)) {
          const i = this.typeahead.match(
            event.key,
            items.map((x) => x.labelText),
            items.map(() => false),
            idx,
          );
          if (i >= 0) this.focusItem(items[i]);
        } else handled = false;
    }
    if (event.key === 'Tab' && !this.isSubmenu) this.onTab(event);
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  private onTab(event: KeyboardEvent) {
    if (this.shownAs === 'sheet') {
      // Modal sheet: keep Tab inside (cancel button and the active item).
      event.preventDefault();
      const cancel = this.renderRoot.querySelector<HTMLElement>('[part~="cancel"]');
      if (deepActive() === cancel) this.focusItem(this.items.find((i) => i.tabIndex === 0) ?? this.items[0]);
      else cancel?.focus();
      return;
    }
    this.request('close', 'tab'); // focus moves on in the page
  }

  /** Recomputes the popover position (no state change). */
  reposition(): void {
    const panel = this.panelEl;
    const anchor = this.parentItem ?? this.triggerEl ?? this;
    if (!panel || this.shownAs !== 'popover') return;
    const r = anchor.getBoundingClientRect();
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const rtl = getComputedStyle(this).direction === 'rtl';
    let x: number;
    let y: number;
    if (this.isSubmenu) {
      const toEnd = rtl ? r.left - w >= 0 || r.right + w > innerWidth : r.right + w <= innerWidth || r.left - w < 0;
      x = toEnd !== rtl ? r.right : r.left - w;
      y = Math.min(r.top, innerHeight - h);
    } else {
      const top = this.placement.startsWith('top');
      const end = this.placement.endsWith('-end') !== rtl;
      x = end ? r.right - w : r.left;
      y = top ? r.top - h - this.distance : r.bottom + this.distance;
      if (!top && y + h > innerHeight && r.top - h - this.distance >= 0) y = r.top - h - this.distance;
      if (top && y < 0) y = r.bottom + this.distance;
    }
    panel.style.left = `${Math.max(0, Math.min(x, innerWidth - w))}px`;
    panel.style.top = `${Math.max(0, y)}px`;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    // The surface is chosen while closed only, so focus never jumps during use.
    if (changed.has('open') && this.open)
      this.shownAs = this.isSubmenu ? (this.inSheet ? 'inline' : 'popover') : this.useSheet ? 'sheet' : 'popover';
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const t = this.triggerEl;
    if (t) {
      t.setAttribute('aria-haspopup', 'menu');
      t.setAttribute('aria-expanded', this.open ? 'true' : 'false');
      if (!this.id) this.id = this.ids.id('menu');
      t.setAttribute('aria-controls', this.id); // the panel is in the shadow root: point to the host
    }
    const items = this.items;
    if (!items.some((i) => i.tabIndex === 0)) items.forEach((i, n) => (i.tabIndex = n === 0 ? 0 : -1));
    // Sheet "pages": a submenu replaces the content (the other items are hidden).
    this.toggleAttribute('data-page', this.inSheet && items.some((i) => i.open && i.hasSubmenu));
    if (changed.has('open')) this.syncSurface();
    else if (this.open) this.reposition();
  }

  private syncSurface() {
    const panel = this.panelEl;
    const sheet = this.sheetEl;
    const active = deepActive();
    const hadFocus = this.contains(active) || this.renderRoot.contains(active) || active === document.body;
    if (this.open) {
      if (this.shownAs === 'sheet') {
        if (sheet && !sheet.open) sheet.showModal();
      } else if (this.shownAs === 'popover' && panel && !panel.matches(':popover-open')) {
        panel.showPopover();
        this.reposition();
      }
      const items = this.items;
      if (this.isSubmenu) {
        if (deepActive() === this.parentItem || this.inSheet) this.focusItem(items[0]);
      } else this.focusItem(this.focusIntent === 'last' ? items[items.length - 1] : items[0]);
      this.focusIntent = 'first';
    } else {
      if (panel?.matches(':popover-open')) panel.hidePopover();
      if (sheet?.open) sheet.close();
      this.shownAs = null;
      if (hadFocus) (this.parentItem ?? this.triggerEl)?.focus();
    }
  }

  private onCancel = (e: Event) => {
    e.preventDefault(); // Esc on the modal sheet: a request, never a native close
    this.request('close', 'escape');
  };

  override render() {
    const list = html`<slot @slotchange=${() => this.requestUpdate()}></slot>`;
    if (this.isSubmenu) {
      const inline = this.inSheet;
      return html`<div
        part="menu"
        class=${inline ? 'inline' : 'panel prism-glass'}
        role="menu"
        aria-label=${this.label || this.parentItem?.labelText || nothing}
        popover=${inline ? nothing : 'manual'}
        ?hidden=${inline && !this.open}
      >
        ${
          inline
            ? html`<button
                part="back"
                type="button"
                class="sheet-button focus-ring"
                @click=${() => this.requestDismiss('close-button')}
              >
                <prism-icon name="prism:chevron-down" class="back-icon"></prism-icon>${this.localize.term('back')}
              </button>`
            : nothing
        }
        ${list}
      </div>`;
    }
    const sheet = this.useSheet || this.shownAs === 'sheet';
    return html`<slot name="trigger" @slotchange=${() => this.requestUpdate()}></slot>
      <div
        part="menu"
        class="panel prism-glass"
        id=${this.ids.id('panel')}
        role="menu"
        aria-label=${this.label || nothing}
        popover="manual"
      >
        ${sheet ? nothing : list}
      </div>
      ${
        sheet
          ? html`<dialog
              part="sheet"
              class="sheet prism-glass"
              aria-modal="true"
              aria-label=${this.label || nothing}
              @cancel=${this.onCancel}
            >
              <span class="handle" aria-hidden="true"></span>
              <div class="sheet-menu" role="menu" aria-label=${this.label || nothing}>${list}</div>
              <button
                part="cancel"
                type="button"
                class="sheet-button cancel focus-ring"
                @click=${() => this.request('close', 'close-button')}
              >
                ${this.localize.term('cancel')}
              </button>
            </dialog>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-menu': PrismMenu;
  }
}

export { isMenu };
