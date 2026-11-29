import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/dropdown/define.js';
import type { PrismDropdown } from '../../components/dropdown/prism-dropdown.js';

/**
 * Non-modal panel with free content. Controlled: the owner applies `prism-open-request` /
 * `prism-close-request` to `open`. Below `sm` it becomes a bottom sheet.
 */
const meta: Meta = {
  title: 'Components/Dropdown',
  component: 'prism-dropdown',
  tags: ['autodocs'],
  args: { mobile: 'auto', placement: 'bottom-start', closeOnSelect: false },
  argTypes: {
    mobile: { control: 'select', options: ['auto', 'popover', 'sheet'] },
    placement: { control: 'select', options: ['bottom-start', 'bottom-end', 'top-start', 'top-end'] },
  },
  render: (a) =>
    html`<prism-dropdown
      label="Filters"
      mobile=${a['mobile']}
      placement=${a['placement']}
      ?close-on-select=${a['closeOnSelect']}
      @prism-open-request=${(e: Event) => ((e.currentTarget as PrismDropdown).open = true)}
      @prism-close-request=${(e: Event) => ((e.currentTarget as PrismDropdown).open = false)}
    >
      <button slot="trigger" type="button">Filters</button> <label><input type="checkbox" /> Available only</label>
      <button type="button">Apply</button>
    </prism-dropdown>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDropdown>('prism-dropdown')!;
    await expect(el.shadowRoot!.querySelector('[part~="panel"]')?.getAttribute('popover')).toBe('manual');
  },
};
