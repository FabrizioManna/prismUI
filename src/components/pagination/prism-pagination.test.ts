/**
 * QA tests — prism-pagination (ux-spec v0.5 §6.7; attribute names from the ux-spec: page-count, page-sizes,
 * sibling-count, show-page-size). Events: src/core/events.ts @02a9fc6 + ux-spec §6.7:
 * prism-page-change {page, previousPage} and prism-page-size-change {pageSize, previousPageSize, page: 1} (NOT cancelable),
 * prism-invalid {input} for an out-of-range "Vai a", prism-navigate {href} (cancelable) after the page-change with href-template.
 * Controlled/stateless: `page` and `page-size` change only when the owner sets them.
 * Mobile: the viewport is set BEFORE the mount (WebKit does not re-evaluate stylesheet media queries after a resize).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent, page as bpage } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  parts,
  partMaybe,
  $$,
  flatText,
  recordEvents,
  EV,
  consumer,
  axInfo,
  requireChromium,
  baselineSuite,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectNotCancelable,
  expectCancelableRequest,
  expectEventContract,
  expectNoPageHorizontalScroll,
} from '../../../test/qa/index';

type PagEl = HTMLElement & { page: number; pageSize: number };
const basic = (extra: { page?: number; count?: number } = {}) =>
  html`<prism-pagination page=${extra.page ?? 3} page-count=${extra.count ?? 12}></prism-pagination>`;
const it_ = { lang: 'it' } as const;
const current = (el: Element) => $$<HTMLElement>(el, '[aria-current="page"]');
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);
const byLabel = (el: Element, label: string) =>
  $$<HTMLElement>(el, 'button, a, [role="link"]').find((b) => b.getAttribute('aria-label') === label)!;

baselineSuite({
  tag: 'prism-pagination',
  id: 'PAGINATION',
  focusable: true,
  render: () => fixture(basic(), it_),
  touchTargets: (h) => $$(h, 'button, a, [role="link"]'),
});

describe('prism-pagination', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-PAGINATION-01 nav landmark named "Paginazione"; only the current page has aria-current="page"; full names on the controls; ellipsis aria-hidden', async (ctx) => {
    const el = await fixture<PagEl>(basic(), it_);
    const nav = part(el, 'base');
    expect(nav.localName).toBe('nav');
    expect(nav.getAttribute('aria-label')).toBe('Paginazione');
    const cur = current(el);
    expect(cur.length).toBe(1);
    expect(cur[0]!.getAttribute('aria-label')).toBe('Pagina 3');
    expect(byLabel(el, 'Pagina successiva')).toBeTruthy();
    expect(byLabel(el, 'Pagina precedente')).toBeTruthy();
    for (const e of parts(el, 'ellipsis')) expect(e.getAttribute('aria-hidden')).toBe('true');
    requireChromium(ctx);
    const ax = await axInfo(nav);
    expect(ax.role).toBe('navigation');
    expect(ax.name).toBe('Paginazione');
  });

  it('AC-PAGINATION-02 "Pagina successiva" with page=3 emits prism-page-change {page: 4, previousPage: 3} (not cancelable); aria-current stays on 3 until the owner sets page', async () => {
    const el = await fixture<PagEl>(basic(), it_);
    const rec = recordEvents();
    await userEvent.click(byLabel(el, 'Pagina successiva'));
    await settle();
    const r = own(rec, el, EV.pageChange);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ page: 4, previousPage: 3 });
    expectNotCancelable(r[0]);
    expect(el.page, 'controlled: page unchanged').toBe(3);
    expect(current(el)[0]!.getAttribute('aria-label')).toBe('Pagina 3');
    expectEventContract(rec.log);
    await setProps(el, { page: 4 });
    expect(current(el)[0]!.getAttribute('aria-label')).toBe('Pagina 4');
  });

  it('AC-PAGINATION-02b a page number and "Pagina precedente" propose their page; the current page emits nothing', async () => {
    const el = await fixture<PagEl>(basic(), it_);
    const rec = recordEvents();
    await userEvent.click(byLabel(el, 'Pagina 12'));
    await userEvent.click(byLabel(el, 'Pagina precedente'));
    await userEvent.click(byLabel(el, 'Pagina 3'));
    await settle();
    expect(own(rec, el, EV.pageChange).map((r) => r.detail)).toEqual([
      { page: 12, previousPage: 3 },
      { page: 2, previousPage: 3 },
    ]);
    expect(el.page).toBe(3);
  });

  it('AC-PAGINATION-03 on the last page "Successiva" has aria-disabled=true, stays focusable and emits nothing (same for "Precedente" on page 1)', async () => {
    for (const [p, label] of [
      [12, 'Pagina successiva'],
      [1, 'Pagina precedente'],
    ] as const) {
      const el = await fixture<PagEl>(basic({ page: p }), it_);
      const b = byLabel(el, label);
      expect(b.getAttribute('aria-disabled'), label).toBe('true');
      expect((b as HTMLButtonElement).disabled ?? false, 'not natively disabled (must stay focusable)').toBe(false);
      b.focus();
      expect(deepActiveElement()).toBe(b);
      const rec = recordEvents();
      await press('Enter');
      await press('Space');
      await userEvent.click(b, { force: true });
      await settle();
      expect(own(rec, el, EV.pageChange).length, label).toBe(0);
      cleanupFixtures();
    }
  });

  it('AC-PAGINATION-04 choosing 25 rows per page emits prism-page-size-change {pageSize: 25, previousPageSize: 10, page: 1} (not cancelable); page-size and page stay until the owner sets them', async () => {
    const el = await fixture<PagEl>(
      html`<prism-pagination page="5" page-count="12" page-size="10" page-sizes="10,25,50" show-page-size></prism-pagination>`,
      it_,
    );
    const sel = part(el, 'page-size');
    const leaked: Event[] = [];
    el.addEventListener(EV.change, (e) => leaked.push(e));
    const rec = recordEvents();
    part(sel, 'combobox').focus();
    await press('ArrowDown');
    await settle();
    await press('ArrowDown');
    await press('Enter');
    await settle();
    const r = own(rec, el, EV.pageSizeChange);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toEqual({ pageSize: 25, previousPageSize: 10, page: 1 });
    expectNotCancelable(r[0]);
    expect(el.pageSize).toBe(10);
    expect(el.page).toBe(5);
    expect(own(rec, el, EV.pageChange).length, 'no separate page-change').toBe(0);
    expect(leaked.length, 'the inner select prism-change does not leak out of the pagination').toBe(0);
    expect(flatText(part(sel, 'display-value'))).toBe('10');
  });

  it('AC-PAGINATION-05 "Vai a" beyond page-count emits prism-invalid {input} and no prism-page-change; a valid value emits page-change on commit', async () => {
    const el = await fixture<PagEl>(html`<prism-pagination page="3" page-count="12" show-jump></prism-pagination>`, it_);
    const input = part<HTMLInputElement>(el, 'jump');
    const rec = recordEvents();
    await userEvent.click(input);
    await userEvent.keyboard('99{Enter}');
    await settle();
    const inv = own(rec, el, EV.invalid);
    expect(inv.length).toBe(1);
    expect(inv[0]!.detail).toMatchObject({ input: '99' });
    expectNotCancelable(inv[0]);
    expect(own(rec, el, EV.pageChange).length).toBe(0);
    await userEvent.clear(input);
    await userEvent.keyboard('0{Enter}');
    await settle();
    expect(own(rec, el, EV.invalid).length, '0 is out of range too').toBe(2);
    await userEvent.clear(input);
    await userEvent.keyboard('7{Enter}');
    await settle();
    expect(own(rec, el, EV.pageChange).map((r) => r.detail)).toEqual([{ page: 7, previousPage: 3 }]);
    expect(el.page).toBe(3);
  });

  it('AC-PAGINATION-06 at 360px (viewport set before mount) the variant is simple ("Pagina 3 di 12") and the buttons are >= 44x44', async (ctx) => {
    requireChromium(ctx); // touch/pointer: coarse emulation
    await useMobile();
    await bpage.viewport(360, 800);
    const el = await fixture<PagEl>(basic(), it_);
    expect(parts(el, 'page').length, 'no page numbers in simple').toBe(0);
    expect(flatText(part(el, 'summary'))).toBe('Pagina 3 di 12');
    for (const b of $$(el, 'button')) expectTargetAtLeast(b, 44, b.getAttribute('aria-label') ?? 'button');
    expectNoPageHorizontalScroll();
  });

  it('PAGINATION-SIMPLE-ALL-BROWSERS at 360px the simple variant fits without horizontal scroll (no touch emulation)', async () => {
    await bpage.viewport(360, 800);
    const el = await fixture<PagEl>(
      html`<prism-pagination page="3" page-count="12" show-page-size show-jump></prism-pagination>`,
      it_,
    );
    expect(parts(el, 'page').length).toBe(0);
    expectNoPageHorizontalScroll();
    for (const b of $$(el, 'button')) {
      const r = b.getBoundingClientRect();
      expect(r.width).toBeGreaterThanOrEqual(43.5);
      expect(r.height).toBeGreaterThanOrEqual(43.5);
    }
  });

  it('PAGINATION-CTRL setting page / page-size via property emits no events; with an owner the current page follows', async () => {
    const el = await fixture<PagEl>(basic(), it_);
    const rec = recordEvents();
    await setProps(el, { page: 7 });
    await setProps(el, { pageSize: 25 });
    expect(own(rec, el, EV.pageChange).length + own(rec, el, EV.pageSizeChange).length).toBe(0);
    expect(current(el)[0]!.getAttribute('aria-label')).toBe('Pagina 7');
    consumer(el, EV.pageChange, (t, d) => {
      (t as PagEl).page = d.page;
    });
    await userEvent.click(byLabel(el, 'Pagina successiva'));
    await settle();
    expect(el.page).toBe(8);
    expect(current(el)[0]!.getAttribute('aria-label')).toBe('Pagina 8');
  });

  it('KEYBOARD Tab goes through prev → pages → next; Enter on a page proposes it; focus stays on the used control after the owner updates page', async () => {
    const el = await fixture<PagEl>(basic(), it_);
    const { before } = addSentinels(el);
    consumer(el, EV.pageChange, (t, d) => {
      (t as PagEl).page = d.page;
    });
    before.focus();
    await tab();
    expect(deepActiveElement()?.getAttribute('aria-label')).toBe('Pagina precedente');
    const order: string[] = [];
    for (let i = 0; i < 12; i++) {
      const a = deepActiveElement();
      if (!a || !el.shadowRoot!.contains(a)) break;
      order.push(a.getAttribute('aria-label') ?? '');
      await tab();
    }
    expect(order[0]).toBe('Pagina precedente');
    expect(order[order.length - 1]).toBe('Pagina successiva');
    const next = byLabel(el, 'Pagina successiva');
    next.focus();
    await press('Enter');
    await settle();
    expect(el.page).toBe(4);
    expect(deepActiveElement()?.getAttribute('aria-label'), 'focus stays on "successiva"').toBe('Pagina successiva');
  });

  it('PAGINATION-HREF with href-template the controls are links; a click emits prism-page-change THEN prism-navigate {href} (cancelable); page unchanged', async () => {
    const el = await fixture<PagEl>(
      html`<prism-pagination page="3" page-count="12" href-template="?qa-page={page}"></prism-pagination>`,
      it_,
    );
    // always cancel: the test frame must not navigate
    el.addEventListener(EV.navigate, (e) => e.preventDefault());
    const next = byLabel(el, 'Pagina successiva');
    expect(next.localName).toBe('a');
    expect(next.getAttribute('href')).toBe('?qa-page=4');
    const rec = recordEvents();
    const href0 = location.href;
    await userEvent.click(next);
    await settle();
    const seq = rec.log.filter((r) => r.target === el && [EV.pageChange, EV.navigate].includes(r.type as never)).map((r) => r.type);
    expect(seq).toEqual([EV.pageChange, EV.navigate]);
    expect(rec.last(EV.navigate)!.detail).toMatchObject({ href: '?qa-page=4' });
    expectCancelableRequest(rec.last(EV.navigate));
    expect(rec.last(EV.navigate)!.event.defaultPrevented).toBe(true);
    expect(location.href, 'navigation cancelled').toBe(href0);
    expect(el.page).toBe(3);
    expectEventContract(rec.log);
  });

  it('PAGINATION-HREF-EDGE with href-template the disabled edge is a non-navigating link (aria-disabled, focusable, no events)', async () => {
    const el = await fixture<PagEl>(
      html`<prism-pagination page="12" page-count="12" href-template="?qa-page={page}"></prism-pagination>`,
      it_,
    );
    el.addEventListener(EV.navigate, (e) => e.preventDefault());
    const next = byLabel(el, 'Pagina successiva');
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(next.hasAttribute('href')).toBe(false);
    next.focus();
    expect(deepActiveElement()).toBe(next);
    const rec = recordEvents();
    await userEvent.click(next, { force: true });
    await settle();
    expect(own(rec, el, EV.pageChange).length + own(rec, el, EV.navigate).length).toBe(0);
  });

  it('PAGINATION-SIBLINGS sibling-count=2 shows two pages on each side of the current one, first and last, ellipses elsewhere', async () => {
    const el = await fixture<PagEl>(html`<prism-pagination page="6" page-count="12" sibling-count="2"></prism-pagination>`, it_);
    const nums = parts(el, 'page').map((p) => Number(flatText(p)));
    expect(nums).toEqual([1, 4, 5, 6, 7, 8, 12]);
    expect(parts(el, 'ellipsis').length).toBe(2);
    expect(partMaybe(el, 'first'), 'no first/last without show-first-last').toBeNull();
  });
});
