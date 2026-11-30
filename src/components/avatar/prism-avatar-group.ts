import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { formatString } from '../../core/i18n/i18n.js';
import type { PrismAvatarSize } from './prism-avatar.js';
import styles from './prism-avatar-group.css?inline';

export interface PrismAvatarGroupStrings {
  groupLabel: string;
  overflowLabel: string;
}

const DEFAULT_STRINGS: Record<string, PrismAvatarGroupStrings> = {
  en: {
    groupLabel: 'Avatar group',
    overflowLabel: '{count} more',
  },
  it: {
    groupLabel: 'Gruppo di avatar',
    overflowLabel: 'Altri {count}',
  },
};

/**
 * Displays a stacked row of `<prism-avatar>` elements with an optional `max` limit and `+N` overflow indicator.
 *
 * - Provide `label` to give the group an accessible name (defaults to localized "Avatar group").
 * - When `max` is set and more avatars are slotted, excess items are hidden and a `+N` counter is shown.
 *
 * @summary Stacked avatar group with overflow counter.
 * @slot - `<prism-avatar>` elements to stack.
 * @csspart base - Group container (`role="group"`).
 * @csspart overflow - Overflow `+N` indicator.
 * @cssprop --prism-avatar-group-overlap - Negative inline-start margin between stacked avatars.
 * @cssprop --prism-avatar-group-ring-color - Separation ring colour around each avatar.
 * @cssprop --prism-avatar-group-ring-width - Separation ring width.
 */
export class PrismAvatarGroup extends PrismElement {
  static override tagName = 'prism-avatar-group';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Maximum number of visible avatars before showing the `+N` overflow indicator. */
  @property({ type: Number }) max: number | undefined;
  /** Size applied to the group and overflow indicator. */
  @property({ reflect: true }) size: PrismAvatarSize = 'md';
  /** Accessible group label (defaults to localized "Avatar group"). */
  @property() label = '';
  /** Component-level localized string overrides. */
  @property({ attribute: false }) strings: Partial<PrismAvatarGroupStrings> = {};

  private readonly localize = new LocalizeController(this);
  @state() private overflowCount = 0;
  private readonly managedHidden = new WeakSet<HTMLElement>();

  private getString(key: keyof PrismAvatarGroupStrings, values?: Record<string, string | number>): string {
    const lang = this.localize.lang.toLowerCase().split('-')[0] ?? 'en';
    const defaults = DEFAULT_STRINGS[lang] ?? DEFAULT_STRINGS['en']!;
    const template = this.strings[key] ?? defaults[key];
    return formatString(template, values, this.localize.lang);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('max')) {
      this.syncOverflow();
    }
  }

  private onSlotChange = () => {
    this.syncOverflow();
  };

  private syncOverflow(): void {
    const slot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot');
    const items = (slot?.assignedElements({ flatten: true }) ?? []).filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );

    const limit = this.max !== undefined && !Number.isNaN(this.max) && this.max >= 0 ? Math.floor(this.max) : undefined;

    let hiddenCount = 0;
    items.forEach((item, index) => {
      if (limit !== undefined && index >= limit) {
        if (!item.hidden) {
          item.hidden = true;
          this.managedHidden.add(item);
        } else if (this.managedHidden.has(item)) {
          item.hidden = true;
        }
        hiddenCount++;
      } else if (this.managedHidden.has(item)) {
        item.hidden = false;
        this.managedHidden.delete(item);
      }
    });

    if (this.overflowCount !== hiddenCount) {
      this.overflowCount = hiddenCount;
    }
  }

  override render() {
    const groupLabel = this.label.trim() || this.getString('groupLabel');
    const overflowLabel = this.getString('overflowLabel', { count: this.overflowCount });

    return html`<div part="base" class="base" role="group" aria-label=${groupLabel}>
      <slot @slotchange=${this.onSlotChange}></slot> ${
        this.overflowCount > 0
          ? html`<span part="overflow" class="overflow" role="img" aria-label=${overflowLabel}
              >+${this.overflowCount}</span
            >`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-avatar-group': PrismAvatarGroup;
  }
}
