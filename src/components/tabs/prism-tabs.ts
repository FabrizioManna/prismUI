import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { MediaQueryController } from '../../core/controllers/media-query-controller.js';
import type { PrismChangeReason } from '../../core/events.js';
import type { PrismSize } from '../../core/types.js';
import type { PrismTab } from './prism-tab.js';
import type { PrismTabPanel } from './prism-tab-panel.js';
import '../select/define.js';
import styles from './prism-tabs.css?inline';

const BELOW_SM = '(max-width: 639.98px)';

/**
 * Tabs (APG Tabs). Controlled: a click, the arrows (`activation="auto"`) or `Enter`/`Space` (`"manual"`) only emit
 * `prism-change { value, previousValue, reason }` (not cancelable); `aria-selected` and the visible panel change
 * when the owner sets `value`. `Delete` or the close button of a `closable` tab emit `prism-remove { name }`; when
 * the owner removes the focused tab, focus moves to the adjacent one.
 *
 * Mobile first: the tablist scrolls horizontally (the active tab is kept in view); with `mobile="select"` below
 * `sm` the tabs become a `prism-select` that emits the same `prism-change`.
 *
 * Nav mode (`nav`): the tabs are links (`href`) inside a `<nav aria-label>`, not the APG Tabs pattern: no
 * `tablist`/`tab`, no panels (default slot not rendered), every link is a Tab stop. The current link has
 * `aria-current="page"`, which follows `value` only (empty or invalid → no current link). Activating a link emits
 * `prism-navigate { href, originalEvent, index }` (cancelable: an SPA router calls `preventDefault()` and then sets
 * `value`); no `prism-change`. With `mobile="select"` below `sm` choosing an option emits the same
 * `prism-navigate` and, if not cancelled, navigates to its `href`.
 *
 * @summary Accessible glass tabs.
 * @slot nav - `prism-tab` elements (children `prism-tab` are assigned automatically).
 * @slot - `prism-tab-panel` elements.
 * @fires prism-change - Proposed tab: `{ value, previousValue, reason: 'click' | 'keyboard' | 'select' }`.
 * @fires prism-remove - Close of a closable tab: `{ name }`.
 * @fires prism-navigate - Nav mode: a link was activated, `{ href, originalEvent, index }` (cancelable).
 * @csspart tablist - The `role="tablist"` container (the `<nav>` in nav mode).
 * @csspart select - The `prism-select` (mobile="select" below sm).
 * @cssprop --prism-tabs-indicator-color - Selected indicator colour.
 * @cssprop --prism-tabs-indicator-height - Selected indicator thickness.
 * @cssprop --prism-tabs-gap - Gap between tabs.
 */
export class PrismTabs extends PrismElement {
  static override tagName = 'prism-tabs';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled state: `name` of the selected tab (empty or invalid → the first enabled tab is shown). */
  @property({ reflect: true }) value = '';
  @property() activation: 'auto' | 'manual' = 'auto';
  @property({ reflect: true }) orientation: 'horizontal' | 'vertical' = 'horizontal';
  @property({ reflect: true }) variant: 'line' | 'pill' | 'segmented' = 'line';
  @property({ reflect: true }) size: PrismSize = 'md';
  @property() label = '';
  @property() mobile: 'scroll' | 'select' = 'scroll';
  /** Navigation mode: tabs are links with `aria-current="page"` (no tablist, no panels). */
  @property({ type: Boolean, reflect: true }) nav = false;

  private readonly ids = new IdController(this);
  private readonly belowSm = new MediaQueryController(this, BELOW_SM);
  private lastFocused: { tab: PrismTab; index: number } | null = null;

  constructor() {
    super();
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('click', this.onClick);
    this.addEventListener('focusin', this.onFocusIn);
    this.addEventListener('prism-tab-close-click', (e) => {
      e.stopPropagation();
      this.requestRemove(e.target as PrismTab);
    });
  }

