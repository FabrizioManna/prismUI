import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { OverlayStateController } from '../../core/controllers/overlay-state-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import type { PrismOverlayReason } from '../../core/events.js';
import type { PrismStrings } from '../../core/i18n/i18n.js';
import '../icon/define.js';
import styles from './prism-modal.css?inline';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
const BELOW_SM = '(max-width: 639.98px)';
const SWIPE_CLOSE_PX = 80;

/** Parent in the flat tree: assigned slot, then light parent, then shadow host. */
function composedParent(el: Element): Element | null {
  return el.assignedSlot ?? el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null);
}
function composedClosest(el: Element, selector: string): Element | null {
  for (let n: Element | null = el; n; n = composedParent(n)) if (n.matches(selector)) return n;
  return null;
}
function composedContains(root: Element, el: Element | null): boolean {
  for (let n = el; n; n = composedParent(n)) if (n === root) return true;
  return false;
}
/** Focusables in flat-tree order: descends into open shadow roots and forwarded slots. */
function composedFocusables(children: Iterable<Element>, out: HTMLElement[] = []): HTMLElement[] {
  for (const el of children) {
    if (el instanceof HTMLSlotElement) {
      composedFocusables(el.assignedElements({ flatten: true }), out);
      continue;
    }
    if (el.shadowRoot) {
      // Host-model elements (roving tabindex on the host) are focusable themselves.
      if (!el.shadowRoot.delegatesFocus && el.matches(FOCUSABLE)) out.push(el as HTMLElement);
      composedFocusables(el.shadowRoot.children, out);
      continue;
    }
    if (el.matches(FOCUSABLE)) out.push(el as HTMLElement);
    composedFocusables(el.children, out);
  }
  return out;
}

function deepActive(): Element | null {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
}
function isFocusable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.closest('[inert]')) return false;
  if ((el as HTMLButtonElement).disabled) return false;
  return el.getClientRects().length > 0;
}

/**
 * Modal dialog (and drawer with `placement` other than `center`). Controlled: it opens and closes only when the
 * owner sets `open`. Esc, the close button, the backdrop, the bottom-sheet swipe and an inner
 * `<form method="dialog">` emit a cancelable `prism-close-request`. If the browser closes the `<dialog>` anyway
 * (non-cancelable `cancel`), the request carries `forced: true`, is not cancelable, and the owner must set
 * `open = false`; focus is restored at once. The modal has no trigger, so it never emits `prism-open-request`.
 *
 * @summary Accessible glass modal / drawer.
 * @slot - Body.
 * @slot heading - Title (instead of `heading`).
 * @slot header-actions - Extra header actions.
 * @slot footer - Actions.
 * @fires prism-close-request - Asks the owner to close (escape, backdrop, close-button, swipe, form, api).
 * @fires prism-open - `open` became true (visible, focus moved).
 * @fires prism-close - `open` became false (hidden, focus restored).
 * @csspart dialog - Native `<dialog>` (the panel).
 * @csspart header - Header.
 * @csspart heading - Title.
 * @csspart close-button - Close button.
 * @csspart body - Scrollable body.
 * @csspart footer - Footer.
 * @csspart handle - Bottom sheet handle (decorative).
 * @cssprop --prism-modal-width - Width (centered).
 * @cssprop --prism-modal-max-height - Max height.
 * @cssprop --prism-modal-surface - Background.
 * @cssprop --prism-modal-radius - Radius.
 * @cssprop --prism-modal-padding - Padding.
 * @cssprop --prism-modal-backdrop - Backdrop colour.
 * @cssprop --prism-modal-drawer-size - Drawer width or height.
 */
export class PrismModal extends PrismElement {
  static override tagName = 'prism-modal';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state. */
  @property({ type: Boolean, reflect: true }) open = false;
  @property() heading = '';
  @property({ type: Number, attribute: 'heading-level' }) headingLevel = 2;
  @property({ reflect: true }) size: 'sm' | 'md' | 'lg' | 'fullscreen' = 'md';
  @property({ reflect: true }) variant: 'default' | 'alert' = 'default';
  @property() mobile: 'auto' | 'fullscreen' | 'sheet' = 'auto';
  @property({ reflect: true }) placement: 'center' | 'start' | 'end' | 'top' | 'bottom' = 'center';
  @property({ type: Boolean, attribute: 'no-close-button' }) noCloseButton = false;
  @property({ type: Boolean, attribute: 'no-backdrop-close' }) noBackdropClose = false;
  @property({ attribute: 'initial-focus' }) initialFocus = '';
  /** Element (or selector) that receives focus on close instead of the opener. */
  @property({ attribute: false }) returnFocus?: HTMLElement | string;
  @property({ attribute: 'close-label' }) closeLabel = '';
  @property({ attribute: false }) strings: Partial<PrismStrings> = {};
  /** Value of the last `<form method="dialog">` submit (read-only for the owner). */
  returnValue = '';

