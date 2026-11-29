import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/sidebar/define.js';
import type { PrismSidebar } from '../../components/sidebar/prism-sidebar.js';
import type { PrismSidebarGroup } from '../../components/sidebar/prism-sidebar-group.js';
import type { PrismSidebarItem } from '../../components/sidebar/prism-sidebar-item.js';

const icon = (glyph: string) => html`<span slot="icon" aria-hidden="true">${glyph}</span>`;

/** The owner (app or router): applies every request of the sidebar, its groups and items. */
function own(el: PrismSidebar) {
  el.addEventListener('prism-collapsed-change', (e) => (el.collapsed = e.detail.collapsed));
  el.addEventListener('prism-close-request', (e) => e.target === el && (el.open = false));
  el.addEventListener('prism-expanded-change', (e) => {
    (e.target as PrismSidebarGroup).expanded = e.detail.expanded === true;
  });
  el.addEventListener('prism-navigate', (e) => {
    e.preventDefault(); // SPA routing: no page load in the story
    el.querySelectorAll('prism-sidebar-item').forEach((i: PrismSidebarItem) => (i.current = i.href === e.detail.href));
  });
}

const items = html`<strong slot="header">Acme</strong>
  <prism-sidebar-item href="#home" current>${icon('⌂')}Home</prism-sidebar-item>
  <prism-sidebar-item href="#inbox">${icon('✉')}Inbox<span slot="badge">3</span></prism-sidebar-item>
  <prism-sidebar-group label="Reports">
    ${icon('▤')} <prism-sidebar-item href="#sales">${icon('€')}Sales</prism-sidebar-item>
    <prism-sidebar-item href="#traffic">${icon('↗')}Traffic</prism-sidebar-item>
  </prism-sidebar-group>
  <prism-sidebar-item href="#team">${icon('☺')}Team</prism-sidebar-item>
  <prism-sidebar-item href="#settings">${icon('⚙')}Settings</prism-sidebar-item>
  <prism-sidebar-item href="#archive" disabled>${icon('▣')}Archive</prism-sidebar-item>
  <span slot="footer">Signed in as Ada</span>`;

const bind = async (canvas: HTMLElement) => {
  const el = canvas.querySelector<PrismSidebar>('prism-sidebar')!;
  own(el);
  await el.updateComplete;
  return el;
};

/**
 * Controlled sidebar: `<nav aria-label>` with links (`aria-current="page"` from `current`) and disclosure groups.
 * The collapse button emits `prism-collapsed-change`, groups `prism-expanded-change`, links the cancelable
 * `prism-navigate`, the mobile drawer `prism-close-request`; the story is the owner and sets `collapsed`, `open`,
 * `expanded` and `current`. Below `breakpoint` (viewport, default `lg`) it is a drawer opened by an app button
 * (typically the navbar menu button), hidden, or a bottom bar.
 */
const meta: Meta = {
  title: 'Components/Sidebar',
  component: 'prism-sidebar',
  tags: ['autodocs'],
  args: { collapsed: false, position: 'start', mobileMode: 'off-canvas', breakpoint: 'lg' },
  argTypes: {
    collapsed: { control: 'boolean' },
    position: { control: 'select', options: ['start', 'end'] },
    mobileMode: { control: 'select', options: ['off-canvas', 'hidden', 'bottom-bar'] },
    breakpoint: { control: 'select', options: ['sm', 'md', 'lg', 'xl'] },
  },
  render: (a) =>
    html`<div style="display: flex; block-size: 480px">
      <prism-sidebar
        collapsible
        ?collapsed=${a['collapsed']}
        position=${a['position']}
        mobile-mode=${a['mobileMode']}
        breakpoint=${a['breakpoint']}
        >${items}</prism-sidebar
      >
      <div style="flex: 1; padding: 1rem">Page content</div>
    </div>`,
  play: async ({ canvasElement }) => {
    const el = await bind(canvasElement);
    await expect(el.shadowRoot!.querySelector('nav')).not.toBeNull();
  },
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};

export const Collapsed: Story = { args: { collapsed: true } };

/** Below `breakpoint` an app button opens the drawer (the sidebar never emits open requests); here `2xl` forces it. */
export const Drawer: Story = {
  render: () =>
    html`<button type="button" aria-expanded="false" style="min-block-size: 44px">Open navigation</button>
      <prism-sidebar breakpoint="2xl">${items}</prism-sidebar>`,
  play: async ({ canvasElement }) => {
    const el = await bind(canvasElement);
    const button = canvasElement.querySelector('button')!;
    button.addEventListener('click', () => (el.open = true));
    el.addEventListener('prism-open', () => button.setAttribute('aria-expanded', 'true'));
    el.addEventListener('prism-close', () => button.setAttribute('aria-expanded', 'false'));
    await expect(el.shadowRoot!.querySelector('prism-modal')).not.toBeNull();
  },
};

export const BottomBar: Story = {
  args: { mobileMode: 'bottom-bar', breakpoint: '2xl' },
};
