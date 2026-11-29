import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/badge/define.js';
import type { PrismBadge } from '../../components/badge/prism-badge.js';

/**
 * Static badge. With `removable` the "Remove {label}" button emits `prism-remove`; the owner removes the badge
 * (here the story does it) and moves the focus.
 */
const meta: Meta = {
  title: 'Components/Badge',
  component: 'prism-badge',
  tags: ['autodocs'],
  args: { variant: 'neutral', appearance: 'soft', size: 'md', pill: false, removable: false },
  argTypes: {
    variant: { control: 'select', options: ['neutral', 'primary', 'info', 'success', 'warning', 'danger'] },
    appearance: { control: 'select', options: ['soft', 'solid', 'outline'] },
    size: { control: 'select', options: ['sm', 'md'] },
  },
  render: (a) =>
    html`<prism-badge
      variant=${a['variant']}
      appearance=${a['appearance']}
      size=${a['size']}
      ?pill=${a['pill']}
      ?removable=${a['removable']}
      value="active"
      @prism-remove=${(e: Event) => (e.currentTarget as PrismBadge).remove()}
      >Active</prism-badge
    >`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismBadge>('prism-badge')!;
    await expect(el.variant).toBe('neutral');
  },
};

export const Removable: Story = { args: { removable: true, variant: 'primary', pill: true } };

/** Dot: the meaning is in `label` (screen-reader text), never in the colour alone. */
export const Dot: Story = {
  render: () => html`<prism-badge dot variant="danger" label="3 unread notifications"></prism-badge>`,
};
