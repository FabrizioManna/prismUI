/**
 * QA tests — prism-tooltip (tooltip + toggletip) (ux-spec v0.5 §4.2, architecture §6.12 for the API, a11y-checklist).
 * Events: src/core/events.ts @02a9fc6. MODEL (Manager decision, 29/11, relayed by the Frontend): the tooltip is PURELY
 * CONTROLLED like modal and dropdown: it only emits prism-open-request / prism-close-request and never changes `open`
 * by itself. State is applied in the tests with setProps/controlledHost. The cancelable flags are asserted only in
 * TOOLTIP-CANCEL (they may change). Slot: `trigger` (architecture; the ux-spec still says `anchor`).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html, nothing } from 'lit';
import { userEvent, cdp } from 'vitest/browser';
import './define';
import '../modal/define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  recordEvents,
  EV,
  controlledHost,
  preventAll,
  axInfo,
  requireChromium,
  isChromium,
  baselineSuite,
  deepActiveElement,
  press,
  wait,
  useDesktop,
  useMobile,
  isCoarse,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectEventContract,
  liveRegionText,
} from '../../../test/qa/index';

type TooltipEl = HTMLElement & { open: boolean; disabled: boolean };

/** Default delays (ux-spec §4.2: show 300 ms, hide 100 ms) unless `delay` is given. */
const hoverTip = (delay?: number) => html`<prism-tooltip content="Salva le modifiche" show-delay=${delay ?? nothing}>
  <span slot="trigger" tabindex="0" data-qa="trigger">Stato</span>
</prism-tooltip>`;
const toggleTip = () => html`<prism-tooltip interaction="toggle" content="Il codice è sul retro della carta"></prism-tooltip>`;
const trigger = (el: Element) => el.querySelector<HTMLElement>('[slot="trigger"]')!;
const popup = (el: Element) => part(el, 'tooltip');
const visible = (el: Element) => popup(el).matches(':popover-open');
const ownRequests = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) =>
  rec.of(type).filter((r) => r.target === el);

/** Real touch tap through CDP (Chromium only), at the centre of `target`. */
async function tap(target: Element) {
  const r = target.getBoundingClientRect();
  const frame = window.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const x = frame.left + r.left + r.width / 2;
  const y = frame.top + r.top + r.height / 2;
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settle();
}

/** Element outside the fixture, added with prepend so the popup never covers it. */
function outside(): HTMLElement {
  const p = document.createElement('p');
  p.textContent = 'fuori';
  p.style.padding = '24px';
  p.setAttribute('data-qa-sentinel', 'outside');
  document.body.prepend(p);
  return p;
}

baselineSuite({
  tag: 'prism-tooltip',
  id: 'TOOLTIP',
  focusable: true,
  render: () => fixture(toggleTip(), { lang: 'it' }),
  touchTargets: (h) => [part(h, 'trigger')],
});

