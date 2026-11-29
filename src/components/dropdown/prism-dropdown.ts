import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import { DismissController } from '../../core/controllers/dismiss-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismOverlayReason } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-dropdown.css?inline';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
const SELECTABLE = 'button, a[href], [role="menuitem"], [role="option"]';
const BELOW_SM = '(max-width: 639.98px)';

/** Deep active element, crossing open shadow roots. */
function deepActive(): Element | null {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
}

/**
 * Non-modal disclosure with free content (filters, short forms). Controlled: the trigger, Esc, a click outside
 * and Tab out of the panel emit cancelable `prism-open-request` / `prism-close-request`; the panel opens and
 * closes only when the owner sets `open`. Below `sm` (or with `mobile="sheet"`) the panel is a modal bottom sheet.
 *
 * @summary Accessible glass dropdown panel.
 * @slot trigger - Element that toggles the panel (a button).
 * @slot - Panel content.
 * @fires prism-open-request - Asks the owner to open (trigger).
 * @fires prism-close-request - Asks the owner to close (escape, outside, trigger, tab, select, close-button).
 * @fires prism-open - `open` became true.
 * @fires prism-close - `open` became false.
 * @csspart panel - Popover panel.
 * @csspart sheet - Bottom sheet dialog (mobile).
 * @cssprop --prism-dropdown-surface - Panel background.
 * @cssprop --prism-dropdown-radius - Panel radius.
 * @cssprop --prism-dropdown-shadow - Panel shadow.
 * @cssprop --prism-dropdown-max-height - Panel max height.
 * @cssprop --prism-dropdown-min-width - Panel min width.
 */
