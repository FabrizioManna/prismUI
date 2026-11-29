import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/breadcrumb/define.js';
import type { PrismBreadcrumb } from '../../components/breadcrumb/prism-breadcrumb.js';

/** The owner applies the overflow menu's open/close requests (the breadcrumb never opens it itself). */
const applyOverflow = (e: CustomEvent) =>
  ((e.currentTarget as PrismBreadcrumb).overflowOpen = e.type === 'prism-open-request');
/** Storybook has no real routes: navigation is cancelled and logged. */
const stopNavigation = (e: CustomEvent<{ href: string }>) => {
  e.preventDefault();
  console.info('prism-navigate', e.detail.href);
};

const levels = ['Home', 'Products', 'Laptops', 'Gaming', 'Brand', 'Model X'];
const items = (n: number) =>
  levels.slice(0, n).map((l, i) => html`<prism-breadcrumb-item href="#level-${i}">${l}</prism-breadcrumb-item>`);

/**
 * Breadcrumb (APG Breadcrumb): `nav` named "Breadcrumb", an ordered list, the last level (or the one with `current`)
 * marked `aria-current="page"`, separators hidden from assistive technology. With `max-items` the middle levels
 * collapse into a "…" menu (controlled by `overflow-open` through `prism-open-request`/`prism-close-request`).
 * Below `compact-below` (the component's own width) it shows only a "Back to parent" link (`mobile="back"`) or
 * first + … + current (`mobile="collapsed"`). Activating a level emits a cancelable
 * `prism-navigate { href, index, originalEvent }`.
 */
const meta: Meta = {
  title: 'Components/Breadcrumb',
  component: 'prism-breadcrumb',
  tags: ['autodocs'],
  args: { levels: 4, separator: 'chevron', size: 'md', maxItems: 0, mobile: 'back', currentAsLink: false },
  argTypes: {
    levels: { control: { type: 'number', min: 1, max: 6 } },
    separator: { control: 'select', options: ['chevron', 'slash'] },
    size: { control: 'select', options: ['sm', 'md'] },
    maxItems: { control: { type: 'number', min: 0, max: 6 } },
    mobile: { control: 'select', options: ['back', 'collapsed'] },
    currentAsLink: { control: 'boolean' },
  },
  render: (a) =>
    html`<prism-breadcrumb
      separator=${a['separator']}
      size=${a['size']}
      max-items=${a['maxItems']}
      mobile=${a['mobile']}
      ?current-as-link=${a['currentAsLink']}
      @prism-open-request=${applyOverflow}
      @prism-close-request=${applyOverflow}
      @prism-navigate=${stopNavigation}
      >${items(a['levels'] as number)}</prism-breadcrumb
    >`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismBreadcrumb>('prism-breadcrumb')!;
    await el.updateComplete;
    await expect(el.shadowRoot!.querySelector('nav')).not.toBeNull();
  },
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};
export const Slash: Story = { args: { separator: 'slash' } };
/** Six levels, `max-items="3"`: Home, "…" (menu with the hidden levels), Brand, Model X. */
export const Collapsed: Story = { args: { levels: 6, maxItems: 3 } };
export const Small: Story = { args: { size: 'sm' } };

/** In a narrow container (360px) the breadcrumb becomes a single "Back to Laptops" link (≥ 44px target). */
export const CompactBack: Story = {
  render: (a, ctx) => html`<div style="inline-size: 360px">${meta.render!(a, ctx)}</div>`,
};
export const CompactCollapsed: Story = {
  args: { levels: 6, mobile: 'collapsed' },
  render: (a, ctx) => html`<div style="inline-size: 360px">${meta.render!(a, ctx)}</div>`,
};

/** Levels from the `items` property instead of children, and a custom separator. */
export const FromItems: Story = {
  render: () =>
    html`<prism-breadcrumb
      .items=${[{ label: 'Home', href: '#home' }, { label: 'Docs', href: '#docs' }, { label: 'API' }]}
      @prism-navigate=${stopNavigation}
      ><span slot="separator">›</span></prism-breadcrumb
    >`,
};
