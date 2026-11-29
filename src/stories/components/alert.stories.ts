import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/alert/define.js';
import '../../components/button/define.js';
import type { PrismAlert } from '../../components/alert/prism-alert.js';

/**
 * In-page persistent alert. Controlled: a `dismissible` alert only emits `prism-close-request`; the owner removes
 * it (here inline, with `hidden`).
 */
const meta: Meta = {
  title: 'Components/Alert',
  component: 'prism-alert',
  tags: ['autodocs'],
  args: { variant: 'info', layout: 'inline', dismissible: false, noIcon: false, heading: 'Scheduled maintenance' },
  argTypes: {
    variant: { control: 'select', options: ['info', 'success', 'warning', 'danger'] },
    layout: { control: 'select', options: ['inline', 'banner'] },
  },
  render: (a) =>
    html`<prism-alert
      variant=${a['variant']}
      layout=${a['layout']}
      heading=${a['heading']}
      ?dismissible=${a['dismissible']}
      ?no-icon=${a['noIcon']}
      @prism-close-request=${(e: Event) => ((e.currentTarget as PrismAlert).hidden = true)}
    >
      <p>The service will be unavailable on Sunday from 2:00 to 4:00.</p>
    </prism-alert>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismAlert>('prism-alert')!;
    await expect(el.shadowRoot!.querySelector('[part="message"]')).not.toBeNull();
  },
};

/** All intents: icon and screen-reader prefix per variant, not colour only. */
export const Variants: Story = {
  render: () =>
    html`<div style="display:grid;gap:12px">
      ${(['info', 'success', 'warning', 'danger'] as const).map(
        (v) =>
          html`<prism-alert variant=${v} heading=${`${v[0]!.toUpperCase()}${v.slice(1)}`}>
            <p>Message for the ${v} variant.</p>
          </prism-alert>`,
      )}
    </div>`,
};

/** Dismissible with actions; the owner hides it on `prism-close-request`. */
export const DismissibleWithActions: Story = {
  render: () =>
    html`<prism-alert
      variant="danger"
      heading="Payment failed"
      dismissible
      @prism-close-request=${(e: Event) => ((e.currentTarget as PrismAlert).hidden = true)}
    >
      <p>The card was declined. Try another payment method.</p>
      <prism-button slot="actions" size="sm">Retry</prism-button>
    </prism-alert>`,
};
