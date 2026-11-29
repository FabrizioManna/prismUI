import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import { expectNoAxeViolations } from '../../../test/qa/a11y.js';
import type { PrismBreadcrumb } from './prism-breadcrumb.js';

const LEVELS = ['Home', 'Products', 'Laptops', 'Gaming', 'Brand', 'Model X'];
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const events = (el: Element, name: string) => {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
};

async function mount(width: number, attrs = '', count = 4) {
  const wrap = document.createElement('div');
  wrap.style.inlineSize = `${width}px`;
  wrap.innerHTML = `<prism-breadcrumb ${attrs}>${LEVELS.slice(0, count)
    .map((l, i) => `<prism-breadcrumb-item href="#${i}">${l}</prism-breadcrumb-item>`)
    .join('')}</prism-breadcrumb>`;
  document.body.append(wrap);
  const el = wrap.querySelector('prism-breadcrumb') as PrismBreadcrumb;
  await el.updateComplete;
  await frame();
  await el.updateComplete;
  return { el, wrap, sr: el.shadowRoot! };
}
const texts = (sr: ShadowRoot) =>
  [...sr.querySelectorAll('ol > li')].map((li) =>
    [...li.querySelectorAll('a, .current, .text, [part="overflow-button"]')]
      .map((n) => (n.querySelector('[aria-hidden="true"]:not(prism-icon)') ?? n).textContent!.trim())
      .join(''),
  );

