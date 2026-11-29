import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { userEvent, page as vpage } from 'vitest/browser';
import './define.js';
import type { PrismPagination } from './prism-pagination.js';

async function mount(attrs: string) {
  const host = document.createElement('div');
  host.innerHTML = `<prism-pagination ${attrs}></prism-pagination>`;
  document.body.append(host);
  const el = host.querySelector('prism-pagination') as PrismPagination;
  await el.updateComplete;
  return el;
}
const q = (el: PrismPagination, sel: string) => el.shadowRoot!.querySelector<HTMLElement>(sel);
const qa = (el: PrismPagination, sel: string) => Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>(sel));
function record(el: HTMLElement, name: string) {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
}

describe('prism-pagination (dev tests)', () => {
  beforeEach(async () => {
    await vpage.viewport(1024, 768);
  });
  afterEach(async () => {
    document.body.replaceChildren();
    await vpage.viewport(1024, 768);
  });

  it('AC-PAGINATION-01 named nav landmark, current page from the property, ellipsis hidden', async () => {
    const el = await mount('page="5" page-count="10"');
    const nav = q(el, 'nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Pagination');
    expect(q(el, '[aria-current="page"]')!.textContent!.trim()).toBe('5');
    expect(qa(el, '[part~="page"]').map((b) => b.textContent!.trim())).toEqual(['1', '4', '5', '6', '10']);
    expect(qa(el, '[part="ellipsis"]').every((e) => e.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(q(el, '[part="next"]')!.getAttribute('aria-label')).toBe('Next page');
  });

  it('AC-PAGINATION-02 next emits prism-page-change and the current page waits for the owner', async () => {
    const el = await mount('page="3" page-count="10"');
    const ev = record(el, 'prism-page-change');
    await userEvent.click(q(el, '[part="next"]')!);
    await el.updateComplete;
    expect(ev).toHaveLength(1);
    expect(ev[0]!.detail).toEqual({ page: 4, previousPage: 3 });
    expect(ev[0]!.cancelable).toBe(false);
    expect(el.page).toBe(3);
    expect(q(el, '[aria-current="page"]')!.textContent!.trim()).toBe('3');
    el.page = 4;
    await el.updateComplete;
    expect(q(el, '[aria-current="page"]')!.textContent!.trim()).toBe('4');
  });

  it('AC-PAGINATION-03 next on the last page is aria-disabled, focusable and silent', async () => {
    const el = await mount('page="10" page-count="10"');
    const ev = record(el, 'prism-page-change');
    const next = q(el, '[part="next"]')!;
    expect(next.getAttribute('aria-disabled')).toBe('true');
    next.focus();
    expect(el.shadowRoot!.activeElement).toBe(next);
    next.click(); // Playwright refuses to click aria-disabled controls; the DOM click is what a user agent sends.
    expect(ev).toHaveLength(0);
  });

  it('AC-PAGINATION-04 rows per page emits prism-page-size-change with page 1', async () => {
    const el = await mount('page="4" total-items="200" page-size="20" page-sizes="10,20,50"');
    const ev = record(el, 'prism-page-size-change');
    const select = q(el, '[part="page-size"]')!;
    select.dispatchEvent(new CustomEvent('prism-change', { detail: { value: '50' }, bubbles: true, composed: true }));
    expect(ev).toHaveLength(1);
    expect(ev[0]!.detail).toEqual({ pageSize: 50, previousPageSize: 20, page: 1 });
    expect(ev[0]!.cancelable).toBe(false);
    expect(el.pageSize).toBe(20);
  });

  it('AC-PAGINATION-05 go to page out of range emits prism-invalid and no page change', async () => {
    const el = await mount('page="2" page-count="10" show-jump');
    const pages = record(el, 'prism-page-change');
    const invalid = record(el, 'prism-invalid');
    const input = q(el, '[part="jump"]') as HTMLInputElement;
    await userEvent.type(input, '12{Enter}');
    expect(invalid).toHaveLength(1);
    expect(invalid[0]!.detail).toMatchObject({ input: '12', reason: 'range' });
    expect(pages).toHaveLength(0);
    await userEvent.clear(input);
    await userEvent.type(input, '7{Enter}');
    expect(pages.map((e) => e.detail)).toEqual([{ page: 7, previousPage: 2 }]);
  });

  it('AC-PAGINATION-06 at 360px the variant is simple with 44px controls', async () => {
    await vpage.viewport(360, 640);
    const el = await mount('page="3" page-count="12"');
    await el.updateComplete;
    expect(qa(el, '[part~="page"]')).toHaveLength(0);
    expect(q(el, '[part="summary"]')!.textContent!.trim()).toBe('Page 3 of 12');
    for (const b of [q(el, '[part="prev"]')!, q(el, '[part="next"]')!]) {
      const r = b.getBoundingClientRect();
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
    }
  });

  it('focus stays on the activated control; if it disappears it moves to the current page', async () => {
    const el = await mount('page="1" page-count="10"');
    el.addEventListener('prism-page-change', (e) => (el.page = (e as CustomEvent).detail.page));
    await userEvent.click(q(el, '[part="next"]')!);
    await el.updateComplete;
    expect(el.shadowRoot!.activeElement).toBe(q(el, '[part="next"]'));
    await userEvent.click(q(el, '[data-key="p2"]')!);
    el.page = 9;
    await el.updateComplete;
    expect(el.shadowRoot!.activeElement?.textContent?.trim()).toBe('9');
  });

  it('href-template renders links; a click emits page-change then a cancelable prism-navigate', async () => {
    const el = await mount('page="2" page-count="5" href-template="#p={page}"');
    const pages = record(el, 'prism-page-change');
    const navs: CustomEvent[] = [];
    el.addEventListener('prism-navigate', (e) => {
      navs.push(e as CustomEvent);
      e.preventDefault();
    });
    const link = q(el, '[data-key="p3"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('#p=3');
    await userEvent.click(link);
    expect(pages.map((e) => e.detail)).toEqual([{ page: 3, previousPage: 2 }]);
    expect(navs).toHaveLength(1);
    expect(navs[0]!.cancelable).toBe(true);
    expect(navs[0]!.detail.href).toBe('#p=3');
    expect(location.hash).not.toBe('#p=3');
  });

  it('page count from total-items and page-size', async () => {
    const el = await mount('page="1" total-items="95" page-size="10"');
    expect(el.pages).toBe(10);
  });
});
