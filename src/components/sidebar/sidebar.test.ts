import { describe, it, expect, afterEach } from 'vitest';
import { userEvent, page } from 'vitest/browser';
import './define.js';
import { expectNoAxeViolations } from '../../../test/qa/a11y.js';
import type { PrismSidebar } from './prism-sidebar.js';
import type { PrismSidebarGroup } from './prism-sidebar-group.js';
import type { PrismSidebarItem } from './prism-sidebar-item.js';

const ICON = '<span slot="icon" aria-hidden="true">●</span>';
const MARKUP = `
  <span slot="header">Workspace</span>
  <prism-sidebar-item href="#home" current>${ICON}Home</prism-sidebar-item>
  <prism-sidebar-item href="#inbox">${ICON}Inbox<span slot="badge">3</span></prism-sidebar-item>
  <prism-sidebar-group label="Reports">${ICON}
    <prism-sidebar-item href="#sales">${ICON}Sales</prism-sidebar-item>
    <prism-sidebar-item href="#traffic">${ICON}Traffic</prism-sidebar-item>
  </prism-sidebar-group>
  <prism-sidebar-item href="#team">${ICON}Team</prism-sidebar-item>
  <prism-sidebar-item href="#billing">${ICON}Billing</prism-sidebar-item>
  <prism-sidebar-item href="#settings">${ICON}Settings</prism-sidebar-item>
  <prism-sidebar-item href="#help">${ICON}Help</prism-sidebar-item>
  <span slot="footer">v1.0</span>`;

