/**
 * QA tests — prism-tabs + prism-tab + prism-tab-panel (ux-spec v0.5 §5.1, architecture §6.14). Events: src/core/events.ts @02a9fc6.
 * Controlled: arrows/click/Enter propose a tab with prism-change {value, previousValue, reason} (NOT cancelable);
 * aria-selected and the visible panel change only when the consumer sets `value`. Close: prism-remove {name}.
 * STATUS: not executable until src/components/tabs/define.ts exists.
 */
import { describe, it, expect, afterEach } from 'vitest';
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
  isRendered,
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
  containsDeep,
  useDesktop,
  useMobile,
  expectNotCancelable,
  expectEventContract,
  expectNoPageHorizontalScroll,
} from '../../../test/qa/index';

type TabsEl = HTMLElement & { value: string };
const basic = (attrs: { activation?: string; closable?: boolean; mobile?: string } = {}) => html`<prism-tabs
  label="Impostazioni"
  value="profilo"
  activation=${attrs.activation ?? 'auto'}
  mobile=${attrs.mobile ?? 'scroll'}
>
  <prism-tab name="profilo" ?closable=${attrs.closable}>Profilo</prism-tab>
  <prism-tab name="sicurezza" ?closable=${attrs.closable}>Sicurezza</prism-tab>
  <prism-tab name="fatture" disabled>Fatture</prism-tab>
  <prism-tab name="notifiche" ?closable=${attrs.closable}>Notifiche</prism-tab>
  <prism-tab-panel name="profilo"><p>Dati del profilo</p></prism-tab-panel>
  <prism-tab-panel name="sicurezza"><p>Password</p></prism-tab-panel>
  <prism-tab-panel name="fatture"><p>Fatture</p></prism-tab-panel>
  <prism-tab-panel name="notifiche"><p>Email</p></prism-tab-panel>
</prism-tabs>`;
const tabEl = (t: Element, n: string) => t.querySelector<HTMLElement>(`prism-tab[name="${n}"]`)!;
const panel = (t: Element, n: string) => t.querySelector<HTMLElement>(`prism-tab-panel[name="${n}"]`)!;
const focusedTab = () => {
  let n: Element | null = deepActiveElement();
  while (n && n.localName !== 'prism-tab') n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host ?? null);
  return n;
};
const selected = (t: Element, n: string) => tabEl(t, n).getAttribute('aria-selected') ?? String((tabEl(t, n) as any).ariaSelected);
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);

baselineSuite({
  tag: 'prism-tabs',
  id: 'TABS',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => Array.from(h.querySelectorAll('prism-tab:not([disabled])')),
});

