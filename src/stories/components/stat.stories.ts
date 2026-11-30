import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/stat/define.js';

/**
 * KPI metric display with localized `Intl.NumberFormat` formatting, delta text, and accessible trend indicators
 * (icon + visually hidden text, never colour alone).
 */
const meta: Meta = {
  title: 'Components/Stat',
  component: 'prism-stat',
  tags: ['autodocs'],
  args: {
    label: 'Monthly revenue',
    value: 48250,
    delta: '+8.4%',
    trend: 'up',
    invertTrend: false,
    description: 'Compared to last 30 days',
  },
  argTypes: {
    trend: { control: 'select', options: ['', 'up', 'down', 'flat'] },
  },
  render: (a) =>
    html`<div style="max-width:20rem">
      <prism-stat
        label=${a['label']}
        .value=${a['value']}
        .formatOptions=${{ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }}
        delta=${a['delta']}
        trend=${a['trend']}
        ?invert-trend=${a['invertTrend']}
        description=${a['description']}
      ></prism-stat>
    </div>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const stat = canvasElement.querySelector('prism-stat')!;
    const sr = stat.shadowRoot!.querySelector('[part=delta] .sr-only');
    await expect(sr).toHaveTextContent('Up');
  },
};

export const InvertedTrend: Story = {
  args: {
    label: 'Error rate',
    value: '0.32%',
    delta: '-0.18%',
    trend: 'down',
    invertTrend: true,
    description: 'Lower is better',
  },
  render: (a) =>
    html`<div style="max-width:20rem">
      <prism-stat
        label=${a['label']}
        value=${a['value']}
        delta=${a['delta']}
        trend=${a['trend']}
        ?invert-trend=${a['invertTrend']}
        description=${a['description']}
      ></prism-stat>
    </div>`,
};

export const FlatTrend: Story = {
  args: {
    label: 'Availability',
    value: '99.98%',
    delta: '0.00%',
    trend: 'flat',
    description: 'Last 90 days',
  },
  render: (a) =>
    html`<div style="max-width:20rem">
      <prism-stat
        label=${a['label']}
        value=${a['value']}
        delta=${a['delta']}
        trend=${a['trend']}
        description=${a['description']}
      ></prism-stat>
    </div>`,
};