const deep = () => {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
const events = (el: Element, name: string) => {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
};
const link = (i: Element) => (i as PrismSidebarItem).shadowRoot!.querySelector('a')!;
const trigger = (g: PrismSidebarGroup) => g.shadowRoot!.querySelector<HTMLButtonElement>('[part~="trigger"]')!;
const panel = (g: PrismSidebarGroup) => g.shadowRoot!.querySelector<HTMLElement>('[part~="panel"]')!;

async function mount(width: number, attrs = 'collapsible') {
  await page.viewport(width, 800);
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display: flex; block-size: 600px';
  wrap.innerHTML = `<prism-sidebar ${attrs}>${MARKUP}</prism-sidebar><main style="flex: 1">Content</main>`;
  document.body.append(wrap);
  const el = wrap.querySelector('prism-sidebar') as PrismSidebar;
  await el.updateComplete;
  const group = el.querySelector('prism-sidebar-group') as PrismSidebarGroup;
  await group.updateComplete;
  return { el, wrap, group, sr: el.shadowRoot! };
}

describe('prism-sidebar (dev tests)', () => {
  afterEach(async () => {
    document.body.replaceChildren();
    document.documentElement.classList.remove('dark');
    await page.viewport(1024, 768);
  });

  it('AC-SIDEBAR-01: named <nav> landmark; current item has aria-current="page"', async () => {
    const { el, sr } = await mount(1280);
    const nav = sr.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Navigation');
    expect(link(el.querySelector('[current]')!).getAttribute('aria-current')).toBe('page');
    expect(sr.querySelector<HTMLElement>('[part="base"]')!.getBoundingClientRect().width).toBe(256);
  });

  it('AC-SIDEBAR-02 + CTRL: the collapse button requests { collapsed: true }; width and aria-expanded follow the property', async () => {
    const { el, sr } = await mount(1280);
    const btn = sr.querySelector<HTMLButtonElement>('[part="collapse-button"]')!;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-label')).toBe('Collapse sidebar');
    expect(btn.getAttribute('aria-controls')).toBe(sr.querySelector('nav')!.id);
    const changes = events(el, 'prism-collapsed-change');
    btn.click();
    expect(changes.map((e) => e.detail)).toEqual([{ collapsed: true }]);
    await el.updateComplete;
    expect(el.collapsed).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    el.collapsed = true;
    await el.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Expand sidebar');
    const base = sr.querySelector<HTMLElement>('[part="base"]')!;
    await new Promise((r) => setTimeout(r, 400));
    expect(base.getBoundingClientRect().width).toBe(72);
  });

  it('AC-SIDEBAR-03: collapsed, each item keeps its label as accessible name and gets a label tooltip', async () => {
    const { el } = await mount(1280, 'collapsible collapsed');
    const item = el.querySelector('prism-sidebar-item[href="#inbox"]') as PrismSidebarItem;
    await item.updateComplete;
    const a = link(item);
    const tip = item.shadowRoot!.querySelector('prism-tooltip')!;
    expect(tip).not.toBeNull();
    expect(tip.getAttribute('mode')).toBe('label');
    expect(tip.getAttribute('content')).toBe('Inbox');
    expect(a.getAttribute('aria-labelledby')).toContain(tip.id);
    expect(item.shadowRoot!.querySelector('[part="label"]')!.classList.contains('sr-only')).toBe(true);
    a.focus();
    await new Promise((r) => setTimeout(r, 50));
    await tip.updateComplete;
    expect(tip.open).toBe(true);
  });

  it('AC-SIDEBAR-04: collapsed group is a flyout; Esc requests closing; focus returns to the button on the actual close', async () => {
    const { group } = await mount(1280, 'collapsible collapsed');
    const changes = events(group, 'prism-expanded-change');
    trigger(group).click();
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: true, reason: 'trigger' });
    group.expanded = true;
    await group.updateComplete;
    expect(panel(group).classList.contains('flyout')).toBe(true);
    // Inside the flyout items are a labelled list again (no icon-only rail, no tooltip).
    const inner = group.querySelector('prism-sidebar-item') as PrismSidebarItem;
    await inner.updateComplete;
    expect(inner.shadowRoot!.querySelector('prism-tooltip')).toBeNull();
    expect(inner.shadowRoot!.querySelector('[part="label"]')!.classList.contains('sr-only')).toBe(false);
    link(inner).focus();
    await userEvent.keyboard('{Escape}');
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: false, reason: 'escape' });
    group.expanded = false;
    await group.updateComplete;
    expect(deep()).toBe(trigger(group));
    // The group button keeps its name while only the icon shows.
    expect(trigger(group).textContent).toContain('Reports');
  });

  it('expanded sidebar: groups are inline disclosures (no flyout)', async () => {
    const { group } = await mount(1280);
    group.expanded = true;
    await group.updateComplete;
    expect(panel(group).classList.contains('flyout')).toBe(false);
  });

  it('AC-SIDEBAR-05: mobile-mode="hidden" is out of the accessible tree; bottom-bar shows ≤5 items ≥44×44', async () => {
    const hidden = await mount(390, 'mobile-mode="hidden"');
    expect(hidden.sr.querySelector('nav')).toBeNull();
    expect(link(hidden.el.querySelector('prism-sidebar-item')!).getClientRects().length).toBe(0);
    document.body.replaceChildren();
    const bar = await mount(390, 'mobile-mode="bottom-bar"');
    const nav = bar.sr.querySelector<HTMLElement>('nav[part="bottom-bar"]')!;
    expect(getComputedStyle(nav).position).toBe('fixed');
    expect(getComputedStyle(nav).paddingBottom).not.toBe('');
    const visible = [...bar.el.querySelectorAll(':scope > prism-sidebar-item')].filter(
      (i) => link(i).getClientRects().length,
    );
    expect(visible.length).toBe(5);
    for (const i of visible) {
      const r = link(i).getBoundingClientRect();
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
    }
    expect(bar.group.getClientRects().length).toBe(0);
  });

  it('AC-SIDEBAR-06: below breakpoint hidden until `open`; then a modal drawer; Esc requests closing (cancelable)', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'Menu';
    document.body.append(opener);
    const { el, sr } = await mount(390);
    expect(sr.querySelector('[part="base"]')).toBeNull();
    expect(sr.querySelector('[part="collapse-button"]')).toBeNull();
    const modal = sr.querySelector('prism-modal')!;
    const dialog = modal.shadowRoot!.querySelector('dialog')!;
    expect(dialog.open).toBe(false);
    opener.focus();
    const notes = events(el, 'prism-open');
    el.open = true;
    await el.updateComplete;
    await modal.updateComplete;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(modal.shadowRoot!.querySelector<HTMLElement>('[part~="close-button"]')!.getClientRects().length).toBe(1);
    expect(notes.length).toBe(1);
    expect(deep()).toBe(link(el.querySelector('prism-sidebar-item')!));
    const requests = events(el, 'prism-close-request');
    await userEvent.keyboard('{Escape}');
    expect(requests.map((e) => e.detail)).toEqual([{ reason: 'escape' }]);
    expect(requests[0]!.cancelable).toBe(true);
    expect(dialog.open).toBe(true);
    el.open = false;
    await el.updateComplete;
    await modal.updateComplete;
    expect(deep()).toBe(opener);
  });

  it('AC-SIDEBAR-07: in the drawer items are ≥44px and there are no flyouts (even with `collapsed`)', async () => {
    const { el, group } = await mount(390, 'collapsible collapsed');
    el.open = true;
    await el.updateComplete;
    group.expanded = true;
    await group.updateComplete;
    expect(panel(group).classList.contains('flyout')).toBe(false);
    for (const item of el.querySelectorAll('prism-sidebar-item'))
      expect(link(item).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(el.querySelector('prism-sidebar-item')!.shadowRoot!.querySelector('prism-tooltip')).toBeNull();
  });

  it('navigate from the drawer: cancelable prism-navigate, then prism-close-request { reason: "navigate" }', async () => {
    const { el } = await mount(390);
    el.open = true;
    await el.updateComplete;
    const requests = events(el, 'prism-close-request');
    const navs = events(el, 'prism-navigate');
    el.addEventListener('prism-navigate', (e) => e.preventDefault());
    link(el.querySelector('prism-sidebar-item[href="#team"]')!).click();
    await Promise.resolve();
    expect(navs[0]!.detail).toMatchObject({ href: '#team' });
    expect(requests.map((e) => e.detail)).toEqual([{ reason: 'navigate' }]);
  });

  it('crossing the breakpoint switches drawer ↔ static panel', async () => {
    const { el, sr } = await mount(390);
    expect(sr.querySelector('prism-modal')).not.toBeNull();
    await page.viewport(1280, 800);
    await new Promise((r) => setTimeout(r, 50));
    await el.updateComplete;
    expect(sr.querySelector('[part="base"]')).not.toBeNull();
    el.breakpoint = '2xl';
    await el.updateComplete;
    await el.updateComplete;
    expect(sr.querySelector('prism-modal')).not.toBeNull();
  });

  for (const theme of ['light', 'dark'])
    it(`axe wcag22aa: expanded, collapsed with flyout, drawer, bottom bar (${theme})`, async () => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      const a = await mount(1280);
      a.group.expanded = true;
      await a.group.updateComplete;
      await expectNoAxeViolations(a.wrap);
      a.el.collapsed = true;
      await a.el.updateComplete;
      await expectNoAxeViolations(a.wrap);
      document.body.replaceChildren();
      const b = await mount(390);
      b.el.open = true;
      await b.el.updateComplete;
      await expectNoAxeViolations(b.wrap);
      document.body.replaceChildren();
      const c = await mount(390, 'mobile-mode="bottom-bar"');
      await expectNoAxeViolations(c.wrap);
    });
});
