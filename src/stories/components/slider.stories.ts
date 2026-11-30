import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/slider/define.js';
import type { PrismSlider, PrismSliderMark, PrismSliderValue } from '../../components/slider/prism-slider.js';

const applyValue = (e: CustomEvent<{ value: PrismSliderValue }>) => {
  (e.currentTarget as PrismSlider).value = e.detail.value;
};

/**
 * Controlled single-value or range slider. Dragging emits `prism-input` (and native `input`),
 * releasing or keyboard stepping emits `prism-change { value, previousValue, reason }`;
 * the owner updates `value` (here inline).
 */
const meta: Meta = {
  title: 'Components/Slider',
  component: 'prism-slider',
  tags: ['autodocs'],
  args: {
    label: 'Volume',
    value: 50,
    min: 0,
    max: 100,
    step: 1,
    size: 'md',
    orientation: 'horizontal',
    showValue: true,
    disabled: false,
    readonly: false,
    invalid: false,
    helpText: 'Use arrow keys or drag the thumb to adjust.',
    errorText: '',
  },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    orientation: { control: 'select', options: ['horizontal', 'vertical'] },
  },
  render: (a) =>
    html`<prism-slider
      label=${a['label']}
      .value=${a['value'] as PrismSliderValue}
      min=${a['min']}
      max=${a['max']}
      step=${a['step']}
      size=${a['size']}
      orientation=${a['orientation']}
      help-text=${a['helpText']}
      error-text=${a['errorText']}
      ?show-value=${a['showValue']}
      ?disabled=${a['disabled']}
      ?readonly=${a['readonly']}
      ?invalid=${a['invalid']}
      @prism-input=${applyValue}
      @prism-change=${applyValue}
    ></prism-slider>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismSlider>('prism-slider')!;
    const thumb = el.shadowRoot!.querySelector('[role="slider"]');
    await expect(thumb?.getAttribute('aria-valuenow')).toBe('50');
  },
};

/** Two-thumb range slider with localized min/max thumb labels. */
export const Range: Story = {
  render: () =>
    html`<prism-slider
      label="Price range"
      range
      .value=${[20, 80]}
      min="0"
      max="100"
      step="5"
      show-value
      .formatValue=${(v: number) => `$${v}`}
      help-text="Select minimum and maximum price."
      @prism-input=${applyValue}
      @prism-change=${applyValue}
    ></prism-slider>`,
};

const tempMarks: PrismSliderMark[] = [
  { value: 0, label: '0°C' },
  { value: 25, label: '25°C' },
  { value: 50, label: '50°C' },
  { value: 75, label: '75°C' },
  { value: 100, label: '100°C' },
];

/** Slider with discrete marks and labels. */
export const WithMarks: Story = {
  render: () =>
    html`<prism-slider
      label="Temperature"
      .value=${25}
      min="0"
      max="100"
      step="25"
      show-value
      .marks=${tempMarks}
      .formatValue=${(v: number) => `${v}°C`}
      @prism-input=${applyValue}
      @prism-change=${applyValue}
    ></prism-slider>`,
};

/** Vertical orientation. */
export const Vertical: Story = {
  args: { orientation: 'vertical', label: 'Gain', value: 60 },
};

/** Invalid state with error text linked via aria-describedby. */
export const WithError: Story = {
  args: { invalid: true, errorText: 'Value must be at least 20.' },
};

/** Disabled state. */
export const Disabled: Story = {
  args: { disabled: true, value: 40 },
};
