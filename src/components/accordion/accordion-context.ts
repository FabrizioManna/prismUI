import { createContext } from '@lit/context';

export type PrismAccordionVariant = 'separated' | 'joined' | 'flush';

/** What `prism-accordion` shares with its items. */
export interface PrismAccordionContext {
  expanded: readonly string[];
  headingLevel: number;
  variant: PrismAccordionVariant;
  size: 'sm' | 'md' | 'lg';
  /** Items in the group: panels are named regions only with ≤ 6 (APG). */
  count: number;
  /** The item can be collapsed (false for the last open one without `collapsible`). */
  canCollapse: (name: string) => boolean;
  /** Asks the accordion to emit its proposed list. */
  request: (name: string, reason: 'trigger' | 'find') => void;
}

export const prismAccordionContext = createContext<PrismAccordionContext | undefined>(Symbol('prism-accordion'));
