import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/divider/define.js';

/**
 * Horizontal or vertical separator (`role="separator"`). Supports an optional label slot and a `decorative` mode.
 */
const meta: Meta = {
  title: 'Components/Divider',
  component: 'prism-divider',
  tags: ['autodocs'],
  args: { orientation: 'horizontal', align: 'center', spacing: 'md', decorative: false, label: '' },
  argTypes: {
    orientation: { control: 'select', options: ['horizontal', 'vertical'] },
    align: { control: 'select', options: ['start', 'center', 'end'] },
    spacing: { control: 'select', options: ['none', 'sm', 'md', 'lg'] },
  },
  render: (a) =>
    html`<prism-divider
      orientation=${a['orientation']}
      align=${a['align']}
      spacing=${a['spacing']}
      ?decorative=${a['decorative']}
      label=${a['label']}
    ></prism-divider>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const base = canvasElement.querySelector('prism-divider')!.shadowRoot!.querySelector('[part=base]');
    await expect(base).toHaveAttribute('role', 'separator');
  },
};

export const WithLabel: Story = {
  render: () => html`<prism-divider>OR</prism-divider>`,
};

export const Vertical: Story = {
  render: () =>
    html`<div style="display:flex;align-items:center;height:2rem">
      <span>Details</span> <prism-divider orientation="vertical" spacing="sm"></prism-divider> <span>Activity</span>
      <prism-divider orientation="vertical" spacing="sm"></prism-divider> <span>Settings</span>
    </div>`,
};
