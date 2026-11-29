/**
 * QA tests — prism-tabs nav mode (commit 95b6e00). Criteria AC-TABS-09..14 are QA supplementary criteria (not in
 * ux-spec v0.5): test-plan.md §10 "Criteri supplementari QA". Nav mode is NOT the APG Tabs pattern: links in a
 * labelled <nav>, aria-current="page" follows `value`; activation emits prism-navigate { href, originalEvent, index }
 * (cancelable), never prism-change; `value` changes only when the owner sets it.
 * Navigation is always cancelled in these tests (the test frame must not navigate). Mobile: viewport set BEFORE mount.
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
  partMaybe,
  recordEvents,
  EV,
  consumer,
  axInfo,
  requireChromium,
  tab,
  press,
  addSentinels,
  deepActiveElement,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectEventContract,
  expectNoAxeViolations,
  expectNoPageHorizontalScroll,
  expectVisibleFocusRing,
} from '../../../test/qa/index';

type TabsEl = HTMLElement & { value: string };
const it_ = { lang: 'it' } as const;
const navTabs = (value = 'profilo', mobile = 'scroll') =>
  fixture<TabsEl>(
    html`<prism-tabs nav label="Sezioni account" value=${value} mobile=${mobile}>
      <prism-tab name="profilo" href="#qa-profilo">Profilo</prism-tab>
      <prism-tab name="sicurezza" href="#qa-sicurezza">Sicurezza</prism-tab>
      <prism-tab name="fatture" href="#qa-fatture">Fatture</prism-tab>
      <prism-tab name="archivio" href="#qa-archivio" disabled>Archivio</prism-tab>
      <prism-tab-panel name="profilo">Pannello profilo</prism-tab-panel>
    </prism-tabs>`,
    it_,
  );
const link = (el: Element, name: string) => el.querySelector(`prism-tab[name="${name}"]`)!.shadowRoot!.querySelector('a')!;
const currentNames = (el: Element) =>
  Array.from(el.querySelectorAll('prism-tab'))
    .filter((t) => t.shadowRoot!.querySelector('a')!.getAttribute('aria-current') === 'page')
    .map((t) => t.getAttribute('name'));
const cancelAll = (el: Element) => el.addEventListener(EV.navigate, (e) => e.preventDefault());
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);

describe('prism-tabs · nav mode (AC-TABS-09..14, QA supplementary)', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-TABS-00-NAV axe wcag22aa: no serious/critical violations, desktop and mobile 390x844 (viewport before mount)', async () => {
    let el = await navTabs();
    await expectNoAxeViolations(el.parentElement!);
    cleanupFixtures();
    await useMobile();
    el = await navTabs();
    await expectNoAxeViolations(el.parentElement!);
  });

  it('AC-TABS-09 nav: real links inside a <nav> named by label; no tablist/tab/tabpanel roles, no aria-selected, panels not shown', async (ctx) => {
    const el = await navTabs();
    const nav = part(el, 'tablist');
    expect(nav.localName).toBe('nav');
    expect(nav.getAttribute('aria-label')).toBe('Sezioni account');
    expect(el.shadowRoot!.querySelector('[role="tablist"]')).toBeNull();
    for (const t of el.querySelectorAll('prism-tab')) {
      expect(t.hasAttribute('aria-selected')).toBe(false);
      expect(t.getAttribute('role')).toBeNull();
    }
    expect(link(el, 'sicurezza').getAttribute('href')).toBe('#qa-sicurezza');
    const panel = el.querySelector<HTMLElement>('prism-tab-panel')!;
    expect(panel.getBoundingClientRect().height, 'panels are not shown in nav mode').toBe(0);
    requireChromium(ctx);
    expect((await axInfo(nav)).role).toBe('navigation');
    expect((await axInfo(link(el, 'profilo'))).role).toBe('link');
    expect((await axInfo(el.querySelector('prism-tab')!)).role).not.toBe('tab');
  });

  it('AC-TABS-10 aria-current="page" only on the link of `value`; it follows `value` set by the owner; empty or unknown value → no current link', async () => {
    const el = await navTabs('sicurezza');
    expect(currentNames(el)).toEqual(['sicurezza']);
    await setProps(el, { value: 'fatture' });
    expect(currentNames(el)).toEqual(['fatture']);
    await setProps(el, { value: '' });
    expect(currentNames(el)).toEqual([]);
    await setProps(el, { value: 'inesistente' });
    expect(currentNames(el)).toEqual([]);
  });

  it('AC-TABS-11 click on a link emits prism-navigate {href, originalEvent, index} (cancelable); with preventDefault there is no navigation; no prism-change; value unchanged', async () => {
    const el = await navTabs();
    cancelAll(el);
    const hash0 = location.hash;
    const rec = recordEvents();
    await userEvent.click(link(el, 'fatture'));
    await settle();
    const r = own(rec, el, EV.navigate);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ href: '#qa-fatture', index: 2 });
    expect(r[0]!.detail.originalEvent).toBeInstanceOf(Event);
    expectCancelableRequest(r[0]);
    expect(r[0]!.event.defaultPrevented).toBe(true);
    expect(location.hash, 'navigation cancelled').toBe(hash0);
    expect(rec.count(EV.change)).toBe(0);
    expect(el.value).toBe('profilo');
    expect(currentNames(el)).toEqual(['profilo']);
    expectEventContract(rec.log);
  });

  it('AC-TABS-11b an SPA owner cancels prism-navigate and sets value: aria-current moves, still no prism-change', async () => {
    const el = await navTabs();
    const rec = recordEvents();
    consumer(el, EV.navigate, (t, d, e) => {
      e.preventDefault();
      t.value = ['profilo', 'sicurezza', 'fatture', 'archivio'][d.index]!;
    });
    await userEvent.click(link(el, 'sicurezza'));
    await settle();
    expect(currentNames(el)).toEqual(['sicurezza']);
    expect(rec.count(EV.change)).toBe(0);
  });

  it('AC-TABS-12 a disabled link stays focusable like in the pagination (Manager decision N-2a): aria-disabled="true", role="link", tabindex="0", no href; reachable with Tab; click, Enter and Space emit nothing and do not navigate; axe ok', async (ctx) => {
    const el = await navTabs();
    // safety net only: the test frame must never navigate (the assertions below require no prism-navigate at all)
    cancelAll(el);
    const tabEl = el.querySelector('prism-tab[name="archivio"]')!;
    const d = tabEl.shadowRoot!.querySelector<HTMLElement>('[part~="base"]')!;
    expect(d.getAttribute('aria-disabled')).toBe('true');
    expect(d.getAttribute('role'), 'explicit role="link" (an <a> without href has no link role)').toBe('link');
    expect(d.getAttribute('tabindex')).toBe('0');
    expect(d.hasAttribute('href')).toBe(false);
    const { before } = addSentinels(el);
    before.focus();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await tab();
      seen.push(((deepActiveElement()?.getRootNode() as ShadowRoot).host as HTMLElement)?.getAttribute('name') ?? '');
    }
    expect(seen, 'Tab reaches the disabled link after the enabled ones').toEqual(['profilo', 'sicurezza', 'fatture', 'archivio']);
    expect(deepActiveElement()).toBe(d);
    const hash0 = location.hash;
    const rec = recordEvents();
    await press('Enter');
    await press('Space');
    await userEvent.click(d, { force: true });
    await settle();
    expect(own(rec, el, EV.navigate).length + rec.count(EV.change), 'no prism-navigate / prism-change').toBe(0);
    expect(location.hash, 'no navigation').toBe(hash0);
    expect(el.value).toBe('profilo');
    await expectNoAxeViolations(el.parentElement!);
    requireChromium(ctx);
    const ax = await axInfo(d);
    expect(ax.role).toBe('link');
    expect(String(ax.props.disabled)).toBe('true');
  });

  it('AC-TABS-13 keyboard: Tab goes through the enabled links in order with a visible focus ring; Enter emits prism-navigate; arrows emit nothing', async () => {
    const el = await navTabs();
    cancelAll(el);
    const { before } = addSentinels(el);
    before.focus();
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      await tab();
      const a = deepActiveElement();
      expect(a?.localName, 'focus is on the <a>').toBe('a');
      seen.push(((a?.getRootNode() as ShadowRoot).host as HTMLElement).textContent!.trim());
      if (i === 0) expectVisibleFocusRing(el);
    }
    expect(seen).toEqual(['Profilo', 'Sicurezza', 'Fatture']);
    const rec = recordEvents();
    await press('ArrowLeft');
    await press('ArrowRight');
    expect(own(rec, el, EV.navigate).length + rec.count(EV.change)).toBe(0);
    expect(deepActiveElement()).toBe(link(el, 'fatture'));
    await press('Enter');
    await settle();
    expect(own(rec, el, EV.navigate).map((r) => r.detail.href)).toEqual(['#qa-fatture']);
    expect(rec.count(EV.change)).toBe(0);
    expect(el.value).toBe('profilo');
  });

  it('AC-TABS-14 mobile="select" at 360px (before mount): choosing an option emits prism-navigate {href, index} (cancelable), no prism-change, value unchanged, no navigation', async () => {
    await bpage.viewport(360, 800);
    const el = await navTabs('profilo', 'select');
    cancelAll(el);
    const sel = part(el, 'select');
    expect(part(el, 'tablist').hidden, 'link list hidden below sm').toBe(true);
    const hash0 = location.hash;
    const rec = recordEvents();
    // prism-change seen outside prism-tabs in the bubble phase (the capture recorder also sees the inner select's own event)
    const leaked: Event[] = [];
    el.addEventListener(EV.change, (e) => leaked.push(e));
    part(sel, 'combobox').focus();
    await press('ArrowDown');
    await settle();
    await press('ArrowDown');
    await press('Enter');
    await settle();
    const r = own(rec, el, EV.navigate);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ href: '#qa-sicurezza', index: 1 });
    expectCancelableRequest(r[0]);
    expect(leaked.length, 'no prism-change out of prism-tabs').toBe(0);
    expect(el.value).toBe('profilo');
    expect(location.hash).toBe(hash0);
    expectNoPageHorizontalScroll();
  });

  it('AC-TABS-14b at 390x844 (before mount, scroll mode) no horizontal page scroll; links >= 44px high with pointer: coarse', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    const el = await navTabs();
    expectNoPageHorizontalScroll();
    // hit-test on the prism-tab host: the label text is slotted (light DOM), so hits land on the host, not on the <a>
    for (const t of Array.from(el.querySelectorAll('prism-tab')).slice(0, 3)) expectTargetAtLeast(t, 44, t.textContent!.trim());
  });

  it('AC-TABS-CTRL-NAV changing value via property emits no events; without an owner value never changes', async () => {
    const el = await navTabs();
    cancelAll(el);
    const rec = recordEvents();
    await setProps(el, { value: 'fatture' });
    expect(rec.log.filter((r) => r.type.startsWith('prism-')).length).toBe(0);
    await userEvent.click(link(el, 'profilo'));
    await userEvent.click(link(el, 'sicurezza'));
    await settle();
    expect(el.value).toBe('fatture');
    expect(partMaybe(el, 'select')).toBeNull();
  });
});
