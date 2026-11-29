import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/card/define.js';
import '../../components/button/define.js';
import type { PrismCard } from '../../components/card/prism-card.js';

/**
 * Card. With `href` the heading is the only link, stretched over the card (`prism-navigate` is cancelable for SPA
 * routers); footer actions stay separate. `selectable` emits `prism-change { selected }`: the owner applies it.
 */
const meta: Meta = {
  title: 'Components/Card',
  component: 'prism-card',
  tags: ['autodocs'],
  args: { variant: 'glass', elevation: 2, padding: 'md', orientation: 'vertical' },
  argTypes: {
    variant: { control: 'select', options: ['glass', 'outlined', 'elevated'] },
    elevation: { control: 'select', options: [0, 1, 2, 3, 4] },
    padding: { control: 'select', options: ['none', 'sm', 'md', 'lg'] },
    orientation: { control: 'select', options: ['vertical', 'horizontal'] },
  },
  render: (a) =>
    html`<prism-card
      variant=${a['variant']}
      elevation=${a['elevation']}
      padding=${a['padding']}
      orientation=${a['orientation']}
      style="max-inline-size: 28rem"
    >
      <span slot="heading">Apartment in Trastevere</span> <span slot="subheading">Rome · 2 bedrooms</span>
      <p>Third floor, bright, close to the tram.</p>
      <prism-button slot="footer" variant="secondary">Save</prism-button>
    </prism-card>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismCard>('prism-card')!;
    await expect(el.shadowRoot!.querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('3');
  },
};

/** Link card: the whole surface activates the heading link; the footer buttons stay independent. */
export const Link: Story = {
  render: () =>
    html`<prism-card href="#details" style="max-inline-size: 28rem" @prism-navigate=${(e: Event) => e.preventDefault()}>
      <span slot="heading">Apartment in Trastevere</span>
      <p>Third floor, bright, close to the tram.</p>
      <prism-button slot="footer" variant="secondary">Save</prism-button>
    </prism-card>`,
};

/** Selectable: the owner applies `prism-change`. */
export const Selectable: Story = {
  render: () =>
    html`<prism-card
      selectable
      style="max-inline-size: 20rem"
      @prism-change=${(e: CustomEvent<{ selected: boolean }>) =>
        ((e.currentTarget as PrismCard).selected = e.detail.selected)}
    >
      <span slot="heading">Pro plan</span>
      <p>€29 per month</p>
    </prism-card>`,
};
