/**
 * QA tests — prism-card (ux-spec v0.5 §6.1, architecture §6.18). Events: src/core/events.ts @02a9fc6.
 * Controlled: selectable → prism-change {selected} (NOT cancelable), state follows `selected`;
 * interactive → prism-navigate {href} (cancelable: a SPA router calls preventDefault()).
 * STATUS: not executable until src/components/card/define.ts exists.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import { userEvent, page } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  partMaybe,
  recordEvents,
  EV,
  axInfo,
  requireChromium,
  baselineSuite,
  addSentinels,
  tab,
  deepActiveElement,
  containsDeep,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectNotCancelable,
  expectEventContract,
  expectNoPageHorizontalScroll,
} from '../../../test/qa/index';

type CardEl = HTMLElement & { selected: boolean };
const interactive = () => html`<prism-card href="#qa-dettaglio" interactive>
  <span slot="heading">Appartamento a Trastevere</span>
  <p>Due camere, terzo piano.</p>
  <button slot="footer" type="button" data-qa="fav">Preferito</button>
  <button slot="footer" type="button" data-qa="share">Condividi</button>
</prism-card>`;
const selectable = () => html`<prism-card selectable><span slot="heading">Piano Pro</span><p>29 € al mese</p></prism-card>`;
const mainLink = (c: Element) => (c.shadowRoot!.querySelector('a[href]') ?? c.querySelector('a[href]')) as HTMLAnchorElement;
const checkbox = (c: Element) => part(c, 'selection');

baselineSuite({
  tag: 'prism-card',
  id: 'CARD',
  focusable: true,
  render: () => fixture(interactive(), { lang: 'it' }),
  touchTargets: (h) => Array.from(h.querySelectorAll('[slot="footer"]')),
});

describe('prism-card', () => {
  afterEach(async () => {
    cleanupFixtures();
    vi.restoreAllMocks();
    await useDesktop();
  });

  it('AC-CARD-01 interactive: one main focusable (the heading link); clicking an empty area activates it (prism-navigate {href}, cancelable)', async () => {
    const c = await fixture(interactive());
    const link = mainLink(c);
    expect(link, 'main link').toBeTruthy();
    const { before } = addSentinels(c);
    before.focus();
    await tab();
    expect(containsDeep(link, deepActiveElement()) || deepActiveElement() === link).toBe(true);
    const rec = recordEvents();
    c.addEventListener(EV.navigate, (e) => e.preventDefault());
    const r = c.getBoundingClientRect();
    await userEvent.click(c, { position: { x: r.width - 8, y: r.height / 2 } });
    await settle();
    expect(rec.last(EV.navigate)?.detail).toMatchObject({ href: '#qa-dettaglio' });
    expectCancelableRequest(rec.last(EV.navigate));
    expect(c.shadowRoot!.querySelector('[role="button"]'), 'no role=button on the whole card').toBeNull();
    expect(c.getAttribute('role')).not.toBe('button');
  });

  it('AC-CARD-02 footer buttons stay reachable with Tab and clicking them does not activate the main link', async () => {
    const c = await fixture(interactive());
    const { before } = addSentinels(c);
    before.focus();
    await tab();
    await tab();
    expect(document.activeElement).toBe(c.querySelector('[data-qa="fav"]'));
    await tab();
    expect(document.activeElement).toBe(c.querySelector('[data-qa="share"]'));
    const rec = recordEvents();
    await userEvent.click(c.querySelector('[data-qa="fav"]')!);
    await settle();
    expect(rec.count(EV.navigate)).toBe(0);
  });

  it('AC-CARD-03 selectable: tapping the checkbox emits prism-change {selected: true} (not cancelable); selected only when `selected` becomes true; checkbox name = card title', async (ctx) => {
    const c = await fixture<CardEl>(selectable());
    const rec = recordEvents();
    const cb = checkbox(c);
    await userEvent.click(cb.shadowRoot ? (cb.shadowRoot.querySelector('label, input') as HTMLElement) : cb, { force: true });
    await settle();
    const ch = rec.of(EV.change).filter((r) => r.target === c);
    expect(ch.length).toBe(1);
    expect(ch[0]!.detail).toMatchObject({ selected: true });
    expectNotCancelable(ch[0]);
    expect(c.selected).toBe(false);
    expect(c.hasAttribute('selected')).toBe(false);
    await setProps(c, { selected: true });
    expect((cb as any).checked ?? cb.getAttribute('aria-checked') === 'true').toBe(true);
    expectEventContract(rec.log);
    requireChromium(ctx);
    const input = (cb.shadowRoot?.querySelector('input') ?? cb) as Element;
    expect((await axInfo(input)).name).toBe('Piano Pro');
  });

  it('AC-CARD-04 at 360px single column, no horizontal page scroll, horizontal orientation falls back to vertical, actions >= 44x44', async () => {
    await useMobile();
    await page.viewport(360, 800);
    const c = await fixture(html`<prism-card orientation="horizontal" interactive href="#x">
      <img slot="media" alt="" width="200" height="120" />
      <span slot="heading">Titolo</span><p>Testo</p>
      <button slot="footer" type="button">Azione</button>
    </prism-card>`);
    expectNoPageHorizontalScroll();
    const media = c.querySelector('[slot="media"]')!.getBoundingClientRect();
    const body = (partMaybe(c, 'body') ?? partMaybe(c, 'header'))!.getBoundingClientRect();
    expect(body.top, 'vertical stack on mobile').toBeGreaterThanOrEqual(media.bottom - 1);
    expectTargetAtLeast(c.querySelector('[slot="footer"]')!, 44, 'footer action');
  });

  it('CARD-HEADING real heading with configurable heading-level', async () => {
    const c = await fixture(html`<prism-card heading-level="3"><span slot="heading">Titolo</span></prism-card>`);
    const h = part(c, 'header').querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]')!;
    expect(h).not.toBeNull();
    expect(h.localName === 'h3' || h.getAttribute('aria-level') === '3').toBe(true);
  });
});
