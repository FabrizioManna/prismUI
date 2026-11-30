import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/progress/define.js';

/**
 * Determinate or indeterminate progress indicator (`role="progressbar"`). Supports `linear` and `circular`
 * variants, semantic `tone` values with >= 3:1 non-text contrast, and reduced-motion pulse for indeterminate.
 */
const meta: Meta = {
  title: 'Components/Progress',
  component: 'prism-progress',
  tags: ['autodocs'],
  args: {
    label: 'Uploading assets',
    value: 65,
    min: 0,
    max: 100,
    showValue: true,
    indeterminate: false,
    variant: 'linear',
    tone: 'primary',
    size: 'md',
  },
  argTypes: {
    variant: { control: 'select', options: ['linear', 'circular'] },
    tone: { control: 'select', options: ['primary', 'neutral', 'info', 'success', 'warning', 'danger'] },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
  render: (a) =>
    html`<div style="max-width:24rem">
      <prism-progress
        label=${a['label']}
        .value=${a['value']}
        .min=${a['min']}
        .max=${a['max']}
        ?show-value=${a['showValue']}
        ?indeterminate=${a['indeterminate']}
        variant=${a['variant']}
        tone=${a['tone']}
        size=${a['size']}
      ></prism-progress>
    </div>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const track = canvasElement.querySelector('prism-progress')!.shadowRoot!.querySelector('[part=track]');
    await expect(track).toHaveAttribute('role', 'progressbar');
    await expect(track).toHaveAttribute('aria-valuenow', '65');
  },
};

export const Indeterminate: Story = {
  args: { indeterminate: true, showValue: false, label: 'Syncing records…' },
};

export const Circular: Story = {
  args: { variant: 'circular', label: 'Storage', value: 78, tone: 'success' },
};

export const Tones: Story = {
  render: () =>
    html`<div style="display:flex;flex-direction:column;gap:0.75rem;max-width:24rem">
      <prism-progress label="Primary" value="70" tone="primary" show-value></prism-progress>
      <prism-progress label="Neutral" value="55" tone="neutral" show-value></prism-progress>
      <prism-progress label="Info" value="40" tone="info" show-value></prism-progress>
      <prism-progress label="Success" value="100" tone="success" show-value></prism-progress>
      <prism-progress label="Warning" value="82" tone="warning" show-value></prism-progress>
      <prism-progress label="Danger" value="94" tone="danger" show-value></prism-progress>
    </div>`,
};