  get tabs(): PrismTab[] {
    return Array.from(this.querySelectorAll<PrismTab>(':scope > prism-tab'));
  }
  get panels(): PrismTabPanel[] {
    return Array.from(this.querySelectorAll<PrismTabPanel>(':scope > prism-tab-panel'));
  }
  /** Effective selected name (derived when `value` is empty or invalid). */
  private get current(): string {
    const tabs = this.tabs;
    if (tabs.some((t) => t.name === this.value)) return this.value;
    if (this.nav) return '';
    return tabs.find((t) => !t.disabled)?.name ?? '';
  }
  private get useSelect(): boolean {
    return this.mobile === 'select' && this.belowSm.matches;
  }

  private propose(name: string, reason: PrismChangeReason) {
    const previousValue = this.current;
    if (!name || name === previousValue) return;
    this.emit('prism-change', { value: name, previousValue, reason });
  }

  private requestRemove(tab: PrismTab) {
    if (!tab.closable || tab.disabled) return;
    this.emit('prism-remove', { name: tab.name });
  }

  private tabFrom(e: Event): PrismTab | undefined {
    return e
      .composedPath()
      .find((n): n is PrismTab => n instanceof HTMLElement && n.localName === 'prism-tab' && n.parentElement === this);
  }

  private onFocusIn = (e: FocusEvent) => {
    const tab = this.tabFrom(e);
    if (tab) this.lastFocused = { tab, index: this.tabs.indexOf(tab) };
  };

  private navigate(tab: PrismTab, originalEvent?: Event): boolean {
    return this.emit('prism-navigate', { href: tab.href, originalEvent, index: this.tabs.indexOf(tab) });
  }

  private onClick = (e: MouseEvent) => {
    const tab = this.tabFrom(e);
    if (this.nav) {
      if (!tab || tab.disabled || !tab.href || e.defaultPrevented) return;
      // Modified clicks (new tab/window) are left to the browser.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!this.navigate(tab, e)) e.preventDefault();
      return;
    }
    if (!tab || tab.disabled) return;
    this.propose(tab.name, 'click');
  };

  private onKeydown = (e: KeyboardEvent) => {
    const tab = this.tabFrom(e);
    if (!tab || this.nav) return;
    const tabs = this.tabs;
    const enabled = tabs.filter((t) => !t.disabled);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const vertical = this.orientation === 'vertical';
    const next = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
    const prev = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
    let target: PrismTab | undefined;
    const i = enabled.indexOf(tab);
    if (e.key === next) target = enabled[(i + 1) % enabled.length];
    else if (e.key === prev) target = enabled[(i - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') target = enabled[0];
    else if (e.key === 'End') target = enabled[enabled.length - 1];
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!tab.disabled) this.propose(tab.name, 'keyboard');
      return;
    } else if (e.key === 'Delete') {
      e.preventDefault();
      this.requestRemove(tab);
      return;
    } else return;
    e.preventDefault();
    if (!target) return;
    this.focusTab(target);
    if (this.activation === 'auto') this.propose(target.name, 'keyboard');
  };

  private focusTab(tab: PrismTab) {
    for (const t of this.tabs) t.tabIndex = t === tab ? 0 : -1;
    tab.focus();
    this.scrollToTab(tab);
  }

  private scrollToTab(tab: PrismTab | undefined) {
    const list = this.renderRoot?.querySelector<HTMLElement>('[part~="tablist"]');
    if (!list || !tab) return;
    const lr = list.getBoundingClientRect();
    const ar = tab.getBoundingClientRect();
    if (this.orientation === 'vertical') return;
    if (ar.left < lr.left) list.scrollLeft -= lr.left - ar.left;
    else if (ar.right > lr.right) list.scrollLeft += ar.right - lr.right;
  }

