import { PrismAccordion } from './prism-accordion.js';
import { PrismAccordionItem } from './prism-accordion-item.js';

// Parent first: already-parsed items upgrade after their accordion, so the context reaches them.
PrismAccordion.define();
PrismAccordionItem.define();

export * from './prism-accordion.js';
export * from './prism-accordion-item.js';
export type { PrismAccordionVariant } from './accordion-context.js';
