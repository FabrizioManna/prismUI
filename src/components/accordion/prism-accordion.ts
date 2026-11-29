import { html, unsafeCSS, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { ContextProvider } from '@lit/context';
import { PrismElement } from '../../core/prism-element.js';
import { prismAccordionContext, type PrismAccordionVariant } from './accordion-context.js';
import styles from './prism-accordion.css?inline';

const ITEM = 'prism-accordion-item';

/** `expanded` attribute: names separated by spaces. */
const namesConverter = {
  fromAttribute: (v: string | null) => (v ?? '').split(/\s+/).filter(Boolean),
  toAttribute: (v: string[]) => v.join(' '),
};

/**
 * Accordion (APG Accordion: heading + button `aria-expanded` + region), made of `prism-accordion-item`.
 * Controlled: `expanded` (names of the open items) changes only from the owner. A trigger, or the browser's
 * find-in-page revealing a closed panel (`hidden="until-found"`), emits `prism-expanded-change` with the proposed
 * list: without `multiple` at most one name; without `collapsible` the last open item does not close (its trigger is
 * `aria-disabled`). The rules are computed in the proposal, never applied. ↓/↑ (cyclic), Home and End move focus
 * between the triggers.
 *
 * @summary Accessible glass accordion.
 * @slot - `prism-accordion-item` elements.
 * @fires prism-expanded-change - `{ expanded: string[], previousExpanded: string[], name, reason: 'trigger' | 'find' }`.
 * @csspart base - Wrapper.
 * @cssprop --prism-accordion-gap - Gap between separated items.
 * @cssprop --prism-accordion-item-surface - Item / group surface (`--prism-glass-surface-solid-1`).
 * @cssprop --prism-accordion-item-radius - Radius (`--prism-radius-xl`).
 * @cssprop --prism-accordion-trigger-padding - Trigger padding.
 * @cssprop --prism-accordion-duration - Open animation (`--prism-duration-normal`).
 */
export class PrismAccordion extends PrismElement {
  static override tagName = 'prism-accordion';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Controlled: `name` of the open items. Attribute: names separated by spaces. */
  @property({ converter: namesConverter }) expanded: string[] = [];
  @property({ type: Boolean, reflect: true }) multiple = false;
  @property({ type: Boolean, reflect: true }) collapsible = false;
  /** `default` (ux-spec) is an alias of `joined`. */
  @property({ reflect: true }) variant: PrismAccordionVariant | 'default' = 'separated';
  @property({ reflect: true }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: Number, attribute: 'heading-level' }) headingLevel = 3;

  private readonly provider = new ContextProvider(this, { context: prismAccordionContext, initialValue: undefined });
  private count = 0;

  constructor() {
    super();
    this.addEventListener('keydown', this.onKeydown);
  }

  private get items(): HTMLElement[] {
    return Array.from(this.children).filter((c): c is HTMLElement => c.localName === ITEM);
  }

  private get list(): string[] {
    return Array.isArray(this.expanded) ? this.expanded : [];
  }

  private canCollapse = (name: string): boolean => {
    const list = this.list;
    return this.collapsible || !list.includes(name) || list.length > 1;
  };

  private request = (name: string, reason: 'trigger' | 'find') => {
    if (!name) return;
    const previous = this.list;
    const open = previous.includes(name);
    if (open && reason === 'find') return;
    let next: string[];
    if (open) {
      if (!this.canCollapse(name)) return;
      next = previous.filter((n) => n !== name);
    } else next = this.multiple ? [...previous, name] : [name];
    this.emit('prism-expanded-change', { expanded: next, previousExpanded: [...previous], name, reason });
  };

  /** Triggers in DOM order (focusable ones: disabled items stay reachable, as in APG). */
  private triggers(): HTMLElement[] {
    return this.items
      .map((i) => i.shadowRoot?.querySelector<HTMLElement>('[part~="trigger"]'))
      .filter((t): t is HTMLElement => !!t);
  }

  private onKeydown = (event: KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || event.altKey || event.ctrlKey) return;
    const path = event.composedPath();
    const triggers = this.triggers();
    const i = triggers.findIndex((t) => path.includes(t));
    // Only on our own triggers (not inside panels, nor nested accordions' triggers).
    if (i < 0 || path.indexOf(triggers[i]!) > path.indexOf(this)) return;
    event.preventDefault();
    const n = triggers.length;
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? n - 1
          : event.key === 'ArrowDown'
            ? (i + 1) % n
            : (i - 1 + n) % n;
    triggers[next]!.focus();
  };

  private onSlotChange() {
    const count = this.items.length;
    if (count !== this.count) {
      this.count = count;
      this.requestUpdate();
    }
  }

  protected override willUpdate(_changed: PropertyValues<this>): void {
    if (!this.hasUpdated) this.count = this.items.length;
    this.provider.setValue({
      expanded: [...this.list],
      headingLevel: Math.min(6, Math.max(2, this.headingLevel || 3)),
      variant: this.variant === 'default' ? 'joined' : this.variant,
      size: this.size,
      count: this.count,
      canCollapse: this.canCollapse,
      request: this.request,
    });
  }

  override render() {
    const variant = this.variant === 'default' ? 'joined' : this.variant;
    return html`<div part="base" class="base" data-variant=${variant}>
      <slot @slotchange=${this.onSlotChange}></slot>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-accordion': PrismAccordion;
  }
}
