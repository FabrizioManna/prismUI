import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/date-picker/define.js';
import type { PrismDatePicker } from '../../components/date-picker/prism-date-picker.js';

/**
 * Form-associated date picker. Uses a native `<input type="date">` on coarse-pointer touch devices
 * and a text field + controlled `<prism-calendar>` popover on fine-pointer devices.
 */
const meta: Meta = {
  title: 'Components/DatePicker',
  component: 'prism-date-picker',
  tags: ['autodocs'],
  args: {
    label: 'Event date',
    value: '2026-11-15',
    placeholder: 'YYYY-MM-DD',
    helpText: 'Enter a date or pick from the calendar.',
    errorText: '',
    min: '',
    max: '',
    required: false,
    disabled: false,
    invalid: false,
  },
  render: (a) =>
    html`<prism-date-picker
      label=${a['label']}
      value=${a['value']}
      placeholder=${a['placeholder']}
      help-text=${a['helpText']}
      error-text=${a['errorText']}
      min=${a['min'] || ''}
      max=${a['max'] || ''}
      ?required=${a['required']}
      ?disabled=${a['disabled']}
      ?invalid=${a['invalid']}
      @prism-open-request=${(e: Event) => {
        (e.currentTarget as PrismDatePicker).open = true;
      }}
      @prism-close-request=${(e: Event) => {
        (e.currentTarget as PrismDatePicker).open = false;
      }}
      @prism-change=${(e: CustomEvent<{ value: string }>) => {
        (e.currentTarget as PrismDatePicker).value = e.detail.value;
      }}
    ></prism-date-picker>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDatePicker>('prism-date-picker')!;
    await expect(el.shadowRoot!.querySelector('input')).not.toBeNull();
  },
};

/** Constrained to a date range with validation error styling. */
export const WithMinMax: Story = {
  args: {
    label: 'Appointment date',
    value: '2026-11-15',
    min: '2026-11-01',
    max: '2026-11-30',
    helpText: 'Choose a date in November 2026.',
  },
};

/** Invalid state with custom error message. */
export const Invalid: Story = {
  args: {
    label: 'Departure date',
    value: '',
    invalid: true,
    errorText: 'Please select a valid departure date.',
    helpText: '',
  },
};
