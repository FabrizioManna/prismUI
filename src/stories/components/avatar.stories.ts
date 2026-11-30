import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/avatar/define.js';

/**
 * User or entity avatar with automatic fallback from image to initials to a generic user icon,
 * plus `prism-avatar-group` for stacked lists with a `+N` overflow indicator.
 */
const meta: Meta = {
  title: 'Components/Avatar',
  component: 'prism-avatar',
  tags: ['autodocs'],
  args: { src: '', name: 'Ada Lovelace', initials: '', size: 'md', shape: 'circle', decorative: false },
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    shape: { control: 'select', options: ['circle', 'rounded'] },
  },
  render: (a) =>
    html`<prism-avatar
      src=${a['src']}
      name=${a['name']}
      initials=${a['initials']}
      size=${a['size']}
      shape=${a['shape']}
      ?decorative=${a['decorative']}
    ></prism-avatar>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector('prism-avatar')!;
    const initials = el.shadowRoot!.querySelector('[part=initials]');
    await expect(initials).toHaveTextContent('AL');
  },
};

export const Sizes: Story = {
  render: () =>
    html`<div style="display:flex;align-items:center;gap:0.75rem">
      <prism-avatar name="Ada Lovelace" size="xs"></prism-avatar>
      <prism-avatar name="Ada Lovelace" size="sm"></prism-avatar>
      <prism-avatar name="Ada Lovelace" size="md"></prism-avatar>
      <prism-avatar name="Ada Lovelace" size="lg"></prism-avatar>
      <prism-avatar name="Ada Lovelace" size="xl"></prism-avatar>
    </div>`,
};

export const FallbackIcon: Story = {
  args: { name: '', initials: '' },
};

export const Group: Story = {
  render: () =>
    html`<prism-avatar-group max="3" label="Engineering team">
      <prism-avatar name="Ada Lovelace"></prism-avatar> <prism-avatar name="Grace Hopper"></prism-avatar>
      <prism-avatar name="Alan Turing"></prism-avatar> <prism-avatar name="Margaret Hamilton"></prism-avatar>
      <prism-avatar name="Katherine Johnson"></prism-avatar>
    </prism-avatar-group>`,
  play: async ({ canvasElement }) => {
    const group = canvasElement.querySelector('prism-avatar-group')!;
    const overflow = group.shadowRoot!.querySelector('[part=overflow]');
    await expect(overflow).toHaveTextContent('+2');
  },
};
