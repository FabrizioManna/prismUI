import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/navbar/define.js';
import type { PrismNavbar } from '../../components/navbar/prism-navbar.js';
import type { PrismNavGroup } from '../../components/navbar/prism-nav-group.js';
import type { PrismNavItem } from '../../components/navbar/prism-nav-item.js';

/** The owner (app or router): applies every request of the navbar, its groups and links. */
function own(el: PrismNavbar) {
  el.addEventListener('prism-open-request', (e) => e.target === el && (el.menuOpen = true));
  el.addEventListener('prism-close-request', (e) => e.target === el && (el.menuOpen = false));
  el.addEventListener('prism-expanded-change', (e) => {
    const group = e.target as PrismNavGroup;
    // One open group at a time.
    if (e.detail.expanded) el.querySelectorAll('prism-nav-group').forEach((g) => g !== group && (g.expanded = false));
    group.expanded = e.detail.expanded === true;
  });
  el.addEventListener('prism-navigate', (e) => {
    e.preventDefault(); // SPA routing: no page load in the story
    el.querySelectorAll('prism-nav-item').forEach((i: PrismNavItem) => (i.current = i.href === e.detail.href));
    el.querySelectorAll('prism-nav-group').forEach((g) => (g.expanded = false));
  });
}

const content = html`<a slot="brand" href="#home" style="color: inherit; font-weight: 600; text-decoration: none"
    >◆ Prism</a
  >
  <prism-nav-item href="#home" current>Home</prism-nav-item> <prism-nav-item href="#docs">Docs</prism-nav-item>
  <prism-nav-group label="Products">
    <prism-nav-item href="#analytics">Analytics</prism-nav-item>
    <prism-nav-item href="#billing">Billing</prism-nav-item> <prism-nav-item href="#security">Security</prism-nav-item>
  </prism-nav-group>
  <prism-nav-item href="#pricing">Pricing</prism-nav-item>
  <prism-nav-item href="#legacy" disabled>Legacy</prism-nav-item>
  <a slot="actions" href="#signin" style="color: var(--prism-color-link)">Sign in</a>`;

const bind = async (canvas: HTMLElement) => {
  const el = canvas.querySelector<PrismNavbar>('prism-navbar')!;
  own(el);
  await el.updateComplete;
  return el;
};

/**
 * Controlled navbar: `<header>` banner + `<nav aria-label>`, disclosure groups (never `role="menu"`) and a mobile
 * drawer. The menu button, Esc, the scrim and "Close" emit `prism-open-request` / `prism-close-request`; groups emit
 * `prism-expanded-change`; links emit the cancelable `prism-navigate`. The story is the owner: it sets `menu-open`,
 * each group's `expanded` and each item's `current`. Mobile first: links are inline only when the navbar itself is
 * at least `collapse-below` wide.
 */
const meta: Meta = {
  title: 'Components/Navbar',
  component: 'prism-navbar',
  tags: ['autodocs'],
  args: { variant: 'glass', size: 'md', collapseBelow: 'md', mobileMode: 'drawer', openOnHover: false },
  argTypes: {
    variant: { control: 'select', options: ['glass', 'solid'] },
    size: { control: 'select', options: ['md', 'lg'] },
    collapseBelow: { control: 'select', options: ['sm', 'md', 'lg', 'xl'] },
    mobileMode: { control: 'select', options: ['drawer', 'dropdown'] },
    openOnHover: { control: 'boolean' },
  },
  render: (a) =>
    html`<prism-navbar
        variant=${a['variant']}
        size=${a['size']}
        collapse-below=${a['collapseBelow']}
        mobile-mode=${a['mobileMode']}
        ?open-on-hover=${a['openOnHover']}
        skip-to="story-main"
        >${content}</prism-navbar
      >
      <main id="story-main" tabindex="-1" style="padding: 1rem">Page content</main>`,
  play: async ({ canvasElement }) => {
    const el = await bind(canvasElement);
    await expect(el.shadowRoot!.querySelector('header')).not.toBeNull();
  },
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};

export const OpenOnHover: Story = { args: { openOnHover: true } };

export const Mobile: Story = {
  render: () =>
    html`<div style="max-inline-size: 360px; border: 1px dashed var(--prism-control-border)">
      <prism-navbar>${content}</prism-navbar>
    </div>`,
  play: async ({ canvasElement }) => {
    const el = await bind(canvasElement);
    await expect(el.shadowRoot!.querySelector('[part~="menu-toggle"]')).not.toBeNull();
  },
};

export const MobileDropdown: Story = {
  render: () =>
    html`<div style="max-inline-size: 360px; min-block-size: 360px">
      <prism-navbar mobile-mode="dropdown">${content}</prism-navbar>
    </div>`,
  play: async ({ canvasElement }) => {
    await bind(canvasElement);
  },
};

export const Sticky: Story = {
  render: () =>
    html`<div style="block-size: 320px; overflow: auto">
      <prism-navbar position="sticky" no-landmark>${content}</prism-navbar>
      ${Array.from({ length: 12 }, (_, i) => html`<p style="padding: 0 1rem">Paragraph ${i + 1}</p>`)}
    </div>`,
  play: async ({ canvasElement }) => {
    await bind(canvasElement);
  },
};
