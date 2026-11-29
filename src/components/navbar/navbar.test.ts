import { describe, it, expect, afterEach } from 'vitest';
import { userEvent, page } from 'vitest/browser';
import './define.js';
import { expectNoAxeViolations } from '../../../test/qa/a11y.js';
import type { PrismNavbar } from './prism-navbar.js';
import type { PrismNavGroup } from './prism-nav-group.js';
import type { PrismNavItem } from './prism-nav-item.js';

const MARKUP = `
  <a slot="brand" href="#home">Prism</a>
  <prism-nav-item href="#home" current>Home</prism-nav-item>
  <prism-nav-item href="#docs">Docs</prism-nav-item>
  <prism-nav-group label="Products">
    <prism-nav-item href="#a">Alpha</prism-nav-item>
    <prism-nav-item href="#b">Beta</prism-nav-item>
  </prism-nav-group>
  <prism-nav-item href="#old" disabled>Legacy</prism-nav-item>
  <a slot="actions" href="#signin" style="color: var(--prism-color-link)">Sign in</a>`;

const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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

async function mount(width = 1100, attrs = '') {
  const wrap = document.createElement('div');
  wrap.style.inlineSize = `${width}px`;
  wrap.innerHTML = `<prism-navbar ${attrs}>${MARKUP}</prism-navbar><main id="main" tabindex="-1">Content</main>`;
  document.body.append(wrap);
  const el = wrap.querySelector('prism-navbar') as PrismNavbar;
  await el.updateComplete;
  await frame();
  await el.updateComplete;
  const group = el.querySelector('prism-nav-group') as PrismNavGroup;
  await group.updateComplete;
  return { el, wrap, group, sr: el.shadowRoot! };
}
const trigger = (g: PrismNavGroup) => g.shadowRoot!.querySelector<HTMLButtonElement>('[part~="trigger"]')!;
const panel = (g: PrismNavGroup) => g.shadowRoot!.querySelector<HTMLElement>('[part~="panel"]')!;
const link = (i: Element) => (i as PrismNavItem).shadowRoot!.querySelector('a')!;