  private readonly overlay = new OverlayStateController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly hasSlot = new HasSlotController(this, ['footer']);
  private invoker: Element | null = null;
  private closingFromProperty = false;
  private forcedSent = false;
  private swipeStartY: number | null = null;
  private previousOverflow = '';

  constructor() {
    super();
    this.addEventListener('submit', this.onSubmit);
  }

  /** Emits `prism-close-request` only (e.g. for a "Cancel" button in the footer); never changes `open`. */
  requestClose(reason: PrismOverlayReason = 'api'): void {
    this.overlay.requestClose(reason);
  }

  private get dialogEl(): HTMLDialogElement | null {
    return this.renderRoot?.querySelector('dialog') ?? null;
  }
  private get layout(): 'center' | 'drawer' | 'fullscreen' | 'sheet' {
    if (this.placement && this.placement !== 'center') return 'drawer';
    if (this.size === 'fullscreen') return 'fullscreen';
    if (!this.belowSm.matches) return 'center';
    const mode = this.mobile || 'auto';
    if (mode === 'auto') return this.size === 'sm' || this.variant === 'alert' ? 'sheet' : 'center';
    return mode;
  }

  /** Light-DOM focusables in visual order: body first, then footer. */
  private contentFocusables(): HTMLElement[] {
    const all = composedFocusables(this.children).filter((e) => !composedClosest(e, '[slot="heading"]'));
    const inFooter = (e: Element) => !!composedClosest(e, '[slot="footer"]');
    const inHeader = (e: Element) => !!composedClosest(e, '[slot="header-actions"]');
    return [...all.filter(inHeader), ...all.filter((e) => !inFooter(e) && !inHeader(e)), ...all.filter(inFooter)];
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open && !this.invoker) this.invoker = deepActive();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (!changed.has('open')) return;
    const dialog = this.dialogEl;
    if (!dialog) return;
    if (this.open) {
      this.forcedSent = false;
      if (!dialog.open) dialog.showModal();
      this.lockScroll(true);
      this.focusInitial();
    } else if (changed.get('open') === true) {
      const hadFocus = composedContains(this, deepActive());
      if (dialog.open) {
        this.closingFromProperty = true;
        dialog.close();
        this.closingFromProperty = false;
      }
      this.lockScroll(false);
      this.restoreFocus(hadFocus || deepActive() === document.body || deepActive() === null);
    }
  }

  private lockScroll(lock: boolean) {
    const root = document.documentElement;
    if (lock) {
      this.previousOverflow = root.style.overflow;
      root.style.overflow = 'hidden';
    } else root.style.overflow = this.previousOverflow;
  }

  private focusInitial() {
    const pick =
      (this.initialFocus && this.querySelector<HTMLElement>(this.initialFocus)) ||
      this.querySelector<HTMLElement>('[autofocus]') ||
      (this.variant === 'alert'
        ? Array.from(
            this.querySelectorAll<HTMLElement>(`[slot="footer"]:is(${FOCUSABLE}), [slot="footer"] :is(${FOCUSABLE})`),
          ).find((b) => b.getAttribute('data-variant') !== 'danger' && b.getAttribute('variant') !== 'danger')
        : null) ||
      this.contentFocusables().find((e) => !composedClosest(e, '[slot="footer"]')) ||
      this.renderRoot.querySelector<HTMLElement>('[part~="heading"]');
    pick?.focus();
  }

  private restoreFocus(allowed: boolean) {
    const rf = typeof this.returnFocus === 'string' ? document.querySelector(this.returnFocus) : this.returnFocus;
    const target = [rf ?? null, this.invoker].find(isFocusable);
    this.invoker = null;
    if (allowed && target) target.focus();
  }

  /** Esc: the native `cancel`. Cancelable → prevent it and request; otherwise the browser closes anyway (forced). */
  private onCancel(event: Event) {
    if (event.cancelable) {
      event.preventDefault();
      this.overlay.requestClose('escape');
    } else {
      this.forcedSent = true;
      this.overlay.requestClose('escape', { forced: true });
    }
  }

  /** Native close not caused by the property (forced): report it, restore focus, wait for the owner's `open = false`. */
  private onNativeClose() {
    if (this.closingFromProperty || !this.open) return;
    if (!this.forcedSent) this.overlay.requestClose('escape', { forced: true });
    this.forcedSent = true;
    this.lockScroll(false);
    this.restoreFocus(true);
  }

  private onDialogClick(event: MouseEvent) {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (inside || this.noBackdropClose || this.variant === 'alert') return;
    this.overlay.requestClose('backdrop');
  }

  private onSubmit = (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement;
    if (
      form.getAttribute('method')?.toLowerCase() !== 'dialog' &&
      event.submitter?.getAttribute('formmethod') !== 'dialog'
    )
      return;
    event.preventDefault();
    const value = (event.submitter as HTMLButtonElement | null)?.value ?? '';
    this.returnValue = value;
    this.overlay.requestClose('form', { returnValue: value });
  };

  /** Focus cycle inside the dialog (the top layer makes the rest inert; this keeps Tab inside it). */
  private onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.isComposing) {
      // Handled here so the browser never gets to its own (possibly non-cancelable) `cancel`.
      event.preventDefault();
      event.stopPropagation();
      this.overlay.requestClose('escape');
      return;
    }
    if (event.key !== 'Tab') return;
    const close = this.renderRoot.querySelector<HTMLElement>('[part~="close-button"]');
    const items = [
      ...this.contentFocusables().filter((e) => !composedClosest(e, '[slot="footer"]')),
      ...this.contentFocusables().filter((e) => !!composedClosest(e, '[slot="footer"]')),
    ];
    const ordered = [...(close ? [close] : []), ...items].filter(isFocusable);
    if (!ordered.length) return;
    const i = ordered.indexOf(deepActive() as HTMLElement);
    const next = event.shiftKey ? (i <= 0 ? ordered.length - 1 : i - 1) : i >= ordered.length - 1 ? 0 : i + 1;
    event.preventDefault();
    ordered[next]!.focus();
  }

  private onTouchStart(event: TouchEvent) {
    if (this.layout !== 'sheet') return;
    const t = event.touches[0];
    const body = this.renderRoot.querySelector('[part~="body"]');
    if (!t || (body && event.composedPath().includes(body) && body.scrollTop > 0)) return;
    this.swipeStartY = t.clientY;
  }
  private onTouchEnd(event: TouchEvent) {
    const start = this.swipeStartY;
    this.swipeStartY = null;
    const t = event.changedTouches[0];
    if (start !== null && t && t.clientY - start > SWIPE_CLOSE_PX) this.overlay.requestClose('swipe');
  }

  override render() {
    const layout = this.layout;
    const level = Math.min(6, Math.max(1, this.headingLevel || 2));
    return html`<dialog
      part="dialog panel"
      class="dialog prism-glass"
      data-layout=${layout}
      role=${this.variant === 'alert' ? 'alertdialog' : nothing}
      aria-modal="true"
      aria-labelledby=${this.ids.id('heading')}
      @cancel=${this.onCancel}
      @close=${this.onNativeClose}
      @click=${this.onDialogClick}
      @keydown=${this.onKeydown}
      @touchstart=${this.onTouchStart}
      @touchend=${this.onTouchEnd}
    >
      ${layout === 'sheet' ? html`<span part="handle" class="handle" aria-hidden="true"></span>` : nothing}
      <header part="header" class="header">
        <div
          part="heading"
          class="heading"
          id=${this.ids.id('heading')}
          role="heading"
          aria-level=${level}
          tabindex="-1"
        >
          <slot name="heading">${this.heading}</slot>
        </div>
        <slot name="header-actions"></slot> ${
          this.noCloseButton
            ? nothing
            : html`<button
                part="close-button"
                class="close focus-ring"
                type="button"
                aria-label=${this.closeLabel || this.localize.term('close')}
                @click=${() => this.overlay.requestClose('close-button')}
              >
                <prism-icon name="prism:x"></prism-icon>
              </button>`
        }
      </header>
      <div part="body" class="body"><slot></slot></div>
      <footer part="footer" class=${this.hasSlot.test('footer') ? 'footer' : 'footer empty'}>
        <slot name="footer"></slot>
      </footer>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-modal': PrismModal;
  }
}
