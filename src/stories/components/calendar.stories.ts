import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/calendar/define.js';
import type { PrismCalendar } from '../../components/calendar/prism-calendar.js';

/**
 * Accessible APG calendar date grid. Controlled: the owner applies `prism-change` to `value`
 * and `prism-view-change` to `viewMonth`.
 */
const meta: Meta = {
  title: 'Components/Calendar',
  component: 'prism-calendar',
  tags: ['autodocs'],
  args: {
    value: '2026-11-15',
    viewMonth: '2026-11',
    min: '',
    max: '',
    disabled: false,
  },
  render: (a) =>
    html`<prism-calendar
      value=${a['value']}
      view-month=${a['viewMonth']}
      min=${a['min'] || ''}
      max=${a['max'] || ''}
      ?disabled=${a['disabled']}
      @prism-change=${(e: CustomEvent<{ value: string }>) => {
        (e.currentTarget as PrismCalendar).value = e.detail.value;
      }}
      @prism-view-change=${(e: CustomEvent<{ viewMonth: string }>) => {
        (e.currentTarget as PrismCalendar).viewMonth = e.detail.viewMonth;
      }}
    ></prism-calendar>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismCalendar>('prism-calendar')!;
    await expect(el.shadowRoot!.querySelector('[role="grid"]')).not.toBeNull();
  },
};

/** Constrained to a date range with weekends disabled. */
export const MinMaxAndDisabledDates: Story = {
  render: () =>
    html`<prism-calendar
      value="2026-11-16"
      view-month="2026-11"
      min="2026-11-05"
      max="2026-11-25"
      .isDateDisabled=${(iso: string) => {
        const [y, m, d] = iso.split('-').map(Number);
        const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
        return dow === 0 || dow === 6;
      }}
      @prism-change=${(e: CustomEvent<{ value: string }>) => {
        (e.currentTarget as PrismCalendar).value = e.detail.value;
      }}
      @prism-view-change=${(e: CustomEvent<{ viewMonth: string }>) => {
        (e.currentTarget as PrismCalendar).viewMonth = e.detail.viewMonth;
      }}
    ></prism-calendar>`,
};

/** Italian locale (`lang="it"`): Monday-first week and Italian month/weekday names. */
export const ItalianLocale: Story = {
  render: () =>
    html`<prism-calendar
      lang="it"
      value="2026-11-15"
      view-month="2026-11"
      @prism-change=${(e: CustomEvent<{ value: string }>) => {
        (e.currentTarget as PrismCalendar).value = e.detail.value;
      }}
      @prism-view-change=${(e: CustomEvent<{ viewMonth: string }>) => {
        (e.currentTarget as PrismCalendar).viewMonth = e.detail.viewMonth;
      }}
    ></prism-calendar>`,
};