describe('prism-breadcrumb (dev tests)', () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.classList.remove('dark');
  });

  it('AC-BREADCRUMB-01: named nav, ordered list, last level is the current page', async () => {
    const { sr } = await mount(900);
    const nav = sr.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Breadcrumb');
    const ol = nav.querySelector('ol')!;
    expect([...ol.children].every((c) => c.localName === 'li')).toBe(true);
    expect(texts(sr)).toEqual(['Home', 'Products', 'Laptops', 'Gaming']);
    const cur = sr.querySelector('[aria-current="page"]')!;
    expect(cur.textContent!.trim()).toBe('Gaming');
    expect(cur.localName).toBe('span');
    expect(sr.querySelectorAll('a[href]').length).toBe(3);
  });

  it('`current` on an item wins over the last; current-as-link keeps a link with aria-current', async () => {
    const { el, sr } = await mount(900);
    el.querySelectorAll('prism-breadcrumb-item')[1]!.setAttribute('current', '');
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
    expect(sr.querySelector('[aria-current="page"]')!.textContent!.trim()).toBe('Products');
    el.currentAsLink = true;
    await el.updateComplete;
    const a = sr.querySelector('[aria-current="page"]')!;
    expect(a.localName).toBe('a');
    expect(a.getAttribute('href')).toBe('#1');
  });

  it('AC-BREADCRUMB-02: separators are aria-hidden (none before the first level); custom separator text', async () => {
    const { el, sr } = await mount(900);
    const seps = [...sr.querySelectorAll('[part="separator"]')];
    expect(seps.length).toBe(3);
    expect(seps.every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(true);
    el.separator = 'slash';
    await el.updateComplete;
    expect(sr.querySelector('[part="separator"]')!.textContent!.trim()).toBe('/');
    el.insertAdjacentHTML('beforeend', '<span slot="separator">›</span>');
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
    expect([...sr.querySelectorAll('[part="separator"]')].map((s) => s.textContent!.trim())).toEqual(['›', '›', '›']);
  });

  it('AC-BREADCRUMB-03 + CTRL: max-items=3 with 6 levels → first, "…", last two; "…" requests opening, aria-expanded follows overflow-open', async () => {
    const { el, sr } = await mount(900, 'max-items="3"', 6);
    expect(texts(sr)).toEqual(['Home', '…', 'Brand', 'Model X']);
    const btn = sr.querySelector<HTMLButtonElement>('[part="overflow-button"]')!;
    expect(btn.getAttribute('aria-label')).toBe('Show full path');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    const opens = events(el, 'prism-open-request');
    btn.click();
    expect(opens.length).toBe(1);
    expect(opens[0]!.target).toBe(el);
    expect(opens[0]!.cancelable).toBe(true);
    await el.updateComplete;
    expect(el.overflowOpen).toBe(false);
    await new Promise((r) => setTimeout(r, 0));
    const notes = events(el, 'prism-open');
    el.overflowOpen = true;
    await el.updateComplete;
    const menu = sr.querySelector('prism-menu')!;
    await menu.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect([...menu.querySelectorAll('prism-menu-item')].map((i) => i.textContent!.trim())).toEqual([
      'Products',
      'Laptops',
      'Gaming',
    ]);
    expect(notes.map((e) => e.detail)).toEqual([{ reason: 'property' }]);
  });

  it('choosing a hidden level emits cancelable prism-navigate { href, index } and a close request', async () => {
    const { el, sr } = await mount(900, 'max-items="3" overflow-open', 6);
    const menu = sr.querySelector('prism-menu')!;
    await menu.updateComplete;
    const navs = events(el, 'prism-navigate');
    const closes = events(el, 'prism-close-request');
    el.addEventListener('prism-navigate', (e) => e.preventDefault());
    (menu.querySelectorAll('prism-menu-item')[1] as HTMLElement).click();
    await el.updateComplete;
    expect(navs.map((e) => [e.detail.href, e.detail.index])).toEqual([['#2', 2]]);
    expect(navs[0]!.cancelable).toBe(true);
    expect(closes.at(-1)!.detail.reason).toBe('select');
    expect(location.hash).not.toBe('#2');
  });

  it('link activation emits cancelable prism-navigate { href, index, originalEvent }', async () => {
    const { el, sr } = await mount(900);
    const navs = events(el, 'prism-navigate');
    el.addEventListener('prism-navigate', (e) => e.preventDefault());
    sr.querySelectorAll<HTMLAnchorElement>('a')[1]!.click();
    expect(navs[0]!.detail).toMatchObject({ href: '#1', index: 1 });
    expect(navs[0]!.detail.originalEvent).toBeInstanceOf(MouseEvent);
    expect(location.hash).not.toBe('#1');
  });

  it('AC-BREADCRUMB-04: below compact-below mobile="back" shows only the parent link, ≥ 44px, named "Back to …"', async () => {
    const { sr } = await mount(360);
    const links = sr.querySelectorAll('a');
    expect(links.length).toBe(1);
    const a = links[0]!;
    expect(a.getAttribute('href')).toBe('#2');
    expect(a.querySelector('.sr-only')!.textContent).toBe('Back to Laptops');
    expect(a.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(sr.querySelector('[aria-current]')).toBeNull();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });

  it('compact mobile="collapsed": first + "…" + current', async () => {
    const { sr } = await mount(360, 'mobile="collapsed"', 6);
    expect(texts(sr)).toEqual(['Home', '…', 'Model X']);
    expect(
      sr.querySelector<HTMLElement>('[part="overflow-button"]')!.getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44);
  });

  it('`items` property instead of children; container growth shows the full path', async () => {
    const wrap = document.createElement('div');
    wrap.style.inlineSize = '360px';
    document.body.append(wrap);
    const el = document.createElement('prism-breadcrumb') as PrismBreadcrumb;
    el.items = [{ label: 'Home', href: '/' }, { label: 'Docs', href: '/docs' }, { label: 'API' }];
    wrap.append(el);
    await el.updateComplete;
    await frame();
    await el.updateComplete;
    expect(texts(el.shadowRoot!)).toEqual(['Docs']);
    wrap.style.inlineSize = '800px';
    await frame();
    await el.updateComplete;
    expect(texts(el.shadowRoot!)).toEqual(['Home', 'Docs', 'API']);
  });

  it('a refused request does not leak its reason into a later programmatic change', async () => {
    const { el, sr } = await mount(900, 'max-items="3"', 6);
    sr.querySelector<HTMLButtonElement>('[part="overflow-button"]')!.click();
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    const notes = events(el, 'prism-open');
    el.overflowOpen = true;
    await el.updateComplete;
    expect(notes[0]!.detail).toEqual({ reason: 'property' });
  });

  it('keyboard: Tab reaches each link and "…"', async () => {
    const { sr } = await mount(900, 'max-items="3"', 6);
    const before = document.createElement('button');
    before.textContent = 'b';
    document.body.prepend(before);
    before.focus();
    await userEvent.tab();
    expect(sr.activeElement?.textContent?.trim()).toBe('Home');
    await userEvent.tab();
    expect(sr.activeElement?.getAttribute('part')).toBe('overflow-button');
  });

  for (const theme of ['light', 'dark'])
    it(`axe wcag22aa: full, collapsed with open menu, compact back (${theme})`, async () => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      const a = await mount(900);
      await expectNoAxeViolations(a.wrap);
      document.body.replaceChildren();
      const b = await mount(900, 'max-items="3" overflow-open', 6);
      await b.sr.querySelector('prism-menu')!.updateComplete;
      await expectNoAxeViolations(b.wrap);
      document.body.replaceChildren();
      const c = await mount(360);
      await expectNoAxeViolations(c.wrap);
    });
});
