/**
 * QA tests — prism-menu + prism-menu-item (+ group, separator) (ux-spec v0.5 §6.9, architecture §6.26, a11y-checklist).
 * Events: src/core/events.ts @02a9fc6. Purely controlled overlay (Manager decision 29/11): the menu emits
 * prism-open-request / prism-close-request (cancelable) and never changes `open`; checkbox/radio items emit
 * prism-change (NOT cancelable) and `checked` follows the property. Confirmed: Enter ALWAYS closes
 * (prism-close-request {reason: 'select'}), Space on checkbox/radio items keeps the menu open; focus returns to the trigger.
 * STATUS: not executable until src/components/menu/define.ts exists.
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
  controlledHost,
  preventAll,
  axInfo,
  requireChromium,
  baselineSuite,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  hasFocusWithin,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectNotCancelable,
  expectEventContract,
} from '../../../test/qa/index';

type MenuEl = HTMLElement & { open: boolean };
type ItemEl = HTMLElement & { checked: boolean; open: boolean; value: string };

const basic = () => html`<prism-menu label="Azioni">
  <button slot="trigger" type="button">Azioni</button>
  <prism-menu-item value="copia" shortcut="Ctrl+C">Copia</prism-menu-item>
  <prism-menu-item value="incolla" disabled>Incolla</prism-menu-item>
  <prism-menu-item value="griglia" type="checkbox">Mostra griglia</prism-menu-item>
  <prism-menu-separator></prism-menu-separator>
  <prism-menu-group label="Vista">
    <prism-menu-item value="lista" type="radio" checked>Lista</prism-menu-item>
    <prism-menu-item value="schede" type="radio">Schede</prism-menu-item>
  </prism-menu-group>
  <prism-menu-item value="esporta">
    Esporta
    <prism-menu slot="submenu" label="Esporta">
      <prism-menu-item value="pdf">PDF</prism-menu-item>
      <prism-menu-item value="csv">CSV</prism-menu-item>
    </prism-menu>
  </prism-menu-item>
  <prism-menu-item value="elimina" variant="danger">Elimina</prism-menu-item>
</prism-menu>`;

const trigger = (m: Element) => m.querySelector<HTMLButtonElement>(':scope > [slot="trigger"]')!;
const items = (m: Element) => Array.from(m.querySelectorAll<ItemEl>(':scope > prism-menu-item, :scope > prism-menu-group > prism-menu-item'));
const item = (m: Element, v: string) => m.querySelector<ItemEl>(`prism-menu-item[value="${v}"]`)!;
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);
const focusedItem = () => {
  let n: Element | null = deepActiveElement();
  while (n && n.localName !== 'prism-menu-item') n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host ?? null);
  return n as ItemEl | null;
};

async function openMenu(m: MenuEl) {
  trigger(m).focus();
  await setProps(m, { open: true });
}

baselineSuite({
  tag: 'prism-menu',
  id: 'MENU',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => [trigger(h)],
});

describe('prism-menu', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-MENU-01 trigger aria-haspopup=menu + aria-expanded = open; container role=menu; item hosts are menuitem / menuitemcheckbox / menuitemradio', async (ctx) => {
    const m = await fixture<MenuEl>(basic());
    const t = trigger(m);
    expect(t.getAttribute('aria-haspopup')).toBe('menu');
    expect(t.getAttribute('aria-expanded')).toBe('false');
    await setProps(m, { open: true });
    expect(t.getAttribute('aria-expanded')).toBe('true');
    expect(part(m, 'menu').getAttribute('role') ?? m.shadowRoot!.querySelector('[role="menu"]')?.getAttribute('role')).toBe('menu');
    expect(part(m, 'menu').getAttribute('popover')).toBe('manual');
    requireChromium(ctx);
    expect((await axInfo(item(m, 'copia'))).role).toBe('menuitem');
    expect((await axInfo(item(m, 'griglia'))).role).toBe('menuitemcheckbox');
    expect((await axInfo(item(m, 'lista'))).role).toBe('menuitemradio');
    expect((await axInfo(item(m, 'lista'))).props.checked).toBe('true');
    expect((await axInfo(item(m, 'incolla'))).props.disabled).toBe(true);
  });

  it('AC-MENU-02 ArrowDown on the trigger emits prism-open-request; focus on the first item when `open` becomes true; ArrowUp → last item', async () => {
    const m = await fixture<MenuEl>(basic());
    const rec = recordEvents();
    trigger(m).focus();
    await press('ArrowDown');
    await settle();
    expect(own(rec, m, EV.openRequest).length).toBe(1);
    expect(m.open, 'controlled: never opens itself').toBe(false);
    await setProps(m, { open: true });
    expect(focusedItem()).toBe(item(m, 'copia'));
    await setProps(m, { open: false });
    trigger(m).focus();
    rec.clear();
    await press('ArrowUp');
    await settle();
    expect(own(rec, m, EV.openRequest).length).toBe(1);
    await setProps(m, { open: true });
    expect(focusedItem()).toBe(item(m, 'elimina'));
  });

  it('AC-MENU-03 ArrowDown/ArrowUp cycle through items including disabled ones; Home/End; type-ahead', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    await press('ArrowDown');
    expect(focusedItem(), 'disabled items get focus').toBe(item(m, 'incolla'));
    await press('End');
    expect(focusedItem()).toBe(item(m, 'elimina'));
    await press('ArrowDown');
    expect(focusedItem(), 'wraps to the first').toBe(item(m, 'copia'));
    await press('ArrowUp');
    expect(focusedItem(), 'wraps to the last').toBe(item(m, 'elimina'));
    await press('Home');
    expect(focusedItem()).toBe(item(m, 'copia'));
    await userEvent.keyboard('s');
    expect(focusedItem(), 'type-ahead "s" → Schede').toBe(item(m, 'schede'));
    expect(items(m).filter((i) => i.getAttribute('tabindex') === '0' || i.tabIndex === 0).length, 'roving tabindex').toBeLessThanOrEqual(1);
  });

  it('AC-MENU-04 Enter on a normal item emits prism-action {value, item} and always prism-close-request {reason: select}; stays open until `open` = false, then focus returns to the trigger', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    const rec = recordEvents();
    await press('Enter');
    await settle();
    const a = rec.last(EV.action)!;
    expect(a.detail).toMatchObject({ value: 'copia' });
    expect(a.detail.item).toBe(item(m, 'copia'));
    expectNotCancelable(a);
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'select' });
    expectCancelableRequest(own(rec, m, EV.closeRequest)[0]);
    expect(m.open).toBe(true);
    expect(isRendered(part(m, 'menu'))).toBe(true);
    await setProps(m, { open: false });
    expect(deepActiveElement()).toBe(trigger(m));
    expectEventContract(rec.log);
  });

  it('AC-MENU-04b Space on a normal item behaves like Enter (activates and requests close)', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    const rec = recordEvents();
    await press('Space');
    await settle();
    expect(rec.last(EV.action)?.detail).toMatchObject({ value: 'copia' });
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'select' });
  });

  it('AC-MENU-12 Enter on a checkbox item emits prism-change {checked: true} and prism-close-request {reason: select}; after the real close focus is on the trigger', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    item(m, 'griglia').focus();
    const rec = recordEvents();
    await press('Enter');
    await settle();
    const c = rec.last(EV.change)!;
    expect(c.detail).toMatchObject({ value: 'griglia', checked: true });
    expectNotCancelable(c);
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'select' });
    expect(item(m, 'griglia').checked, 'controlled').toBe(false);
    await setProps(m, { open: false });
    expect(deepActiveElement()).toBe(trigger(m));
  });

  it('AC-MENU-05 Space on a checkbox or radio item emits prism-change without prism-close-request; menu stays open, focus stays; aria-checked changes only with `checked`', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    for (const v of ['griglia', 'schede']) {
      const it = item(m, v);
      it.focus();
      const rec = recordEvents();
      await press('Space');
      await settle();
      expect(rec.last(EV.change)?.detail, v).toMatchObject({ value: v, checked: true });
      expect(own(rec, m, EV.closeRequest).length, `${v}: Space never closes`).toBe(0);
      expect(focusedItem()).toBe(it);
      expect(it.checked).toBe(false);
      await setProps(it, { checked: true });
      rec.stop();
    }
    expect(m.open).toBe(true);
  });

  it('AC-MENU-06 Esc emits prism-close-request {reason: escape} (cancelable), focus to trigger on the real close; Tab emits {reason: tab} and focus moves on', async () => {
    const m = await fixture<MenuEl>(basic());
    const { after } = addSentinels(m);
    await openMenu(m);
    const rec = recordEvents();
    await press('Escape');
    await settle();
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'escape' });
    expectCancelableRequest(own(rec, m, EV.closeRequest)[0]);
    expect(m.open).toBe(true);
    await setProps(m, { open: false });
    expect(deepActiveElement()).toBe(trigger(m));
    await setProps(m, { open: true });
    rec.clear();
    await tab();
    await settle();
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'tab' });
    expect(document.activeElement).toBe(after);
  });

  it('AC-MENU-07 a disabled item gets focus, has aria-disabled=true and emits no events', async () => {
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    const d = item(m, 'incolla');
    d.focus();
    expect(focusedItem()).toBe(d);
    expect(d.getAttribute('aria-disabled') ?? (d as any).ariaDisabled ?? part(d, 'base').getAttribute('aria-disabled')).toBe('true');
    const rec = recordEvents();
    await press('Enter');
    await press('Space');
    await userEvent.click(d, { force: true });
    await settle();
    expect(rec.count(EV.action) + rec.count(EV.change) + own(rec, m, EV.closeRequest).length).toBe(0);
  });

  it('AC-MENU-08 ArrowRight on an item with submenu emits prism-open-request {submenu}; ArrowLeft in the submenu requests its close and focus goes back to the parent item; inverted in RTL', async () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      const m = await fixture<MenuEl>(basic(), { dir });
      await openMenu(m);
      const parent = item(m, 'esporta');
      const sub = parent.querySelector<MenuEl>('prism-menu')!;
      parent.focus();
      const rec = recordEvents();
      await press(dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft');
      await settle();
      const req = rec.of(EV.openRequest).find((r) => r.target === parent || r.target === sub);
      expect(req, `${dir}: submenu open request`).toBeTruthy();
      expectCancelableRequest(req);
      await setProps(parent, { open: true });
      if ('open' in sub) await setProps(sub, { open: true });
      expect(hasFocusWithin(sub) || focusedItem() === item(m, 'pdf'), `${dir}: focus on the first submenu item`).toBe(true);
      expect(parent.getAttribute('aria-expanded') ?? part(parent, 'base').getAttribute('aria-expanded')).toBe('true');
      rec.clear();
      await press(dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight');
      await settle();
      expect(rec.of(EV.closeRequest).some((r) => r.target === parent || r.target === sub), `${dir}: submenu close request`).toBe(true);
      expect(own(rec, m, EV.closeRequest).length, 'the root menu is not closed').toBe(0);
      await setProps(parent, { open: false });
      if ('open' in sub) await setProps(sub, { open: false });
      expect(focusedItem()).toBe(parent);
      cleanupFixtures();
    }
  });

  it('AC-MENU-09 at 360px the menu is a bottom sheet: items >= 48px high, "Annulla" >= 44x44 emits close-request {reason: close-button}; a submenu replaces the content with "Indietro"', async () => {
    await useMobile();
    await page.viewport(360, 800);
    const m = await fixture<MenuEl>(basic(), { lang: 'it' });
    await openMenu(m);
    const sheet = m.shadowRoot!.querySelector<HTMLElement>('[role="dialog"], dialog');
    expect(sheet, 'sheet role=dialog').not.toBeNull();
    expect(sheet!.getAttribute('aria-modal') === 'true' || sheet!.matches(':modal')).toBe(true);
    for (const it of items(m)) expect(it.getBoundingClientRect().height, it.textContent!.trim()).toBeGreaterThanOrEqual(48);
    const buttons = Array.from(m.shadowRoot!.querySelectorAll<HTMLElement>('button, prism-button')).filter(isRendered);
    const cancel = buttons.find((b) => /Annulla/.test(b.textContent + (b.getAttribute('aria-label') ?? '')));
    expect(cancel, '"Annulla"').toBeTruthy();
    expectTargetAtLeast(cancel!, 44, 'Annulla');
    const rec = recordEvents();
    await userEvent.click(cancel!);
    await settle();
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'close-button' });
    const parent = item(m, 'esporta');
    await setProps(parent, { open: true });
    const sub = parent.querySelector<MenuEl>('prism-menu')!;
    if ('open' in sub) await setProps(sub, { open: true });
    expect(isRendered(item(m, 'copia')), 'submenu replaces the content (no flyout)').toBe(false);
    const all = [m.shadowRoot!, sub.shadowRoot].filter(Boolean).flatMap((r) => Array.from(r!.querySelectorAll<HTMLElement>('button')));
    expect(all.filter(isRendered).some((b) => /Indietro/.test(b.textContent + (b.getAttribute('aria-label') ?? '')))).toBe(true);
    expect(partMaybe(item(m, 'copia'), 'shortcut') && isRendered(partMaybe(item(m, 'copia'), 'shortcut')), 'no shortcuts on coarse pointer').toBeFalsy();
  });

  it('AC-MENU-11 popover=manual; click outside emits prism-close-request {reason: outside}; preventDefault() does not change state; closes only when `open` = false', async () => {
    const out = document.createElement('p');
    out.textContent = 'fuori';
    out.setAttribute('data-qa-sentinel', 'outside');
    document.body.prepend(out);
    const m = await fixture<MenuEl>(basic());
    await openMenu(m);
    expect(part(m, 'menu').getAttribute('popover')).toBe('manual');
    preventAll(m, EV.closeRequest);
    const rec = recordEvents();
    await userEvent.click(out);
    await settle();
    expect(own(rec, m, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'outside' });
    expect(own(rec, m, EV.closeRequest)[0]!.event.defaultPrevented).toBe(true);
    expect(m.open).toBe(true);
    expect(part(m, 'menu').matches(':popover-open')).toBe(true);
    await setProps(m, { open: false });
    expect(part(m, 'menu').matches(':popover-open')).toBe(false);
  });

  it('MENU-CTRL click on the trigger: open-request; a consumer opens it; property changes emit prism-open/prism-close only; no show/hide/toggle methods', async () => {
    const m = await fixture<MenuEl>(basic());
    const rec = recordEvents();
    await userEvent.click(trigger(m));
    await settle();
    expect(own(rec, m, EV.openRequest)[0]?.detail).toMatchObject({ reason: 'trigger' });
    expect(m.open).toBe(false);
    const off = controlledHost(m);
    await userEvent.click(trigger(m));
    await settle();
    expect(m.open).toBe(true);
    off();
    rec.clear();
    await setProps(m, { open: false });
    expect(own(rec, m, EV.closeRequest).length).toBe(0);
    expect(rec.count(EV.close)).toBeGreaterThanOrEqual(1);
    for (const fn of ['show', 'hide', 'toggle', 'close']) expect(typeof (m as any)[fn], fn).not.toBe('function');
    expectEventContract(rec.log);
  });

  it('MENU-SHORTCUT shortcut is shown in part=shortcut and exposed as aria-keyshortcuts', async () => {
    const m = await fixture<MenuEl>(basic());
    await setProps(m, { open: true });
    const c = item(m, 'copia');
    expect(part(c, 'shortcut').textContent).toContain('Ctrl+C');
    expect(c.getAttribute('aria-keyshortcuts') ?? part(c, 'base').getAttribute('aria-keyshortcuts')).toBeTruthy();
  });
});
