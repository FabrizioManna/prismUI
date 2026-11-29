import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ContextConsumer } from '@lit/context';
import { PrismElement } from '../../core/prism-element.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { prismAccordionContext, type PrismAccordionContext } from './accordion-context.js';
import '../icon/define.js';
import styles from './prism-accordion-item.css?inline';

const supportsUntilFound = typeof document !== 'undefined' && 'onbeforematch' in document.body;

/**
 * Item of a `prism-accordion`, or a standalone disclosure. `<h{n}><button aria-expanded aria-controls>` and the panel
 * live in the same shadow root. Inside an accordion its open state is derived from the accordion's `expanded` list
 * (its own `expanded` is ignored) and the trigger asks the accordion to propose a new list; standalone it is
 * controlled by its own `expanded` and emits `prism-expanded-change { expanded: boolean, previousExpanded, reason }`.
 * A closed panel is `hidden="until-found"` where supported (find-in-page reveals it and emits `reason: 'find'`; if
 * the owner does not accept, it is hidden again), plain `hidden` otherwise.
 *
 * @summary Accordion item / disclosure.
 * @slot - Panel content.
 * @slot label - Rich trigger label (instead of `label`; aliases: `summary`, `heading`).
 * @fires prism-expanded-change - Standalone only: `{ expanded, previousExpanded, reason: 'trigger' | 'find' }`.
 * @csspart header - The heading (`role="heading"`, alias `heading`).
 * @csspart trigger - The `<button>`.
 * @csspart label - Label wrapper.
 * @csspart icon - Chevron (`aria-hidden`).
 * @csspart panel - The panel (`role="region"` with ≤ 6 items).
 * @csspart content - Padding wrapper inside the panel.
 */
export class PrismAccordionItem extends PrismElement {
  static override tagName = 'prism-accordion-item';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];
  static override shadowRootOptions: ShadowRootInit = { mode: 'open', delegatesFocus: true };

  @property({ reflect: true }) name = '';
  @property() label = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Overrides the accordion's level (2–6). */
  @property({ type: Number, attribute: 'heading-level' }) headingLevel?: number;
  /** Controlled, standalone only (inside an accordion the state comes from its list). */
  @property({ type: Boolean, reflect: true }) expanded = false;

  @state() private group?: PrismAccordionContext;
  private readonly ids = new IdController(this);
  private scrollOnOpen = false;

  constructor() {
    super();
    new ContextConsumer(this, {
      context: prismAccordionContext,
      subscribe: true,
      callback: (v) => (this.group = v),
    });
  }

  /** Effective state (derived inside an accordion). */
  get isExpanded(): boolean {
    return this.group ? this.group.expanded.includes(this.name) : this.expanded;
  }

  private get locked(): boolean {
    return !!this.group && this.isExpanded && !this.group.canCollapse(this.name);
  }

  private request(reason: 'trigger' | 'find') {
    if (this.disabled) return;
    if (this.group) {
      this.group.request(this.name, reason);
      return;
    }
    if (reason === 'find' && this.expanded) return;
    this.emit('prism-expanded-change', { expanded: !this.expanded, previousExpanded: this.expanded, reason });
  }

  private onTrigger() {
    if (this.locked) return;
    this.scrollOnOpen = !this.isExpanded;
    this.request('trigger');
  }

  private onBeforeMatch() {
    this.request('find');
    // Not accepted by the owner: the browser removed `hidden`; the next render puts it back.
    setTimeout(() => this.requestUpdate());
  }

  override focus(options?: FocusOptions): void {
    const t = this.renderRoot?.querySelector<HTMLElement>('[part~="trigger"]');
    if (t) t.focus(options);
    else super.focus(options);
  }

  private hiddenValue(): string | typeof nothing {
    if (this.isExpanded) return nothing;
    return supportsUntilFound ? 'until-found' : '';
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const panel = this.renderRoot.querySelector<HTMLElement>('[part~="panel"]');
    // Lit does not re-set an unchanged attribute: restore it if find-in-page removed it.
    if (panel && !this.isExpanded && !panel.hasAttribute('hidden'))
      panel.setAttribute('hidden', supportsUntilFound ? 'until-found' : '');
    if (this.scrollOnOpen && this.isExpanded) {
      this.scrollOnOpen = false;
      // After the actual open: keep the trigger in view (respects scroll-padding of a sticky navbar).
      this.renderRoot.querySelector('[part~="header"]')?.scrollIntoView?.({ block: 'nearest' });
    }
  }

  override render() {
    const g = this.group;
    const expanded = this.isExpanded;
    const level = Math.min(6, Math.max(2, this.headingLevel ?? g?.headingLevel ?? 3));
    const region = !g || g.count <= 6;
    const variant = g?.variant ?? 'separated';
    return html`<div class="base" data-variant=${variant} data-size=${g?.size ?? 'md'} ?data-open=${expanded}>
      <div part="header heading" class="header" role="heading" aria-level=${level}>
        <button
          part="trigger"
          class="trigger"
          type="button"
          id=${this.ids.id('trigger')}
          aria-expanded=${expanded ? 'true' : 'false'}
          aria-controls=${this.ids.id('panel')}
          aria-disabled=${this.disabled || this.locked ? 'true' : nothing}
          @click=${this.onTrigger}
        >
          <span part="label" class="label"
            ><slot name="label"
              ><slot name="summary"><slot name="heading">${this.label}</slot></slot></slot
            ></span
          >
          <prism-icon part="icon" class="icon" name="prism:chevron-down" aria-hidden="true"></prism-icon>
        </button>
      </div>
      <div
        part="panel"
        class="panel"
        id=${this.ids.id('panel')}
        role=${region ? 'region' : nothing}
        aria-labelledby=${region ? this.ids.id('trigger') : nothing}
        hidden=${this.hiddenValue()}
        @beforematch=${this.onBeforeMatch}
      >
        <div part="content" class="content"><slot></slot></div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-accordion-item': PrismAccordionItem;
  }
}
