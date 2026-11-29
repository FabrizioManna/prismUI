import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/modal/define.js';
import '../../components/button/define.js';
import type { PrismModal } from '../../components/modal/prism-modal.js';

const toggle = (e: Event, open: boolean) => {
  const modal = (e.currentTarget as HTMLElement).closest('div')!.querySelector<PrismModal>('prism-modal')!;
  modal.open = open;
};

/**
 * Controlled modal: the app opens it by setting `open`; every close request (`prism-close-request`)
 * is applied by the owner. `placement` other than `center` turns it into a drawer.
 */
const meta: Meta = {
  title: 'Components/Modal',
  component: 'prism-modal',
  tags: ['autodocs'],
  args: { heading: 'Edit profile', size: 'md', variant: 'default', placement: 'center', mobile: 'auto' },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg', 'fullscreen'] },
    variant: { control: 'select', options: ['default', 'alert'] },
    placement: { control: 'select', options: ['center', 'start', 'end', 'top', 'bottom'] },
    mobile: { control: 'select', options: ['auto', 'fullscreen', 'sheet'] },
  },
  render: (a) =>
    html`<div>
      <prism-button @click=${(e: Event) => toggle(e, true)}>Open</prism-button>
      <prism-modal
        heading=${a['heading']}
        size=${a['size']}
        variant=${a['variant']}
        placement=${a['placement']}
        mobile=${a['mobile']}
        @prism-close-request=${(e: Event) => ((e.currentTarget as PrismModal).open = false)}
      >
        <p>Update your details.</p>
        <input aria-label="Name" />
        <prism-button
          slot="footer"
          variant="secondary"
          @click=${(e: Event) => (e.currentTarget as HTMLElement).closest('prism-modal')!.requestClose()}
          >Cancel</prism-button
        >
        <prism-button slot="footer">Save</prism-button>
      </prism-modal>
    </div>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismModal>('prism-modal')!;
    await expect(el.shadowRoot!.querySelector('dialog')?.open).toBe(false);
  },
};

/** Drawer: same component and events, anchored to the inline end. */
export const Drawer: Story = { args: { placement: 'end', heading: 'Filters' } };
