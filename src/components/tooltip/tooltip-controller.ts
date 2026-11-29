import type { PrismTooltip } from './prism-tooltip.js';

/**
 * Optional helper for the controlled `prism-tooltip` (ux-spec §4.2): listens to its requests and applies them
 * to `open`, unless a listener called `preventDefault()`. The logic stays outside the component.
 *
 * ```ts
 * const ctrl = new PrismTooltipController(tooltip);
 * // later: ctrl.disconnect();
 * ```
 */
export class PrismTooltipController {
  constructor(private readonly tooltip: PrismTooltip) {
    tooltip.addEventListener('prism-open-request', this.onRequest);
    tooltip.addEventListener('prism-close-request', this.onRequest);
  }

  private onRequest = (e: Event) => {
    const open = e.type === 'prism-open-request';
    // Decide after every listener of the same dispatch has run, so a later preventDefault() still counts.
    queueMicrotask(() => {
      if (!e.defaultPrevented) this.tooltip.open = open;
    });
  };

  /** Stops applying requests. */
  disconnect(): void {
    this.tooltip.removeEventListener('prism-open-request', this.onRequest);
    this.tooltip.removeEventListener('prism-close-request', this.onRequest);
  }
}
