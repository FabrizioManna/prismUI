import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/tooltip/define.js';
import '../../components/button/define.js';
import type { PrismTooltip } from '../../components/tooltip/prism-tooltip.js';

const apply = (e: Event) => ((e.currentTarget as PrismTooltip).open = e.type === 'prism-open-request');

/**
 * Controlled tooltip: hover (fine pointer), focus, tap and Esc emit `prism-open-request` / `prism-close-request`;
 * the owner applies them to `open` (here inline; `PrismTooltipController` does the same for you).
 * On touch it behaves as a toggletip. `interaction="toggle"` renders its own 44px "More information" button.
 */
const meta: Meta = {
  title: 'Components/Tooltip',
  component: 'prism-tooltip',
  tags: ['autodocs'],
  args: { content: 'Saves the draft without publishing', placement: 'top', mode: 'description' },
  argTypes: {
    placement: {
      control: 'select',
      options: ['top', 'bottom', 'start', 'end', 'top-start', 'top-end', 'bottom-start', 'bottom-end'],
    },
    mode: { control: 'select', options: ['description', 'label'] },
  },
  render: (a) =>
    html`<div style="padding: 4rem; text-align: center">
      <prism-tooltip
        content=${a['content']}
        placement=${a['placement']}
        mode=${a['mode']}
        @prism-open-request=${apply}
        @prism-close-request=${apply}
      >
        <prism-button slot="trigger">Save</prism-button>
      </prism-tooltip>
    </div>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismTooltip>('prism-tooltip')!;
    await expect(el.open).toBe(false);
    await expect(el.querySelector('[slot="trigger"]')?.getAttribute('aria-describedby')).toBeTruthy();
  },
};

/** Toggletip: a click on the info button toggles the content, which is announced politely. */
export const Toggletip: Story = {
  render: () =>
    html`<div style="padding: 4rem">
      Shipping cost
      <prism-tooltip
        interaction="toggle"
        content="Free above 50 €, otherwise 4.90 €."
        @prism-open-request=${apply}
        @prism-close-request=${apply}
      ></prism-tooltip>
    </div>`,
};
