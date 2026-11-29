import { createContext } from '@lit/context';

/**
 * Layout propagated by `prism-navbar` / `prism-sidebar` to their items and groups (architecture.md §6.16–6.17).
 * - `bar`: navbar inline links; groups are flyouts below their button.
 * - `panel`: navbar drawer/dropdown or sidebar drawer; groups are inline disclosures, items ≥ target size.
 * - `rail`: expanded sidebar (`collapsed` false) is `panel`-like but static; collapsed sidebar is `rail`
 *   (icons only, labels as tooltips, groups as flyouts to the inline end).
 * - `bottom`: sidebar bottom bar (icon above label).
 */
export type PrismNavLayout = 'bar' | 'panel' | 'rail' | 'bottom';

export interface PrismNavContext {
  layout: PrismNavLayout;
  /** Navbar `open-on-hover` (flyouts only, `(hover: hover)` only). */
  openOnHover: boolean;
}

export const prismNavContext = createContext<PrismNavContext>(Symbol('prism-nav'));

/** Used by items and groups outside any navbar/sidebar. */
export const DEFAULT_NAV_CONTEXT: PrismNavContext = { layout: 'panel', openOnHover: false };
