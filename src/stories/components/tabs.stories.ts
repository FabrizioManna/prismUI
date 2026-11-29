import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/tabs/define.js';
import type { PrismTabs } from '../../components/tabs/prism-tabs.js';

const apply = (e: CustomEvent<{ value: string }>) => ((e.currentTarget as PrismTabs).value = e.detail.value);

/**
 * Controlled tabs: clicks and keys emit `prism-change { value, previousValue, reason }`; the owner sets `value`
 * (here inline). `closable` tabs emit `prism-remove { name }`; the owner removes the tab and its panel.
 */
const meta: Meta = {
  title: 'Components/Tabs',
  component: 'prism-tabs',
  tags: ['autodocs'],
  args: { activation: 'auto', orientation: 'horizontal', variant: 'line', mobile: 'scroll' },
  argTypes: {
    activation: { control: 'select', options: ['auto', 'manual'] },
    orientation: { control: 'select', options: ['horizontal', 'vertical'] },
    variant: { control: 'select', options: ['line', 'pill', 'segmented'] },
    mobile: { control: 'select', options: ['scroll', 'select'] },
  },
  render: (a) =>
    html`<prism-tabs
      label="Settings"
      value="profile"
      activation=${a['activation']}
      orientation=${a['orientation']}
      variant=${a['variant']}
      mobile=${a['mobile']}
      @prism-change=${apply}
    >
      <prism-tab name="profile">Profile</prism-tab> <prism-tab name="security">Security</prism-tab>
      <prism-tab name="billing" disabled>Billing</prism-tab> <prism-tab name="notifications">Notifications</prism-tab>
      <prism-tab-panel name="profile"><p>Profile details</p></prism-tab-panel>
      <prism-tab-panel name="security"><p>Password and 2FA</p></prism-tab-panel>
      <prism-tab-panel name="billing"><p>Invoices</p></prism-tab-panel>
      <prism-tab-panel name="notifications"><p>Email preferences</p></prism-tab-panel>
    </prism-tabs>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismTabs>('prism-tabs')!;
    await expect(el.querySelector('prism-tab[name="profile"]')?.getAttribute('aria-selected')).toBe('true');
  },
};

/**
 * Closable tabs: the owner removes the tab and its panel on `prism-remove`. Keyboard users close with `Delete`;
 * the close button (named "Close {label}", not a Tab stop, AC-TABS-06) is the pointer affordance.
 */
export const Closable: Story = {
  // The close button lives inside the tab by spec (ux-spec §5.1, AC-TABS-06): axe reports nested-interactive.
  // Open point for the Manager/UX; the rule is disabled for this story only.
  parameters: { a11y: { config: { rules: [{ id: 'nested-interactive', enabled: false }] } } },
  render: () =>
    html`<prism-tabs
      label="Documents"
      value="a"
      @prism-change=${apply}
      @prism-remove=${(e: CustomEvent<{ name: string }>) => {
        const tabs = e.currentTarget as PrismTabs;
        tabs.querySelectorAll(`[name="${e.detail.name}"]`).forEach((n) => n.remove());
      }}
    >
      <prism-tab name="a" closable>Report.pdf</prism-tab> <prism-tab name="b" closable>Budget.xlsx</prism-tab>
      <prism-tab-panel name="a">Report</prism-tab-panel> <prism-tab-panel name="b">Budget</prism-tab-panel>
    </prism-tabs>`,
};

/**
 * Nav mode: links with `aria-current="page"` inside a `<nav>`, no tablist and no panels. Activating a link emits
 * `prism-navigate { href, index }` (cancelable); here the owner plays the SPA router: it cancels the native
 * navigation and sets `value`.
 */
export const Nav: Story = {
  render: () =>
    html`<prism-tabs
      nav
      label="Account"
      value="overview"
      @prism-navigate=${(e: CustomEvent<{ href: string; index: number }>) => {
        e.preventDefault();
        const el = e.currentTarget as PrismTabs;
        el.value = el.tabs[e.detail.index]?.name ?? '';
      }}
    >
      <prism-tab name="overview" href="#overview">Overview</prism-tab>
      <prism-tab name="activity" href="#activity">Activity</prism-tab>
      <prism-tab name="settings" href="#settings">Settings</prism-tab>
    </prism-tabs>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismTabs>('prism-tabs')!;
    const link = el.querySelector('prism-tab[name="overview"]')!.shadowRoot!.querySelector('a')!;
    await expect(link.getAttribute('aria-current')).toBe('page');
  },
};
