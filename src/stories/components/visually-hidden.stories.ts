import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/visually-hidden/define.js';

/**
 * Hides content visually while keeping it accessible to screen readers. With `focusable`, the content
 * becomes visible on focus (e.g. skip-to-content links).
 */
const meta: Meta = {
  title: 'Components/Visually Hidden',
  component: 'prism-visually-hidden',
  tags: ['autodocs'],
  args: { focusable: false },
  render: (a) =>
    html`<p>
      Visible text
      <prism-visually-hidden ?focusable=${a['focusable']}>
        (additional context for screen readers)</prism-visually-hidden
      >
    </p>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector('prism-visually-hidden')!;
    await expect(el.textContent).toContain('screen readers');
  },
};

export const FocusableSkipLink: Story = {
  render: () =>
    html`<div>
      <prism-visually-hidden focusable>
        <a href="#main-content" style="padding:0.5rem 0.75rem;display:inline-block">Skip to main content</a>
      </prism-visually-hidden>
      <p id="main-content" style="margin-top:0.5rem">Tab into this frame to reveal the skip link above.</p>
    </div>`,
};
