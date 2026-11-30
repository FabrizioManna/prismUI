import { html, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { PrismElement } from '../../core/prism-element.js';
import styles from './prism-avatar.css?inline';

export type PrismAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type PrismAvatarShape = 'circle' | 'rounded';

/** Derives up to two uppercase initials from a display name. */
export function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Displays a user or entity avatar with automatic fallback from image to initials to a generic user icon.
 *
 * - Set `name` for the accessible label and automatic initials derivation (overridable via `initials`).
 * - Set `decorative` when the person's name is already adjacent visible text to avoid duplicate announcements.
 * - Emits `prism-load` or `prism-error` with `{ src }` when the image finishes loading or fails.
 *
 * @summary User or entity avatar with image, initials, and icon fallback.
 * @slot fallback - Custom fallback icon rendered when no image or initials are available.
 * @fires prism-load - Image loaded successfully: `{ src }`.
 * @fires prism-error - Image failed to load: `{ src }`.
 * @csspart base - Avatar container.
 * @csspart image - Rendered `<img>` element.
 * @csspart initials - Initials text wrapper.
 * @csspart fallback - Fallback icon wrapper.
 * @cssprop --prism-avatar-size - Width and height (overrides `size`).
 * @cssprop --prism-avatar-bg - Background fill when showing initials or fallback icon.
 * @cssprop --prism-avatar-color - Text and icon colour.
 * @cssprop --prism-avatar-border-color - Border colour.
 * @cssprop --prism-avatar-radius - Border radius (overrides `shape`).
 */
export class PrismAvatar extends PrismElement {
  static override tagName = 'prism-avatar';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Image URL. Falls back to initials then icon if empty or failed to load. */
  @property() src = '';
  /** Display name used as the accessible label and for deriving initials when `initials` is absent. */
  @property() name = '';
  /** Explicit initials override (derived from `name` when omitted). */
  @property() initials = '';
  /** Avatar size. */
  @property({ reflect: true }) size: PrismAvatarSize = 'md';
  /** Avatar shape. */
  @property({ reflect: true }) shape: PrismAvatarShape = 'circle';
  /** Hides the avatar from assistive technology (use when the name is already visible nearby). */
  @property({ type: Boolean, reflect: true }) decorative = false;
  /** Native image loading strategy. */
  @property() loading: 'eager' | 'lazy' = 'eager';

  @state() private imageFailed = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('src')) {
      this.imageFailed = false;
    }
  }

  private get resolvedInitials(): string {
    const explicit = this.initials.trim();
    if (explicit) return explicit.slice(0, 3).toUpperCase();
    return deriveInitials(this.name);
  }

  private onImageLoad = () => {
    this.emit('prism-load', { src: this.src });
  };

  private onImageError = () => {
    this.imageFailed = true;
    this.emit('prism-error', { src: this.src });
  };

  override render() {
    const showImage = Boolean(this.src.trim()) && !this.imageFailed;
    const initials = this.resolvedInitials;
    const accessibleLabel = this.name.trim() || initials;
    const isHidden = this.decorative || !accessibleLabel;

    return html`<span
      part="base"
      class="base"
      role=${isHidden ? nothing : 'img'}
      aria-label=${isHidden ? nothing : accessibleLabel}
      aria-hidden=${isHidden ? 'true' : nothing}
    >
      ${
        showImage
          ? html`<img
              part="image"
              class="image"
              src=${this.src}
              alt=""
              loading=${this.loading}
              @load=${this.onImageLoad}
              @error=${this.onImageError}
            />`
          : initials
            ? html`<span part="initials" class="initials" aria-hidden="true">${initials}</span>`
            : html`<span part="fallback" class="fallback" aria-hidden="true">
                <slot name="fallback">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" focusable="false">
                    <circle cx="12" cy="8" r="4"></circle>
                    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"></path>
                  </svg>
                </slot>
              </span>`
      }
    </span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-avatar': PrismAvatar;
  }
}
