/**
 * QA tests — prism-dropdown (ux-spec v0.5 §6.8, architecture §6.25/§7, a11y-checklist §2.x dropdown).
 * Events: src/core/events.ts @02a9fc6. Controlled: trigger/Esc/outside/Tab emit prism-open-request /
 * prism-close-request (cancelable); the panel is shown ONLY when `open` changes; preventDefault() never changes state.
 * STATUS: not executable until src/components/dropdown/define.ts exists.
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
  baselineSuite,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  hasFocusWithin,
  containsDeep,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectEventContract,
  FORBIDDEN_EVENTS,
} from '../../../test/qa/index';

type DropdownEl = HTMLElement & { open: boolean; mobile: string; disabled: boolean };

const basic = (attrs: { mobile?: string; closeOnSelect?: boolean } = {}) => html`<prism-dropdown
  label="Filtri"
  mobile=${attrs.mobile ?? 'auto'}
  ?close-on-select=${attrs.closeOnSelect}
>
  <button slot="trigger" type="button">Filtri</button>
  <label><input type="checkbox" data-qa="first" /> Solo disponibili</label>
  <button type="button" data-qa="apply">Applica</button>
</prism-dropdown>`;

const trigger = (el: Element) => el.querySelector<HTMLButtonElement>('[slot="trigger"]')!;
const first = (el: Element) => el.querySelector<HTMLInputElement>('[data-qa="first"]')!;
const panel = (el: Element) => part(el, 'panel');
const sheet = (el: Element) => partMaybe(el, 'sheet');
/** Whichever surface is visible (popover panel or bottom sheet). */
const surface = (el: Element) => (isRendered(sheet(el)) ? sheet(el)! : panel(el));
const popoverOpen = (el: Element) => {
  const p = panel(el);
  return p.matches(':popover-open');
};
const shownAnywhere = (el: Element) => isRendered(panel(el)) || isRendered(sheet(el));

/** Outside element BEFORE the fixture (prepend), so an open panel never covers it. */
function outside(): HTMLElement {
  const p = document.createElement('p');
  p.textContent = 'fuori';
  p.setAttribute('data-qa-sentinel', 'outside');
  p.style.padding = '12px';
  document.body.prepend(p);
  return p;
}

baselineSuite({
  tag: 'prism-dropdown',
  id: 'DROPDOWN',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => [trigger(h)],
});