describe('prism-tabs', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-TABS-01 tablist/tab/tabpanel roles; aria-controls and aria-labelledby link tabs and panels', async (ctx) => {
    const t = await fixture<TabsEl>(basic());
    expect(part(t, 'tablist').getAttribute('role')).toBe('tablist');
    requireChromium(ctx);
    expect((await axInfo(part(t, 'tablist'))).name).toBe('Impostazioni');
    const tb = await axInfo(tabEl(t, 'profilo'));
    expect(tb.role).toBe('tab');
    expect(tb.props.selected).toBe(true);
    const pn = await axInfo(panel(t, 'profilo'));
    expect(pn.role).toBe('tabpanel');
    expect(pn.name, 'panel labelled by its tab').toBe('Profilo');
    const ctl = tabEl(t, 'profilo').getAttribute('aria-controls');
    if (ctl) expect(ctl).toBe(panel(t, 'profilo').id);
  });

  it('AC-TABS-02 Tab enters on the active tab; another Tab goes to the active panel', async () => {
    const t = await fixture<TabsEl>(basic());
    await setProps(t, { value: 'sicurezza' });
    const { before } = addSentinels(t);
    before.focus();
    await tab();
    expect(focusedTab()).toBe(tabEl(t, 'sicurezza'));
    await tab();
    expect(containsDeep(panel(t, 'sicurezza'), deepActiveElement()) || document.activeElement === panel(t, 'sicurezza')).toBe(true);
  });

  it('AC-TABS-03 auto activation: ArrowRight moves focus and emits prism-change {value: name, previousValue, reason: keyboard} (not cancelable); aria-selected/panel change only with `value`', async () => {
    const t = await fixture<TabsEl>(basic());
    tabEl(t, 'profilo').focus();
    const rec = recordEvents();
    await press('ArrowRight');
    await settle();
    expect(focusedTab()).toBe(tabEl(t, 'sicurezza'));
    const ch = own(rec, t, EV.change);
    expect(ch.length).toBe(1);
    expect(ch[0]!.detail).toMatchObject({ value: 'sicurezza', previousValue: 'profilo', reason: 'keyboard' });
    expectNotCancelable(ch[0]);
    expect(t.value).toBe('profilo');
    expect(selected(t, 'sicurezza')).toBe('false');
    expect(isRendered(panel(t, 'profilo'))).toBe(true);
    expect(panel(t, 'sicurezza').hidden).toBe(true);
    await setProps(t, { value: 'sicurezza' });
    expect(selected(t, 'sicurezza')).toBe('true');
    expect(isRendered(panel(t, 'sicurezza'))).toBe(true);
    expect(panel(t, 'profilo').hidden).toBe(true);
    for (const f of ['prism-tab-change', 'prism-tab-close']) expect(rec.count(f)).toBe(0);
    expectEventContract(rec.log);
  });

  it('AC-TABS-03b click on a tab emits prism-change {reason: click}; a consumer applies it', async () => {
    const t = await fixture<TabsEl>(basic());
    const rec = recordEvents();
    await userEvent.click(tabEl(t, 'notifiche'));
    await settle();
    expect(own(rec, t, EV.change)[0]?.detail).toMatchObject({ value: 'notifiche', reason: 'click' });
    expect(t.value).toBe('profilo');
    consumer(t, EV.change, (el, d) => {
      el.value = d.value;
    });
    await userEvent.click(tabEl(t, 'notifiche'));
    await settle();
    expect(t.value).toBe('notifiche');
    expect(selected(t, 'notifiche')).toBe('true');
  });

  it('AC-TABS-04 manual activation: arrows only move focus; Enter (and Space) emit prism-change', async () => {
    const t = await fixture<TabsEl>(basic({ activation: 'manual' }));
    tabEl(t, 'profilo').focus();
    const rec = recordEvents();
    await press('ArrowRight');
    await settle();
    expect(focusedTab()).toBe(tabEl(t, 'sicurezza'));
    expect(own(rec, t, EV.change).length).toBe(0);
    await press('Enter');
    await settle();
    expect(own(rec, t, EV.change)[0]?.detail).toMatchObject({ value: 'sicurezza' });
    await press('Space');
    await settle();
    expect(own(rec, t, EV.change).length).toBe(2);
  });

  it('AC-TABS-05 disabled tabs are skipped by arrows (with wrap, Home/End); in RTL ArrowRight goes to the previous one', async () => {
    const t = await fixture<TabsEl>(basic());
    tabEl(t, 'sicurezza').focus();
    await press('ArrowRight');
    expect(focusedTab(), 'skips disabled "fatture"').toBe(tabEl(t, 'notifiche'));
    await press('ArrowRight');
    expect(focusedTab(), 'wraps').toBe(tabEl(t, 'profilo'));
    await press('End');
    expect(focusedTab()).toBe(tabEl(t, 'notifiche'));
    await press('Home');
    expect(focusedTab()).toBe(tabEl(t, 'profilo'));
    cleanupFixtures();
    const r = await fixture<TabsEl>(basic(), { dir: 'rtl' });
    tabEl(r, 'sicurezza').focus();
    await press('ArrowRight');
    expect(focusedTab(), 'RTL: ArrowRight → previous').toBe(tabEl(r, 'profilo'));
  });

  it('AC-TABS-06 closable: Delete emits prism-remove {name} (not cancelable); the close button is not a Tab stop and is named "Chiudi {etichetta}"; after the consumer removes the tab focus goes to the adjacent one', async (ctx) => {
    const t = await fixture<TabsEl>(basic({ closable: true }), { lang: 'it' });
    tabEl(t, 'sicurezza').focus();
    const rec = recordEvents();
    await press('Delete');
    await settle();
    const r = rec.last(EV.remove)!;
    expect(r.detail).toMatchObject({ name: 'sicurezza' });
    expectNotCancelable(r);
    expect(tabEl(t, 'sicurezza').isConnected, 'never removes itself').toBe(true);
    const close = part(tabEl(t, 'sicurezza'), 'close-button');
    expect(close.tabIndex).toBe(-1);
    tabEl(t, 'sicurezza').remove();
    panel(t, 'sicurezza').remove();
    await settle();
    expect([tabEl(t, 'profilo'), tabEl(t, 'notifiche')]).toContain(focusedTab());
    requireChromium(ctx);
    expect((await axInfo(part(tabEl(t, 'notifiche'), 'close-button'))).name).toBe('Chiudi Notifiche');
  });

  it('AC-TABS-07 at 360px the tablist scrolls horizontally without page scroll, the active tab is visible, tabs >= 44px high; mobile=select emits the same prism-change', async () => {
    await useMobile();
    await page.viewport(360, 800);
    const many = html`<prism-tabs label="Molte" value="t7">
      ${Array.from({ length: 8 }, (_, i) => html`<prism-tab name=${`t${i}`}>Sezione numero ${i}</prism-tab>`)}
      ${Array.from({ length: 8 }, (_, i) => html`<prism-tab-panel name=${`t${i}`}>P${i}</prism-tab-panel>`)}
    </prism-tabs>`;
    const t = await fixture<TabsEl>(many);
    expectNoPageHorizontalScroll();
    const list = part(t, 'tablist');
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
    const lr = list.getBoundingClientRect();
    const ar = tabEl(t, 't7').getBoundingClientRect();
    expect(ar.left).toBeGreaterThanOrEqual(lr.left - 1);
    expect(ar.right).toBeLessThanOrEqual(lr.right + 1);
    for (const x of Array.from(t.querySelectorAll('prism-tab'))) expect(x.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    cleanupFixtures();
    const s = await fixture<TabsEl>(basic({ mobile: 'select' }));
    const sel = s.shadowRoot!.querySelector<HTMLElement & { value: string }>('prism-select');
    expect(sel, 'mobile=select renders a prism-select').not.toBeNull();
    const rec = recordEvents();
    sel!.dispatchEvent(new CustomEvent(EV.change, { detail: { value: 'notifiche', reason: 'select' }, bubbles: true, composed: true }));
    await settle();
    expect(own(rec, s, EV.change)[0]?.detail).toMatchObject({ value: 'notifiche' });
    expect(s.value).toBe('profilo');
    expect(partMaybe(s, 'tablist') && isRendered(partMaybe(s, 'tablist'))).toBeFalsy();
  });

  it('TABS-PROP setting value via property emits no prism-change', async () => {
    const t = await fixture<TabsEl>(basic());
    const rec = recordEvents();
    await setProps(t, { value: 'notifiche' });
    expect(rec.count(EV.change)).toBe(0);
    expect(selected(t, 'notifiche')).toBe('true');
  });
});
