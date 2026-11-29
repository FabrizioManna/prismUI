import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/toast/define.js';
import '../../components/button/define.js';
import type { PrismToastItem, PrismToastRegion } from '../../components/toast/prism-toast-region.js';

let n = 0;
const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;
const remove = (e: CustomEvent<{ id: string }>) => {
  const region = e.currentTarget as PrismToastRegion;
  region.toasts = region.toasts.filter((t) => t.id !== e.detail.id);
};
const push = (e: Event) => {
  const region = (e.currentTarget as HTMLElement).parentElement!.querySelector<PrismToastRegion>('prism-toast-region')!;
  const variant = VARIANTS[n % 4]!;
  const item: PrismToastItem = { id: `toast-${++n}`, variant, heading: `Toast ${n}`, message: `A ${variant} message.` };
  region.toasts = [...region.toasts, item];
};

/**
 * Controlled toast region: the owner keeps the list. Timeout, close, `Esc` and swipe emit `prism-toast-dismiss`,
 * the action `prism-action`; here the owner removes the toast inline. `F6` moves focus to the first toast.
 */
const meta: Meta = {
  title: 'Components/Toast',
  component: 'prism-toast-region',
  tags: ['autodocs'],
  args: { position: 'bottom-end' },
  argTypes: {
    position: {
      control: 'select',
      options: ['top-start', 'top-center', 'top-end', 'bottom-start', 'bottom-center', 'bottom-end'],
    },
  },
  render: (a) =>
    html`<div>
      <prism-button @click=${push}>Show a toast</prism-button>
      <prism-toast-region
        position=${a['position']}
        @prism-toast-dismiss=${remove}
        @prism-action=${remove}
      ></prism-toast-region>
    </div>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const region = canvasElement.querySelector<PrismToastRegion>('prism-toast-region')!;
    await expect(region.shadowRoot!.querySelector('[role="status"]')).not.toBeNull();
  },
};

/** A single toast in the page (no timer here: it has an action). */
export const Standalone: Story = {
  render: () =>
    html`<prism-toast
      toast-id="saved"
      variant="success"
      heading="File uploaded"
      message="The document was saved."
      action-label="Undo"
    ></prism-toast>`,
};