  private onNavSlotChange = () => {
    this.requestUpdate();
    // The owner removed the focused tab: move focus to the adjacent one.
    const last = this.lastFocused;
    if (last && !last.tab.isConnected) {
      this.lastFocused = null;
      const active = document.activeElement;
      if (!active || active === document.body) {
        const enabled = this.tabs.filter((t) => !t.disabled);
        const tabs = this.tabs;
        const near = tabs[Math.min(last.index, tabs.length - 1)];
        const target = near && !near.disabled ? near : enabled[0];
        if (target) this.focusTab(target);
      }
    }
  };

  private onDefaultSlotChange = () => {
    // Tabs given as plain children go to the nav slot (inside the tablist).
    for (const t of this.tabs) if (!t.slot) t.slot = 'nav';
    this.requestUpdate();
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const current = this.current;
    const tabs = this.tabs;
    const panels = this.panels;
    const focused = tabs.find((t) => t.matches(':focus'));
    if (this.nav) {
      for (const t of tabs) {
        if (!t.slot) t.slot = 'nav';
        t.nav = true;
        t.selected = t.name === current;
        t.removeAttribute('tabindex');
        t.removeAttribute('aria-controls');
      }
      return;
    }
    for (const t of tabs) {
      if (!t.slot) t.slot = 'nav';
      if (!t.id) t.id = this.ids.id(`tab-${t.name}`);
      t.nav = false;
      t.selected = t.name === current;
      if (!focused) t.tabIndex = t.selected ? 0 : -1;
      const p = panels.find((x) => x.name === t.name);
      if (p) {
        if (!p.id) p.id = this.ids.id(`panel-${t.name}`);
        t.setAttribute('aria-controls', p.id);
        p.setAttribute('aria-labelledby', t.id);
      }
    }
    for (const p of panels) {
      const show = p.name === current;
      p.hidden = !show;
      p.tabIndex = show ? 0 : -1;
    }
    if (changed.has('value')) {
      const sel = tabs.find((t) => t.selected);
      void Promise.all(tabs.map((t) => t.updateComplete)).then(() => this.scrollToTab(sel));
    }
  }

  private onSelectChange = (e: CustomEvent<{ value: string | string[] }>) => {
    e.stopPropagation();
    const v = e.detail.value;
    const name = Array.isArray(v) ? (v[0] ?? '') : v;
    if (this.nav) {
      const tab = this.tabs.find((t) => t.name === name);
      if (tab?.href && name !== this.current && this.navigate(tab, e)) window.location.assign(tab.href);
      return;
    }
    this.propose(name, 'select');
  };

  override render() {
    const select = this.useSelect;
    return html`${
        select
          ? html`<prism-select
              part="select"
              class="select"
              label=${this.label}
              .value=${this.current}
              @prism-change=${this.onSelectChange}
              @prism-open-request=${(e: Event) => {
                e.stopPropagation();
                (e.target as HTMLElement & { open: boolean }).open = true;
              }}
              @prism-close-request=${(e: Event) => {
                e.stopPropagation();
                (e.target as HTMLElement & { open: boolean }).open = false;
              }}
            >
              ${this.tabs.map(
                (t) => html`<prism-option value=${t.name} ?disabled=${t.disabled}>${t.labelText}</prism-option>`,
              )}
            </prism-select>`
          : ''
      }
      ${
        this.nav
          ? html`<nav part="tablist" class="tablist" aria-label=${this.label || nothing} ?hidden=${select}>
              <slot name="nav" @slotchange=${this.onNavSlotChange}></slot>
            </nav>`
          : html`<div
              part="tablist"
              class="tablist"
              role="tablist"
              aria-label=${this.label}
              aria-orientation=${this.orientation}
              ?hidden=${select}
            >
              <slot name="nav" @slotchange=${this.onNavSlotChange}></slot>
            </div>`
      } <slot ?hidden=${this.nav} @slotchange=${this.onDefaultSlotChange}></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-tabs': PrismTabs;
  }
}
