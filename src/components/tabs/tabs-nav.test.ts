import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismTabs } from './prism-tabs.js';

async function mount(value = 'b') {
  const host = document.createElement('div');
  host.innerHTML = `<prism-tabs nav label="Sections" value="${value}">
    <prism-tab name="a" href="#a">Alpha</prism-tab>
    <prism-tab name="b" href="#b">Beta</prism-tab>
    <prism-tab name="c" href="#c" disabled>Gamma</prism-tab>
    <prism-tab-panel name="a">Panel A</prism-tab-panel>
  </prism-tabs>`;
  document.body.append(host);
  const el = host.querySelector('prism-tabs') as PrismTabs;
  await el.updateComplete;
  await Promise.all(el.tabs.map((t) => t.updateComplete));
  return el;
}
const link = (el: PrismTabs, name: string) =>
  el.querySelector(`prism-tab[name="${name}"]`)!.shadowRoot!.querySelector('a')!;
const settle = async (el: PrismTabs) => {
  await el.updateComplete;
  await Promise.all(el.tabs.map((t) => t.updateComplete));
};

describe('prism-tabs nav mode (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('renders links in a labelled nav, without tablist, tab roles or panels', async () => {
    const el = await mount();
    const nav = el.shadowRoot!.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Sections');
    expect(el.shadowRoot!.querySelector('[role="tablist"]')).toBeNull();
    for (const t of el.tabs) {
      expect(t.hasAttribute('aria-selected')).toBe(false);
      expect(t.hasAttribute('tabindex')).toBe(false);
    }
    expect(link(el, 'a').getAttribute('href')).toBe('#a');
    expect(link(el, 'c').hasAttribute('href')).toBe(false);
    expect(link(el, 'c').getAttribute('aria-disabled')).toBe('true');
    expect(el.querySelector('prism-tab-panel')!.getClientRects()).toHaveLength(0);
  });

  it('aria-current follows the value property only', async () => {
    const el = await mount();
    expect(link(el, 'b').getAttribute('aria-current')).toBe('page');
    expect(link(el, 'a').hasAttribute('aria-current')).toBe(false);
    el.value = 'a';
    await settle(el);
    expect(link(el, 'a').getAttribute('aria-current')).toBe('page');
    expect(link(el, 'b').hasAttribute('aria-current')).toBe(false);
    el.value = 'nope';
    await settle(el);
    expect(el.tabs.some((t) => link(el, t.name).hasAttribute('aria-current'))).toBe(false);
  });

  it('a click emits a cancelable prism-navigate and never changes the current link by itself', async () => {
    const el = await mount();
    const events: CustomEvent[] = [];
    const changes: Event[] = [];
    el.addEventListener('prism-change', (e) => changes.push(e));
    el.addEventListener('prism-navigate', (e) => {
      events.push(e as CustomEvent);
      e.preventDefault();
    });
    await userEvent.click(link(el, 'a'));
    await settle(el);
    expect(events).toHaveLength(1);
    expect(events[0]!.cancelable).toBe(true);
    expect(events[0]!.detail).toMatchObject({ href: '#a', index: 0 });
    expect(events[0]!.detail.originalEvent.defaultPrevented).toBe(true);
    expect(location.hash).not.toBe('#a');
    expect(changes).toHaveLength(0);
    expect(link(el, 'b').getAttribute('aria-current')).toBe('page');
  });

  it('links are Tab stops and Enter activates them; arrows do nothing', async () => {
    const el = await mount();
    const hrefs: string[] = [];
    el.addEventListener('prism-navigate', (e) => {
      hrefs.push((e as CustomEvent).detail.href);
      e.preventDefault();
    });
    link(el, 'a').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(el.querySelector('prism-tab[name="a"]')!.shadowRoot!.activeElement).toBe(link(el, 'a'));
    await userEvent.tab();
    expect(el.querySelector('prism-tab[name="b"]')!.shadowRoot!.activeElement).toBe(link(el, 'b'));
    await userEvent.keyboard('{Enter}');
    expect(hrefs).toEqual(['#b']);
  });

  it('switching nav off restores the tabs pattern', async () => {
    const el = await mount();
    el.nav = false;
    await settle(el);
    expect(el.shadowRoot!.querySelector('[role="tablist"]')).not.toBeNull();
    expect(el.querySelector('prism-tab[name="b"]')!.getAttribute('aria-selected')).toBe('true');
  });
});
