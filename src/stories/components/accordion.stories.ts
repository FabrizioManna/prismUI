import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/accordion/define.js';
import type { PrismAccordion } from '../../components/accordion/prism-accordion.js';
import type { PrismAccordionItem } from '../../components/accordion/prism-accordion-item.js';

/** The owner applies the proposed list (the accordion never opens anything itself). */
const apply = (e: CustomEvent<{ expanded: string[] }>) =>
  ((e.currentTarget as PrismAccordion).expanded = e.detail.expanded);

const items = html`<prism-accordion-item name="shipping" label="Shipping">
    <p>Orders ship within 2 business days. See the <a href="#rates">rates</a> for your country.</p>
  </prism-accordion-item>
  <prism-accordion-item name="returns" label="Returns">
    <p>Return any item within 30 days for a full refund.</p>
  </prism-accordion-item>
  <prism-accordion-item name="payments" label="Payments">
    <p>We accept cards, bank transfers and wallets.</p>
  </prism-accordion-item>
  <prism-accordion-item name="legacy" label="Legacy plans" disabled>
    <p>No longer available.</p>
  </prism-accordion-item>`;

/**
 * Controlled accordion (APG Accordion): a trigger, or find-in-page revealing a closed panel, emits
 * `prism-expanded-change { expanded, previousExpanded, name, reason }` with the proposed list of open items
 * (without `multiple` at most one; without `collapsible` the last open one stays open). The story is the owner and
 * sets `expanded`. ↓/↑/Home/End move between triggers. A standalone `prism-accordion-item` is a disclosure
 * controlled by its own `expanded`.
 */
const meta: Meta = {
  title: 'Components/Accordion',
  component: 'prism-accordion',
  tags: ['autodocs'],
  args: { variant: 'separated', size: 'md', multiple: false, collapsible: true, headingLevel: 3 },
  argTypes: {
    variant: { control: 'select', options: ['separated', 'joined', 'flush'] },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    multiple: { control: 'boolean' },
    collapsible: { control: 'boolean' },
    headingLevel: { control: { type: 'number', min: 2, max: 6 } },
  },
  render: (a) =>
    html`<prism-accordion
      variant=${a['variant']}
      size=${a['size']}
      heading-level=${a['headingLevel']}
      ?multiple=${a['multiple']}
      ?collapsible=${a['collapsible']}
      expanded="shipping"
      @prism-expanded-change=${apply}
      >${items}</prism-accordion
    >`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismAccordion>('prism-accordion')!;
    await el.updateComplete;
    await expect(el.expanded).toEqual(['shipping']);
  },
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};
export const Joined: Story = { args: { variant: 'joined' } };
export const Flush: Story = { args: { variant: 'flush' } };
export const Multiple: Story = { args: { multiple: true } };
/** Without `collapsible` the open item cannot be closed (its trigger is `aria-disabled`). */
export const NotCollapsible: Story = { args: { collapsible: false } };

export const Standalone: Story = {
  render: () =>
    html`<prism-accordion-item
      label="Show details"
      @prism-expanded-change=${(e: CustomEvent<{ expanded: boolean }>) =>
        ((e.currentTarget as PrismAccordionItem).expanded = e.detail.expanded)}
    >
      <p>Standalone disclosure, controlled by its own <code>expanded</code>.</p>
    </prism-accordion-item>`,
  play: async ({ canvasElement }) => {
    const item = canvasElement.querySelector<PrismAccordionItem>('prism-accordion-item')!;
    await item.updateComplete;
    await expect(item.expanded).toBe(false);
  },
};
