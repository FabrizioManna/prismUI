import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/radio-group/define.js';
import type { PrismRadioGroup } from '../../components/radio-group/prism-radio-group.js';

const apply = (e: CustomEvent<{ value: string }>) => ((e.currentTarget as PrismRadioGroup).value = e.detail.value);

/**
 * Controlled radio group: clicks, `Space` and the arrows emit `prism-change { value, previousValue, reason }`; the
 * owner sets `value` (here inline). The arrows move the focus and ask for the selection (APG).
 */
const meta: Meta = {
  title: 'Components/RadioGroup',
  component: 'prism-radio-group',
  tags: ['autodocs'],
  args: { orientation: 'vertical', appearance: 'default', size: 'md' },
  argTypes: {
    orientation: { control: 'select', options: ['vertical', 'horizontal'] },
    appearance: { control: 'select', options: ['default', 'card', 'button'] },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
  render: (a) =>
    html`<prism-radio-group
      label="Shipping"
      name="shipping"
      value="standard"
      orientation=${a['orientation']}
      appearance=${a['appearance']}
      size=${a['size']}
      @prism-change=${apply}
    >
      <prism-radio value="standard" label="Standard" description="3–5 days"></prism-radio>
      <prism-radio value="express" label="Express" description="1–2 days"></prism-radio>
      <prism-radio value="pickup" label="Pickup" description="Not available" disabled></prism-radio>
    </prism-radio-group>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismRadioGroup>('prism-radio-group')!;
    await expect(el.querySelector('prism-radio[value="standard"]')?.getAttribute('aria-checked')).toBe('true');
  },
};

/** Cards: the whole card is the target. */
export const Cards: Story = { args: { appearance: 'card' } };

/** Segmented control (≤ 3–4 short options), still radios for assistive technology. */
export const Buttons: Story = { args: { appearance: 'button', orientation: 'horizontal' } };
