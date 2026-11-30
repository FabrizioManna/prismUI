import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/time-picker/define.js';
import type { PrismTimePicker } from '../../components/time-picker/prism-time-picker.js';

/**
 * Form-associated time picker. Uses a native `<input type="time">` on coarse-pointer touch devices
 * and an APG combobox + listbox popover on fine-pointer devices.
 */
const meta: Meta = {
  title: 'Components/TimePicker',
  component: 'prism-time-picker',
  tags: ['autodocs'],
  args: {
    label: 'Meeting time',
    value: '14:30',
    helpText: 'Select a time or type one directly.',
    errorText: '',
    min: '',
    max: '',
    step: 30,
    hourCycle: '',
    required: false,
    disabled: false,
    invalid: false,
  },
  render: (a) =>
    html`<prism-time-picker
      label=${a['label']}
      value=${a['value']}
      help-text=${a['helpText']}
      error-text=${a['errorText']}
      min=${a['min'] || ''}
      max=${a['max'] || ''}
      .step=${a['step']}
      hour-cycle=${a['hourCycle']}
      ?required=${a['required']}
      ?disabled=${a['disabled']}
      ?invalid=${a['invalid']}
      @prism-open-request=${(e: Event) => {
        (e.currentTarget as PrismTimePicker).open = true;
      }}
      @prism-close-request=${(e: Event) => {
        (e.currentTarget as PrismTimePicker).open = false;
      }}
      @prism-change=${(e: CustomEvent<{ value: string }>) => {
        (e.currentTarget as PrismTimePicker).value = e.detail.value;
      }}
    ></prism-time-picker>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismTimePicker>('prism-time-picker')!;
    await expect(el.shadowRoot!.querySelector('input')).not.toBeNull();
  },
};

/** 15-minute intervals constrained to business hours (24-hour clock). */
export const BusinessHours: Story = {
  args: {
    label: 'Appointment time',
    value: '10:15',
    min: '09:00',
    max: '17:00',
    step: 15,
    hourCycle: '24',
    helpText: 'Available between 09:00 and 17:00.',
  },
};

/** 12-hour clock format. */
export const TwelveHourClock: Story = {
  args: {
    label: 'Alarm',
    value: '14:30',
    hourCycle: '12',
    helpText: 'Displayed in 12-hour format.',
  },
};