describe('prism-dropdown', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-DROPDOWN-01 trigger has aria-expanded = open and aria-controls (when resolvable); no aria-haspopup', async () => {
    const el = await fixture<DropdownEl>(basic());
    const t = trigger(el);
    expect(t.getAttribute('aria-expanded')).toBe('false');
    expect(t.hasAttribute('aria-haspopup'), 'disclosure, not a menu').toBe(false);
    await setProps(el, { open: true });
    expect(t.getAttribute('aria-expanded')).toBe('true');
    const controls = t.getAttribute('aria-controls');
    const els = (t as any).ariaControlsElements as Element[] | null | undefined;
    expect(
      Boolean(controls) || (Array.isArray(els) && els.length > 0) || els === undefined,
      'aria-controls via attribute or ariaControlsElements (omitted only where unsupported, architecture §6.25)',
    ).toBe(true);
    if (Array.isArray(els) && els.length) expect(containsDeep(el, els[0]!)).toBe(true);
  });

  it('AC-DROPDOWN-02 Enter on trigger emits ONE prism-open-request {reason: trigger} (cancelable); panel stays closed until `open`; then prism-open and focus on the first focusable', async () => {
    const el = await fixture<DropdownEl>(basic());
    const rec = recordEvents();
    trigger(el).focus();
    await press('Enter');
    await settle();
    expect(rec.count(EV.openRequest), 'exactly one request (no duplicate from the native click)').toBe(1);
    expect(rec.last(EV.openRequest)!.detail?.reason ?? 'trigger').toBe('trigger');
    expectCancelableRequest(rec.last(EV.openRequest));
    expect(el.open, 'component must not open itself').toBe(false);
    expect(popoverOpen(el)).toBe(false);
    expect(rec.count(EV.open)).toBe(0);
    await setProps(el, { open: true });
    expect(rec.count(EV.open)).toBe(1);
    expect(shownAnywhere(el)).toBe(true);
    expect(deepActiveElement(), 'keyboard open → first focusable of the panel').toBe(first(el));
    expectEventContract(rec.log);
  });

  it('AC-DROPDOWN-03 ArrowDown on the closed trigger emits prism-open-request', async () => {
    const el = await fixture<DropdownEl>(basic());
    const rec = recordEvents();
    trigger(el).focus();
    await press('ArrowDown');
    await settle();
    expect(rec.count(EV.openRequest)).toBe(1);
    expectCancelableRequest(rec.last(EV.openRequest));
    expect(el.open).toBe(false);
  });

  it('AC-DROPDOWN-04 Esc in the panel emits prism-close-request {reason: escape} (cancelable); focus returns to trigger only when `open` becomes false', async () => {
    const el = await fixture<DropdownEl>(basic());
    trigger(el).focus();
    await setProps(el, { open: true });
    first(el).focus();
    const rec = recordEvents();
    await press('Escape');
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(1);
    expect(rec.last(EV.closeRequest)!.detail).toMatchObject({ reason: 'escape' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open).toBe(true);
    expect(shownAnywhere(el), 'still visible until the consumer closes it').toBe(true);
    await setProps(el, { open: false });
    expect(rec.count(EV.close)).toBe(1);
    expect(shownAnywhere(el)).toBe(false);
    expect(deepActiveElement()).toBe(trigger(el));
  });

  it('AC-DROPDOWN-05 Tab past the last panel element emits prism-close-request {reason: tab} and focus continues in page order', async () => {
    const el = await fixture<DropdownEl>(basic());
    const { after } = addSentinels(el);
    await setProps(el, { open: true });
    el.querySelector<HTMLButtonElement>('[data-qa="apply"]')!.focus();
    const rec = recordEvents();
    await tab();
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'tab' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(document.activeElement, 'no trap: focus moves on').toBe(after);
  });

  it('AC-DROPDOWN-06 mobile unset, 360px, open → bottom sheet role=dialog aria-modal=true, focus trapped, "Chiudi" >= 44x44', async () => {
    await useMobile();
    await page.viewport(360, 800);
    const el = await fixture<DropdownEl>(basic(), { lang: 'it' });
    el.removeAttribute('mobile');
    const { before, after } = addSentinels(el);
    await setProps(el, { open: true });
    const s = sheet(el);
    expect(s, 'part="sheet" missing').not.toBeNull();
    expect(isRendered(s)).toBe(true);
    const dlg = s!.closest('[role="dialog"], dialog') ?? s!.querySelector('[role="dialog"], dialog') ?? s!;
    expect(dlg.localName === 'dialog' || dlg.getAttribute('role') === 'dialog').toBe(true);
    expect(dlg.getAttribute('aria-modal') === 'true' || (dlg as HTMLDialogElement).matches?.(':modal')).toBe(true);
    const close = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('button, [role="button"], prism-button'))
      .filter(isRendered)
      .find((b) => /Chiudi/.test(b.textContent + (b.getAttribute('aria-label') ?? '') + (b.getAttribute('label') ?? '')));
    expect(close, '"Chiudi" button in the sheet').toBeTruthy();
    expectTargetAtLeast(close!, 44, 'sheet Chiudi');
    for (let i = 0; i < 6; i++) {
      await tab();
      expect(hasFocusWithin(el), `Tab #${i + 1} escaped the sheet`).toBe(true);
      expect(document.activeElement).not.toBe(after);
      expect(document.activeElement).not.toBe(before);
    }
  });

  it('AC-DROPDOWN-09 popover at 640 and 1024 (popover=manual, no trap, no scrim); mobile=popover at 360; mobile=sheet at 1024; resizing does not change `open`', async () => {
    const isPopover = (el: Element) => popoverOpen(el) && !isRendered(sheet(el));
    for (const w of [640, 1024]) {
      await page.viewport(w, 800);
      const el = await fixture<DropdownEl>(basic());
      el.removeAttribute('mobile');
      await setProps(el, { open: true });
      expect(panel(el).getAttribute('popover'), `width ${w}`).toBe('manual');
      expect(isPopover(el), `width ${w}: anchored popover`).toBe(true);
      expect(partMaybe(el, 'backdrop') && isRendered(partMaybe(el, 'backdrop')), 'no scrim').toBeFalsy();
      cleanupFixtures();
    }
    await page.viewport(360, 800);
    const p = await fixture<DropdownEl>(basic({ mobile: 'popover' }));
    await setProps(p, { open: true });
    expect(isPopover(p), 'mobile=popover at 360').toBe(true);
    cleanupFixtures();
    await page.viewport(1024, 800);
    const s = await fixture<DropdownEl>(basic({ mobile: 'sheet' }));
    await setProps(s, { open: true });
    expect(isRendered(sheet(s)), 'mobile=sheet at 1024').toBe(true);
    cleanupFixtures();
    const r = await fixture<DropdownEl>(basic());
    r.removeAttribute('mobile');
    await setProps(r, { open: true });
    const rec = recordEvents();
    await page.viewport(360, 800);
    await settle();
    await page.viewport(1024, 800);
    await settle();
    expect(r.open, 'resize never changes open').toBe(true);
    expect(rec.count(EV.closeRequest) + rec.count(EV.close)).toBe(0);
  });

  it('AC-DROPDOWN-08 popover=manual; click outside emits prism-close-request {reason: outside} (cancelable) and does NOT close; no show/hide/open/close/toggle methods', async () => {
    const out = outside();
    const el = await fixture<DropdownEl>(basic());
    await setProps(el, { open: true });
    expect(panel(el).getAttribute('popover')).toBe('manual');
    const rec = recordEvents();
    await userEvent.click(out);
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'outside' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open).toBe(true);
    expect(popoverOpen(el), 'no native light dismiss').toBe(true);
    for (const m of ['show', 'hide', 'toggle', 'close'])
      expect(typeof (el as any)[m], `method ${m}() must not exist`).not.toBe('function');
    expect(typeof el.open, '`open` is a boolean property, not a method').toBe('boolean');
    for (const f of FORBIDDEN_EVENTS) expect(rec.count(f), f).toBe(0);
  });

  it('AC-DROPDOWN-CTRL trigger click: open-request then close-request {reason: trigger}; preventDefault() never changes state; a consumer opens and closes it', async () => {
    const el = await fixture<DropdownEl>(basic());
    const rec = recordEvents();
    const stop = preventAll(el, EV.openRequest);
    await userEvent.click(trigger(el));
    await settle();
    expect(rec.last(EV.openRequest)!.event.defaultPrevented).toBe(true);
    expect(el.open).toBe(false);
    stop();
    const off = controlledHost(el);
    await userEvent.click(trigger(el));
    await settle();
    expect(el.open).toBe(true);
    expect(popoverOpen(el) || isRendered(sheet(el))).toBe(true);
    rec.clear();
    const stopClose = preventAll(el, EV.closeRequest);
    off();
    await userEvent.click(trigger(el));
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'trigger' });
    expect(el.open, 'cancelled close-request: still open, state is the parent’s').toBe(true);
    stopClose();
    await setProps(el, { open: false });
    expect(popoverOpen(el)).toBe(false);
    expectEventContract(rec.log);
  });

  it('DROPDOWN-POINTER opening from the pointer keeps focus on the trigger (no autofocus in content)', async () => {
    const el = await fixture<DropdownEl>(basic());
    controlledHost(el);
    await userEvent.click(trigger(el));
    await settle();
    expect(el.open).toBe(true);
    expect(deepActiveElement()).toBe(trigger(el));
  });

  it('DROPDOWN-SELECT (Manager decision 23/11, confirmed 29/11) close-on-select: Enter on an action emits prism-close-request {reason: select}; Space on a checkbox/radio in the panel does not; focus returns to the trigger', async () => {
    const el = await fixture<DropdownEl>(basic({ closeOnSelect: true }));
    await setProps(el, { open: true });
    const rec = recordEvents();
    first(el).focus();
    await press('Space');
    await settle();
    expect(rec.count(EV.closeRequest), 'Space on a checkbox never closes').toBe(0);
    el.querySelector<HTMLButtonElement>('[data-qa="apply"]')!.focus();
    await press('Enter');
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'select' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open).toBe(true);
    // Manager 29/11: after Enter closes, focus returns to the trigger
    await setProps(el, { open: false });
    expect(deepActiveElement()).toBe(trigger(el));
  });

  it('DROPDOWN-DISABLED disabled: trigger interactions emit no request', async () => {
    const el = await fixture<DropdownEl>(basic());
    await setProps(el, { disabled: true });
    const rec = recordEvents();
    await userEvent.click(trigger(el), { force: true });
    trigger(el).focus();
    await press('ArrowDown');
    await settle();
    expect(rec.count(EV.openRequest)).toBe(0);
  });

  it('DROPDOWN-PROP setting `open` via property emits prism-open/prism-close {reason: property} and no requests', async () => {
    const el = await fixture<DropdownEl>(basic());
    const rec = recordEvents();
    await setProps(el, { open: true });
    await setProps(el, { open: false });
    expect(rec.count(EV.openRequest) + rec.count(EV.closeRequest)).toBe(0);
    expect(rec.count(EV.open)).toBe(1);
    expect(rec.count(EV.close)).toBe(1);
    expect(rec.last(EV.open)!.detail?.reason).toBe('property');
    expectEventContract(rec.log);
  });

  it('MOBILE sheet: surface fits the viewport and is anchored at the bottom (max 85dvh)', async () => {
    await useMobile();
    const el = await fixture<DropdownEl>(basic());
    await setProps(el, { open: true });
    const r = surface(el).getBoundingClientRect();
    expect(r.left).toBeGreaterThanOrEqual(-1);
    expect(r.right).toBeLessThanOrEqual(window.innerWidth + 1);
    expect(Math.abs(r.bottom - window.innerHeight)).toBeLessThanOrEqual(2);
    expect(r.height).toBeLessThanOrEqual(window.innerHeight * 0.85 + 2);
  });
});
