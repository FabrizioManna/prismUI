import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/checkbox/define.js';
import type { PrismCheckbox } from '../../components/checkbox/prism-checkbox.js';
import type { PrismCheckboxGroup } from '../../components/checkbox/prism-checkbox-group.js';

/**
 * Controlled checkbox: a click emits `prism-change { checked }` and the owner sets `checked`.
 * In a group the group emits `prism-change { value }` with the proposed list.
 */
const meta: Meta = {
  title: 'Components/Checkbox',
  component: 'prism-checkbox',
  tags: ['autodocs'],
  args: { label: 'Subscribe to the newsletter', size: 'md', disabled: false },
  argTypes: { size: { control: 'select', options: ['sm', 'md', 'lg'] } },
  render: (a) =>
    html`<prism-checkbox
      label=${a['label']}
      size=${a['size']}
      ?disabled=${a['disabled']}
      @prism-change=${(e: CustomEvent<{ checked: boolean }>) =>
        ((e.currentTarget as PrismCheckbox).checked = e.detail.checked)}
    ></prism-checkbox>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismCheckbox>('prism-checkbox')!;
    await expect(el.shadowRoot!.querySelector('input[type="checkbox"]')).not.toBeNull();
  },
};

/** Group with "Select all": its mixed state is derived from the group `value`. */
export const Group: Story = {
  render: () =>
    html`<prism-checkbox-group
      label="Interests"
      name="interests"
      select-all
      @prism-change=${(e: CustomEvent<{ value: string[] }>) => {
        if (e.target === e.currentTarget) (e.currentTarget as PrismCheckboxGroup).value = e.detail.value;
      }}
    >
      <prism-checkbox value="sport">Sport</prism-checkbox> <prism-checkbox value="music">Music</prism-checkbox>
      <prism-checkbox value="travel">Travel</prism-checkbox>
    </prism-checkbox-group>`,
};