export class PrismDropdown extends PrismElement {
  static override tagName = 'prism-dropdown';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state. */
  @property({ type: Boolean, reflect: true }) open = false;
  @property() mobile: 'auto' | 'popover' | 'sheet' = 'auto';
  @property({ reflect: true }) placement = 'bottom-start';
  @property({ type: Number }) distance = 4;
  @property() width: 'trigger' | 'auto' | string = 'auto';
  @property({ attribute: 'panel-role' }) panelRole: 'none' | 'dialog' = 'dialog';
  @property() label = '';
  @property({ attribute: 'initial-focus' }) initialFocus = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, attribute: 'close-on-select' }) closeOnSelect = false;
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};

  private readonly overlay = new OverlayStateController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private keyboardOpen = false;
  private returnFocus: HTMLElement | null = null;
  private shownAs: 'popover' | 'sheet' | null = null;

  constructor() {
    super();
    new DismissController(this, () => {
      if (this.shownAs === 'popover') this.request('close', 'outside');
    });
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('click', this.onClick);
  }

  private get useSheet(): boolean {
    const mode = this.mobile || 'auto'; // a removed attribute means the default
    return mode === 'sheet' || (mode === 'auto' && this.belowSm.matches);
  }
  private get triggerEl(): HTMLElement | null {
    return this.querySelector<HTMLElement>(':scope > [slot="trigger"]');
  }
  private get panelEl(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('[part~="panel"]') ?? null;
  }
  private get sheetEl(): HTMLDialogElement | null {
    return this.renderRoot?.querySelector<HTMLDialogElement>('dialog[part~="sheet"]') ?? null;
  }
  private contentFocusables(): HTMLElement[] {
    return Array.from(this.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (e) => !e.closest('[slot="trigger"]') && e.getAttribute('slot') !== 'trigger',
    );
  }

  /** Recomputes the popover position (no state change). */
  reposition(): void {
    const panel = this.panelEl;
    const anchor = this.triggerEl ?? this;
    if (!panel || this.shownAs !== 'popover') return;
    const r = anchor.getBoundingClientRect();
    const end = this.placement.endsWith('-end');
    const top = this.placement.startsWith('top');
    if (this.width === 'trigger') panel.style.inlineSize = `${r.width}px`;
    else if (this.width !== 'auto') panel.style.inlineSize = this.width;
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    let left = end ? r.right - w : r.left;
    left = Math.max(0, Math.min(left, innerWidth - w));
    let y = top ? r.top - h - this.distance : r.bottom + this.distance;
    if (!top && y + h > innerHeight && r.top - h - this.distance >= 0) y = r.top - h - this.distance;
    if (top && y < 0) y = r.bottom + this.distance;
    panel.style.left = `${left}px`;
    panel.style.top = `${Math.max(0, y)}px`;
  }

  private request(kind: 'open' | 'close', reason: PrismOverlayReason) {
    if (this.disabled && kind === 'open') return;
    if (kind === 'open') this.overlay.requestOpen(reason);
    else this.overlay.requestClose(reason);
  }

  private onKeydown = (event: KeyboardEvent) => {
    const fromTrigger = !!(event.target as Element).closest?.('[slot="trigger"]');
    if (fromTrigger && !this.open) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.keyboardOpen = true;
        this.request('open', 'trigger');
      } else if (event.key === 'Enter' || event.key === ' ') this.keyboardOpen = true; // the click follows
      return;
    }
    if (!this.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.request('close', 'escape');
    } else if (event.key === 'Tab') {
      if (this.shownAs === 'sheet') this.trapTab(event);
      else
        setTimeout(() => {
          if (this.open && !this.contains(deepActive()) && !this.renderRoot.contains(deepActive()))
            this.request('close', 'tab');
        });
    }
  };

  private onClick = (event: MouseEvent) => {
    const target = event.target as Element;
    if (target.closest('[slot="trigger"]')) {
      if (this.disabled) return;
      if (!this.open) this.request('open', 'trigger');
      else this.request('close', 'trigger');
      return;
    }
    this.keyboardOpen = false;
    if (this.open && this.closeOnSelect && target.closest(SELECTABLE) && this.contains(target))
      this.request('close', 'select');
  };

  private trapTab(event: KeyboardEvent) {
    const close = this.renderRoot.querySelector<HTMLElement>('.sheet-close');
    const items = [...(close ? [close] : []), ...this.contentFocusables()];
    if (!items.length) return;
    const i = items.indexOf(deepActive() as HTMLElement);
    const next = event.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i >= items.length - 1 ? 0 : i + 1;
    event.preventDefault();
    items[next]!.focus();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const t = this.triggerEl;
    if (t) {
      t.setAttribute('aria-expanded', this.open ? 'true' : 'false');
      if (this.disabled) t.setAttribute('aria-disabled', 'true');
      else t.removeAttribute('aria-disabled');
      // The panel lives in the shadow root, out of reach of an IDREF from the light DOM:
      // aria-controls points to the dropdown host, which contains it.
      if (!this.id) this.id = this.ids.id('dropdown');
      t.setAttribute('aria-controls', this.id);
    }
    this.syncSurface(changed.has('open'));
  }

  private syncSurface(openChanged: boolean) {
    const want = this.open ? (this.useSheet ? 'sheet' : 'popover') : null;
    if (want === this.shownAs) {
      if (want === 'popover') this.reposition();
      return;
    }
    const panel = this.panelEl;
    const sheet = this.sheetEl;
    if (openChanged && this.open) this.returnFocus = deepActive() as HTMLElement | null;
    const hadFocus = this.contains(deepActive()) || this.renderRoot.contains(deepActive());
    if (this.shownAs === 'popover' && panel?.matches(':popover-open')) panel.hidePopover();
    if (this.shownAs === 'sheet' && sheet?.open) sheet.close();
    this.shownAs = want;
    if (want === 'popover' && panel) {
      panel.showPopover();
      this.reposition();
    } else if (want === 'sheet' && sheet) {
      sheet.showModal();
    }
    if (openChanged && this.open) {
      const initial = this.initialFocus ? this.querySelector<HTMLElement>(this.initialFocus) : null;
      if (this.keyboardOpen || want === 'sheet') (initial ?? this.contentFocusables()[0])?.focus();
      else if (want === 'popover') this.returnFocus?.focus({ preventScroll: true });
    }
    if (openChanged && !this.open) {
      this.keyboardOpen = false;
      const prev = this.returnFocus;
      const back = prev && prev !== document.body && prev.isConnected ? prev : this.triggerEl;
      if (hadFocus || deepActive() === document.body) back?.focus();
      this.returnFocus = null;
    }
  }

  override render() {
    const sheet = this.useSheet;
    const role = this.panelRole === 'dialog' ? 'dialog' : undefined;
    return html`<slot name="trigger" @slotchange=${() => this.requestUpdate()}></slot>
      <div
        part="panel"
        class="panel prism-glass"
        id=${this.ids.id('panel')}
        popover="manual"
        role=${role ?? nothing}
        aria-label=${role && this.label ? this.label : nothing}
      >
        ${sheet ? nothing : html`<slot></slot>`}
      </div>
      ${
        sheet
          ? html`<dialog
              part="sheet"
              class="sheet prism-glass"
              aria-modal="true"
              aria-label=${this.label || nothing}
              @cancel=${(e: Event) => e.preventDefault()}
            >
              <div class="sheet-header">
                <span class="handle" aria-hidden="true"></span> <span class="sheet-title">${this.label}</span>
                <button
                  type="button"
                  class="sheet-close focus-ring"
                  aria-label=${this.localize.term('close')}
                  @click=${() => this.request('close', 'close-button')}
                >
                  <prism-icon name="prism:x"></prism-icon>
                </button>
              </div>
              <div class="sheet-body"><slot></slot></div>
            </dialog>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-dropdown': PrismDropdown;
  }
}
