import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/menu/define.js';
import '../../components/button/define.js';
import type { PrismMenu, PrismMenuItem } from '../../components/menu/define.js';

/** Owner logic: applies the menu (and submenu) requests and the checkbox/radio proposals. */
const own = (e: Event) => {
  const target = e.target as PrismMenu | PrismMenuItem;
  if (e.type === 'prism-open-request') target.open = true;
  else if (e.type === 'prism-close-request') target.open = false;
};
const change = (e: CustomEvent<{ value: string; checked: boolean }>) => {
  const item = e.target as PrismMenuItem;
  if (item.type === 'radio')
    item.parentElement!.querySelectorAll<PrismMenuItem>('prism-menu-item[type="radio"]').forEach((r) => {
      r.checked = r === item;
    });
  else item.checked = e.detail.checked;
};

/**
 * Controlled menu button: the trigger, keys, a click outside and the items only emit requests; the owner applies
 * them (`open` of the menu and of items with a submenu, `checked` of checkbox/radio items). `Enter` on an item
 * always requests the close; `Space` on a checkbox/radio item keeps the menu open. Below `sm` it is an action sheet.
 */
const meta: Meta = {
  title: 'Components/Menu',
  component: 'prism-menu',
  tags: ['autodocs'],
  args: { placement: 'bottom-start', mobile: 'auto' },
  argTypes: {
    placement: { control: 'select', options: ['bottom-start', 'bottom-end', 'top-start', 'top-end'] },
    mobile: { control: 'select', options: ['auto', 'popover', 'sheet'] },
  },
  render: (a) =>
    html`<prism-menu
      label="Actions"
      placement=${a['placement']}
      mobile=${a['mobile']}
      @prism-open-request=${own}
      @prism-close-request=${own}
      @prism-change=${change}
    >
      <prism-button slot="trigger">Actions</prism-button>
      <prism-menu-item value="copy" shortcut="Ctrl+C">Copy</prism-menu-item>
      <prism-menu-item value="paste" disabled>Paste</prism-menu-item>
      <prism-menu-item value="grid" type="checkbox">Show grid</prism-menu-item>
      <prism-menu-separator></prism-menu-separator>
      <prism-menu-group label="View">
        <prism-menu-item value="list" type="radio" checked>List</prism-menu-item>
        <prism-menu-item value="cards" type="radio">Cards</prism-menu-item>
      </prism-menu-group>
      <prism-menu-item value="export">
        Export
        <prism-menu slot="submenu" label="Export">
          <prism-menu-item value="pdf">PDF</prism-menu-item> <prism-menu-item value="csv">CSV</prism-menu-item>
        </prism-menu>
      </prism-menu-item>
      <prism-menu-item value="delete" variant="danger">Delete</prism-menu-item>
    </prism-menu>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismMenu>('prism-menu')!;
    await expect(el.open).toBe(false);
    await expect(el.querySelector('[slot="trigger"]')?.getAttribute('aria-haspopup')).toBe('menu');
  },
};

/** Action sheet regardless of the viewport. */
export const Sheet: Story = { args: { mobile: 'sheet' } };