describe('prism-tooltip', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-TOOLTIP-01 the trigger has aria-describedby pointing to the tooltip text; the popup has role=tooltip; mode=label uses aria-labelledby', async (ctx) => {
    const el = await fixture<TooltipEl>(hoverTip());
    const t = trigger(el);
    const ids = (t.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(ids.length, 'aria-describedby on the trigger').toBeGreaterThan(0);
    const texts = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
    expect(texts).toContain('Salva le modifiche');
    expect(popup(el).getAttribute('role')).toBe('tooltip');
    if (isChromium()) {
      // the description must really reach assistive technologies (computed by Chromium), not only exist in the DOM
      expect((await axInfo(t)).description, 'computed accessible description of the trigger').toBe('Salva le modifiche');
    }
    cleanupFixtures();
    const lab = await fixture<TooltipEl>(html`<prism-tooltip content="Elimina" mode="label">
      <span slot="trigger" tabindex="0" role="button">🗑</span>
    </prism-tooltip>`);
    const lt = trigger(lab);
    const lids = (lt.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    expect(lids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')).toContain('Elimina');
    requireChromium(ctx);
    expect((await axInfo(lt)).name).toBe('Elimina');
  });

  it('AC-TOOLTIP-02 focus emits prism-open-request {reason: focus} immediately; WITHOUT consumer `open` stays false and nothing is shown; with `open` = true prism-open is emitted', async () => {
    const el = await fixture<TooltipEl>(hoverTip());
    const rec = recordEvents();
    trigger(el).focus();
    await settle();
    expect(ownRequests(rec, el, EV.openRequest).length).toBe(1);
    expect(rec.last(EV.openRequest)!.detail).toMatchObject({ reason: 'focus' });
    expect(el.open, 'controlled: the tooltip must not open itself').toBe(false);
    expect(visible(el)).toBe(false);
    expect(rec.count(EV.open)).toBe(0);
    await setProps(el, { open: true });
    expect(visible(el)).toBe(true);
    expect(rec.count(EV.open)).toBe(1);
    expectEventContract(rec.log);
  });

  it('AC-TOOLTIP-03 hover emits prism-open-request {reason: hover} only after show-delay; moving from trigger to tooltip emits no prism-close-request', async () => {
    const el = await fixture<TooltipEl>(hoverTip());
    const rec = recordEvents();
    await userEvent.hover(trigger(el));
    await wait(150);
    expect(ownRequests(rec, el, EV.openRequest).length, 'not before show-delay').toBe(0);
    await wait(350);
    expect(ownRequests(rec, el, EV.openRequest).length, 'after show-delay').toBe(1);
    expect(rec.last(EV.openRequest)!.detail).toMatchObject({ reason: 'hover' });
    expect(el.open, 'controlled: no self-open').toBe(false);
    await setProps(el, { open: true });
    rec.clear();
    await userEvent.hover(popup(el));
    await wait(200);
    expect(ownRequests(rec, el, EV.closeRequest).length, 'hoverable (WCAG 1.4.13)').toBe(0);
  });

  it('AC-TOOLTIP-03b leaving trigger and tooltip emits prism-close-request {reason: pointer} after hide-delay; `open` unchanged without consumer', async () => {
    const out = outside();
    const el = await fixture<TooltipEl>(hoverTip());
    await setProps(el, { open: true });
    await userEvent.hover(trigger(el));
    const rec = recordEvents();
    await userEvent.hover(out);
    await wait(250);
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'pointer' });
    expect(el.open).toBe(true);
    expect(visible(el)).toBe(true);
  });

  it('AC-TOOLTIP-04 Esc with the tooltip visible emits prism-close-request {reason: escape}; focus stays on the trigger; a parent modal does not receive a close request', async () => {
    const modal = await fixture<HTMLElement & { open: boolean }>(html`<prism-modal heading="Dettagli">
      <prism-tooltip content="Aiuto" show-delay="0"><button slot="trigger" type="button">Info</button></prism-tooltip>
    </prism-modal>`);
    await setProps(modal, { open: true });
    const el = modal.querySelector<TooltipEl>('prism-tooltip')!;
    const btn = trigger(el);
    btn.focus();
    await setProps(el, { open: true });
    const rec = recordEvents();
    await press('Escape');
    await settle();
    const own = ownRequests(rec, el, EV.closeRequest);
    expect(own.length).toBe(1);
    expect(own[0]!.detail).toMatchObject({ reason: 'escape' });
    expect(ownRequests(rec, modal, EV.closeRequest).length, 'the parent modal must not get the Esc').toBe(0);
    expect(deepActiveElement()).toBe(btn);
    expect(el.open, 'controlled: unchanged without consumer').toBe(true);
    expect(modal.open).toBe(true);
  });

  it('AC-TOOLTIP-05 hover: none — tap on a non-action trigger emits prism-open-request {reason: tap}; tap on a button trigger does not; toggle: same, aria-expanded = open, >= 44x44', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    expect(isCoarse()).toBe(true);
    expect(matchMedia('(hover: none)').matches, 'hover: none emulated').toBe(true);
    const el = await fixture<TooltipEl>(hoverTip());
    const rec = recordEvents();
    await tap(trigger(el));
    expect(
      ownRequests(rec, el, EV.openRequest).map((r) => r.detail.reason),
      'touch: the focus caused by pointerdown emits no open-request; only the tap does',
    ).toEqual(['tap']);
    expect(el.open, 'controlled').toBe(false);
    cleanupFixtures();
    const action = await fixture<TooltipEl>(html`<prism-tooltip content="Elimina">
      <button slot="trigger" type="button">Elimina</button>
    </prism-tooltip>`);
    rec.clear();
    await tap(trigger(action));
    expect(
      ownRequests(rec, action, EV.openRequest).filter((r) => r.detail?.reason === 'tap').length,
      'a trigger with its own action runs it and does not open the tooltip',
    ).toBe(0);
    cleanupFixtures();
    const tg = await fixture<TooltipEl>(toggleTip(), { lang: 'it' });
    const b = part(tg, 'trigger');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expectTargetAtLeast(b, 44, 'toggletip button');
    rec.clear();
    await tap(b);
    expect(ownRequests(rec, tg, EV.openRequest).map((r) => r.detail.reason)).toEqual(['tap']);
    expect(tg.open).toBe(false);
    expect(b.getAttribute('aria-expanded')).toBe('false');
    await setProps(tg, { open: true });
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect((await axInfo(b)).name).toBe('Altre informazioni');
  });

  it('AC-TOOLTIP-08 hover: none: a tap opens it (only open-request {tap}); it stays open with no automatic close (no touch timers); tap outside → tap-outside, second tap → tap, Esc → escape', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    const out = outside();
    const el = await fixture<TooltipEl>(hoverTip());
    const off = controlledHost(el);
    const opening = recordEvents();
    await tap(trigger(el));
    expect(ownRequests(opening, el, EV.openRequest).map((r) => r.detail.reason)).toEqual(['tap']);
    expect(ownRequests(opening, el, EV.closeRequest).length, 'the same tap must not also close it').toBe(0);
    opening.stop();
    expect(el.open, 'opened by the owner after the tap request').toBe(true);
    off();
    const rec = recordEvents();
    // no timers on touch: well beyond the default hide-delay (100 ms) nothing closes it
    await wait(1000);
    expect(ownRequests(rec, el, EV.closeRequest).length, 'no auto-close on touch').toBe(0);
    expect(visible(el)).toBe(true);
    await tap(out);
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'tap-outside' });
    expect(el.open, 'controlled').toBe(true);
    rec.clear();
    await tap(trigger(el));
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'tap' });
    rec.clear();
    await press('Escape');
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'escape' });
    expect(el.open).toBe(true);
  });

  it('AC-TOOLTIP-06 with a consumer applying the requests the tooltip stays visible while hover/focus persist (no close timeout, 1.4.13 persistent)', async () => {
    const el = await fixture<TooltipEl>(hoverTip(0));
    const off = controlledHost(el);
    trigger(el).focus();
    await settle();
    expect(el.open).toBe(true);
    await userEvent.hover(trigger(el));
    const rec = recordEvents();
    await wait(3000);
    expect(ownRequests(rec, el, EV.closeRequest).length).toBe(0);
    expect(visible(el)).toBe(true);
    off();
  });

  it('TOOLTIP-DELAYS default show-delay 300 ms and hide-delay 100 ms (ux-spec §4.2), measured without setting them', async () => {
    const out = outside();
    await userEvent.hover(out);
    const el = await fixture<TooltipEl & { showDelay: number; hideDelay: number }>(hoverTip());
    expect(el.showDelay).toBe(300);
    expect(el.hideDelay).toBe(100);
    const rec = recordEvents();
    await userEvent.hover(trigger(el));
    await wait(200);
    expect(ownRequests(rec, el, EV.openRequest).length, 'not before 300 ms').toBe(0);
    await wait(250);
    expect(ownRequests(rec, el, EV.openRequest).map((r) => r.detail.reason)).toEqual(['hover']);
    await setProps(el, { open: true });
    rec.clear();
    await userEvent.hover(out);
    await wait(40);
    expect(ownRequests(rec, el, EV.closeRequest).length, 'not before 100 ms').toBe(0);
    await wait(200);
    expect(ownRequests(rec, el, EV.closeRequest)[0]?.detail).toMatchObject({ reason: 'pointer' });
    expect(el.open, 'controlled').toBe(true);
  });

  it('TOOLTIP-CTRL a consumer opens/closes it from the requests; property changes emit prism-open/prism-close and no requests', async () => {
    // park the mouse outside first: a pointer left over the fixture area by a previous test would start a hover request
    await userEvent.hover(outside());
    const el = await fixture<TooltipEl>(hoverTip());
    const rec = recordEvents();
    await setProps(el, { open: true });
    await setProps(el, { open: false });
    expect(ownRequests(rec, el, EV.openRequest).length + ownRequests(rec, el, EV.closeRequest).length).toBe(0);
    expect(rec.count(EV.open)).toBe(1);
    expect(rec.count(EV.close)).toBe(1);
    const off = controlledHost(el);
    trigger(el).focus();
    await settle();
    expect(visible(el)).toBe(true);
    trigger(el).blur();
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'blur' });
    expect(visible(el)).toBe(false);
    off();
    expectEventContract(rec.log);
  });

  it('TOOLTIP-CANCEL prism-open-request and prism-close-request are cancelable (events.ts); preventDefault() never changes `open`', async () => {
    const el = await fixture<TooltipEl>(hoverTip());
    const rec = recordEvents();
    preventAll(el, EV.openRequest);
    preventAll(el, EV.closeRequest);
    trigger(el).focus();
    await settle();
    expectCancelableRequest(ownRequests(rec, el, EV.openRequest)[0]);
    expect(el.open).toBe(false);
    await setProps(el, { open: true });
    await press('Escape');
    await settle();
    expectCancelableRequest(ownRequests(rec, el, EV.closeRequest)[0]);
    expect(el.open).toBe(true);
  });

  it('TOOLTIP-DISABLED disabled: focus and hover emit no request', async () => {
    const el = await fixture<TooltipEl>(hoverTip());
    await setProps(el, { disabled: true });
    const rec = recordEvents();
    trigger(el).focus();
    await userEvent.hover(trigger(el));
    await wait(450);
    expect(ownRequests(rec, el, EV.openRequest).length).toBe(0);
  });

  it('TOOLTIP-TOGGLE the toggletip content is announced in a polite live region (role=status) when `open` becomes true', async () => {
    const el = await fixture<TooltipEl>(toggleTip(), { lang: 'it' });
    await setProps(el, { open: true });
    await wait(300);
    expect(popup(el).getAttribute('role')).toBe('status');
    expect(liveRegionText() + (popup(el).textContent ?? '')).toContain('Il codice è sul retro della carta');
  });
});