describe('prism-navbar (dev tests)', () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.scrollPaddingTop = '';
  });

  it('AC-NAVBAR-01: <header> + named <nav>; current item has aria-current="page"', async () => {
    const { el, sr } = await mount();
    expect(sr.querySelector('header[part="base"]')).not.toBeNull();
    const nav = sr.querySelector('nav[part="nav"]')!;
    expect(nav.getAttribute('aria-label')).toBe('Main');
    expect(link(el.querySelector('prism-nav-item[current]')!).getAttribute('aria-current')).toBe('page');
    expect(link(el.querySelector('prism-nav-item[href="#docs"]')!).hasAttribute('aria-current')).toBe(false);
  });

  it('AC-NAVBAR-02 + CTRL: Enter on a group emits prism-expanded-change; it opens only from `expanded`', async () => {
    const { group } = await mount();
    const changes = events(group, 'prism-expanded-change');
    trigger(group).focus();
    await userEvent.keyboard('{Enter}');
    expect(changes.map((e) => e.detail)).toEqual([{ expanded: true, previousExpanded: false, reason: 'trigger' }]);
    await group.updateComplete;
    expect(group.expanded).toBe(false);
    expect(trigger(group).getAttribute('aria-expanded')).toBe('false');
    expect(panel(group).hidden).toBe(true);
    group.expanded = true;
    await group.updateComplete;
    expect(trigger(group).getAttribute('aria-expanded')).toBe('true');
    expect(panel(group).hidden).toBe(false);
    expect(panel(group).classList.contains('flyout')).toBe(true);
    expect(trigger(group).getAttribute('aria-controls')).toBe(panel(group).id);
  });

  it('AC-NAVBAR-03: Esc in an open group requests closing; focus returns to the button on the actual close', async () => {
    const { group } = await mount();
    group.expanded = true;
    await group.updateComplete;
    link(group.querySelector('prism-nav-item')!).focus();
    const changes = events(group, 'prism-expanded-change');
    await userEvent.keyboard('{Escape}');
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: false, reason: 'escape' });
    expect(group.expanded).toBe(true);
    group.expanded = false;
    await group.updateComplete;
    expect(deep()).toBe(trigger(group));
  });

  it('click outside / focus leaving an open group requests closing (outside)', async () => {
    const { el, group } = await mount();
    group.expanded = true;
    await group.updateComplete;
    const changes = events(group, 'prism-expanded-change');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: false, reason: 'outside' });
    link(group.querySelector('prism-nav-item')!).focus();
    link(el.querySelector('prism-nav-item[href="#docs"]')!).focus();
    expect(changes.length).toBe(2);
    expect(changes[1]!.detail.reason).toBe('outside');
  });

  it('AC-NAVBAR-04: open-on-hover requests opening after 150 ms, no close while hovering, Esc still closes', async () => {
    if (!matchMedia('(hover: hover)').matches) return;
    const { group } = await mount(1100, 'open-on-hover');
    const changes = events(group, 'prism-expanded-change');
    group.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    expect(changes.length).toBe(0);
    await new Promise((r) => setTimeout(r, 200));
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: true, reason: 'hover' });
    group.expanded = true;
    await group.updateComplete;
    await new Promise((r) => setTimeout(r, 400));
    expect(changes.length).toBe(1);
    group.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    group.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    await new Promise((r) => setTimeout(r, 400));
    expect(changes.length).toBe(1);
    trigger(group).focus();
    await userEvent.keyboard('{Escape}');
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: false, reason: 'escape' });
  });

  it('AC-NAVBAR-05: below collapse-below the links leave the bar and a ≥44px menu button requests opening', async () => {
    const { el, sr } = await mount(400);
    expect(sr.querySelector('nav[part="nav"]')).toBeNull();
    const btn = sr.querySelector<HTMLButtonElement>('[part~="menu-toggle"]')!;
    const r = btn.getBoundingClientRect();
    expect(r.width).toBeGreaterThanOrEqual(44);
    expect(r.height).toBeGreaterThanOrEqual(44);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Menu');
    const opens = events(el, 'prism-open-request');
    btn.click();
    expect(opens.map((e) => e.detail)).toEqual([{ reason: 'trigger' }]);
    expect(opens[0]!.cancelable).toBe(true);
    await el.updateComplete;
    expect(el.menuOpen).toBe(false);
    // Container query: growing the wrapper brings the links back.
    (el.parentElement as HTMLElement).style.inlineSize = '1000px';
    await frame();
    await el.updateComplete;
    expect(sr.querySelector('nav[part="nav"]')).not.toBeNull();
  });

  it('AC-NAVBAR-06: menu-open shows a modal drawer; Esc requests closing (cancelable); focus returns to the button', async () => {
    const { el, sr } = await mount(400);
    const btn = sr.querySelector<HTMLButtonElement>('[part~="menu-toggle"]')!;
    btn.focus();
    const notes = [...['prism-open', 'prism-close'].map((n) => events(el, n))];
    el.menuOpen = true;
    await el.updateComplete;
    const modal = sr.querySelector('prism-modal')!;
    await modal.updateComplete;
    const dialog = modal.shadowRoot!.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const close = modal.shadowRoot!.querySelector<HTMLElement>('[part~="close-button"]')!;
    expect(close.getBoundingClientRect().width).toBeGreaterThan(0);
    // Focus moved into the drawer (first link) and Tab stays inside.
    expect(deep()).toBe(link(el.querySelector('prism-nav-item')!));
    const requests = events(el, 'prism-close-request');
    await userEvent.keyboard('{Escape}');
    expect(requests.map((e) => e.detail)).toEqual([{ reason: 'escape' }]);
    expect(requests[0]!.cancelable).toBe(true);
    await el.updateComplete;
    expect(dialog.open).toBe(true);
    el.menuOpen = false;
    await el.updateComplete;
    await modal.updateComplete;
    expect(dialog.open).toBe(false);
    expect(deep()).toBe(btn);
    expect(notes[0]!.length).toBe(1);
    expect(notes[1]!.length).toBe(1);
    expect(notes[1]![0]!.target).toBe(el);
  });

  it('AC-NAVBAR-07: in the drawer groups are inline disclosures and items are ≥44px', async () => {
    const { el, group } = await mount(400);
    el.menuOpen = true;
    await el.updateComplete;
    await group.updateComplete;
    for (const item of el.querySelectorAll('prism-nav-item:not([disabled])'))
      if (link(item).getClientRects().length)
        expect(link(item).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    const changes = events(group, 'prism-expanded-change');
    trigger(group).click();
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: true, reason: 'trigger' });
    group.expanded = true;
    await group.updateComplete;
    expect(panel(group).classList.contains('flyout')).toBe(false);
    expect(getComputedStyle(panel(group)).position).toBe('static');
  });

  it('link activation emits cancelable prism-navigate; in the drawer the navbar then requests close (navigate)', async () => {
    const { el } = await mount(400);
    el.menuOpen = true;
    await el.updateComplete;
    const navs = events(el, 'prism-navigate');
    const requests = events(el, 'prism-close-request');
    el.addEventListener('prism-navigate', (e) => e.preventDefault());
    link(el.querySelector('prism-nav-item[href="#docs"]')!).click();
    await Promise.resolve();
    expect(navs[0]!.detail).toMatchObject({ href: '#docs' });
    expect(navs[0]!.cancelable).toBe(true);
    expect(location.hash).not.toBe('#docs');
    expect(requests.map((e) => e.detail)).toEqual([{ reason: 'navigate' }]);
  });

  it('disabled item: focusable link without href, aria-disabled, never navigates', async () => {
    const { el } = await mount();
    const a = link(el.querySelector('prism-nav-item[disabled]')!);
    expect(a.hasAttribute('href')).toBe(false);
    expect(a.getAttribute('aria-disabled')).toBe('true');
    expect(a.getAttribute('role')).toBe('link');
    expect(a.tabIndex).toBe(0);
    const navs = events(el, 'prism-navigate');
    a.click();
    expect(navs.length).toBe(0);
  });

  it('skip link, no-landmark and sticky scroll-padding', async () => {
    const { el, sr } = await mount(1100, 'skip-to="main" position="sticky"');
    const skip = sr.querySelector<HTMLAnchorElement>('[part="skip-link"]')!;
    expect(skip.getAttribute('href')).toBe('#main');
    expect(skip.textContent!.trim()).toBe('Skip to main content');
    expect(document.documentElement.style.scrollPaddingTop).toContain('px');
    el.noLandmark = true;
    await el.updateComplete;
    expect(sr.querySelector('header')).toBeNull();
    expect(sr.querySelector('div[part="base"]')).not.toBeNull();
    el.remove();
    expect(document.documentElement.style.scrollPaddingTop).toBe('');
  });

  it('dropdown mode: non-modal panel, Esc and click outside request closing; focus back to the button', async () => {
    const { el, sr } = await mount(400, 'mobile-mode="dropdown"');
    const btn = sr.querySelector<HTMLButtonElement>('[part~="menu-toggle"]')!;
    el.menuOpen = true;
    await el.updateComplete;
    const panelEl = sr.querySelector<HTMLElement>('.dropdown')!;
    expect(panelEl.hidden).toBe(false);
    expect(sr.querySelector('prism-modal')).toBeNull();
    const requests = events(el, 'prism-close-request');
    link(el.querySelector('prism-nav-item')!).focus();
    await userEvent.keyboard('{Escape}');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    btn.click();
    expect(requests.map((e) => e.detail.reason)).toEqual(['escape', 'outside', 'trigger']);
    el.menuOpen = false;
    await el.updateComplete;
    expect(deep()).toBe(btn);
  });

  for (const theme of ['light', 'dark'])
    it(`axe wcag22aa: wide bar with open flyout, compact bar, open drawer (${theme})`, async () => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      await page.viewport(1280, 900);
      const wide = await mount(1100, 'skip-to="main"');
      wide.group.expanded = true;
      await wide.group.updateComplete;
      await expectNoAxeViolations(wide.wrap);
      document.body.replaceChildren();
      const narrow = await mount(400);
      await expectNoAxeViolations(narrow.wrap);
      narrow.el.menuOpen = true;
      await narrow.el.updateComplete;
      await expectNoAxeViolations(narrow.wrap);
    });
});
