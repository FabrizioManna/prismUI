import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/switch/define.js';
import type { PrismSwitch } from '../../components/switch/prism-switch.js';

const apply = (e: CustomEvent<{ checked: boolean }>) => ((e.currentTarget as PrismSwitch).checked = e.detail.checked);

/**
 * Controlled switch: a tap on the track or the label, `Space` and `Enter` emit `prism-change { checked, reason }`;
 * the owner sets `checked` (here inline). For choices confirmed with a submit use a checkbox.
 */
const meta: Meta = {
  title: 'Components/Switch',
  component: 'prism-switch',
  tags: ['autodocs'],
  args: { size: 'md', labelPosition: 'end', disabled: false, loading: false },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    labelPosition: { control: 'select', options: ['start', 'end'] },
  },
  render: (a) =>
    html`<prism-switch
      label="Notifications"
      help-text="Receive an email for every new message."
      size=${a['size']}
      label-position=${a['labelPosition']}
      ?disabled=${a['disabled']}
      ?loading=${a['loading']}
      @prism-change=${apply}
    ></prism-switch>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismSwitch>('prism-switch')!;
    await expect(el.shadowRoot!.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('false');
  },
};

/** Pending: the owner sets `loading` while saving; activations are ignored. */
export const Loading: Story = { args: { loading: true } };

/** Mobile settings row: label first, switch at the end. */
export const LabelStart: Story = { args: { labelPosition: 'start' } };
