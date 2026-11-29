/**
 * QA tests — prism-toast + prism-toast-region (ux-spec v0.5 §4.3, AC-TOAST-01..14; AC-TOAST-12 is manual).
 * Events (src/core/events.ts + ux-spec §4.3): prism-toast-dismiss { id, reason } and prism-action { id } are NOT
 * cancelable; prism-open / prism-close { id } are notifications. Controlled: the region never adds, queues or removes
 * items of `toasts`, and a toast never removes itself.
 * Timers: fake setTimeout/Date only (requestAnimationFrame stays real so settle() works).
 * Mobile: the viewport is always set BEFORE the mount (WebKit does not re-evaluate media queries after a resize).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { userEvent, cdp, page as bpage } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  partMaybe,
  flatText,
  recordEvents,
  EV,
  consumer,
  axInfo,
  requireChromium,
  baselineSuite,
  press,
  deepActiveElement,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectNotCancelable,
  expectEventContract,
  expectNoAxeViolations,
  expectNoPageHorizontalScroll,
} from '../../../test/qa/index';

type Item = { id: string; variant?: string; heading?: string; message: string; duration?: number; action?: { label: string } };
type RegionEl = HTMLElement & { toasts: Item[] };
type ToastEl = HTMLElement & { toastId: string };
const it_ = { lang: 'it' } as const;
const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] } as Parameters<typeof vi.useFakeTimers>[0];
const items = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, message: `Messaggio ${i + 1}` }));
const regionOf = (list: Item[], attrs: { maxVisible?: number; scale?: number; noAuto?: boolean } = {}) =>
  fixture<RegionEl>(
    html`<prism-toast-region
      .toasts=${list}
      max-visible=${ifDefined(attrs.maxVisible)}
      duration-scale=${attrs.scale ?? 1}
      ?no-auto-dismiss=${!!attrs.noAuto}
    ></prism-toast-region>`,
    it_,
  );
const toasts = (r: Element) => Array.from(r.shadowRoot!.querySelectorAll<ToastEl>('prism-toast'));
const visibleIds = (r: Element) => toasts(r).map((t) => t.toastId);
const dismisses = (rec: ReturnType<typeof recordEvents>) => rec.of(EV.toastDismiss).map((r) => r.detail);
const outsideButton = (label = 'Fuori') => {
  const b = document.createElement('button');
  b.textContent = label;
  b.setAttribute('data-qa-outside', '');
  document.body.prepend(b);
  return b;
};
async function advance(ms: number) {
  vi.advanceTimersByTime(ms);
  await Promise.resolve();
}
async function parkMouse() {
  const b = outsideButton('parcheggio');
  await userEvent.hover(b);
}
/** Real touch (CDP, Chromium) at the centre of target; optional horizontal drag; returns once released (or held). */
async function touch(target: Element, opts: { dx?: number; hold?: boolean } = {}) {
  const r = target.getBoundingClientRect();
  const f = window.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const x = f.left + r.left + r.width / 2;
  const y = f.top + r.top + r.height / 2;
  await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  const steps = 8;
  for (let i = 1; opts.dx && i <= steps; i++)
    await cdp().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (opts.dx * i) / steps, y }] });
  if (!opts.hold) await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

baselineSuite({
  tag: 'prism-toast',
  id: 'TOAST',
  focusable: true,
  render: () =>
    fixture(
      html`<prism-toast toast-id="t1" variant="success" heading="File caricato" message="Il documento è stato salvato." action-label="Annulla"></prism-toast>`,
      it_,
    ),
  touchTargets: (h) => [part(h, 'action'), part(h, 'close-button')],
});

describe('prism-toast-region', () => {
  afterEach(async () => {
    vi.useRealTimers();
    cleanupFixtures();
    document.querySelectorAll('[data-qa-outside]').forEach((n) => n.remove());
    await useDesktop();
  });

  it('TOAST-REGION-AXE region with 3 toasts (info, warning with action, danger): no axe violations, desktop and mobile 390x844', async () => {
    const list: Item[] = [
      { id: 'a', variant: 'info', heading: 'Sincronizzato', message: 'Tutto aggiornato.' },
      { id: 'b', variant: 'warning', message: 'Spazio quasi esaurito.', action: { label: 'Gestisci' } },
      { id: 'c', variant: 'danger', heading: 'Errore', message: 'Invio non riuscito.' },
    ];
    await useDesktop();
    let r = await regionOf(list);
    await expectNoAxeViolations(r);
    cleanupFixtures();
    await useMobile();
    r = await regionOf(list);
    await expectNoAxeViolations(r);
  });

  it('AC-TOAST-01 the live regions role=status and role=alert exist before the first toast; the region is a landmark named "Notifiche"', async (ctx) => {
    const r = await regionOf([]);
    const polite = part(r, 'live-polite');
    const assertive = part(r, 'live-assertive');
    expect(polite.getAttribute('role')).toBe('status');
    expect(polite.getAttribute('aria-live')).toBe('polite');
    expect(assertive.getAttribute('role')).toBe('alert');
    expect(assertive.getAttribute('aria-live')).toBe('assertive');
    const reg = part(r, 'region');
    expect(reg.getAttribute('role')).toBe('region');
    expect(reg.getAttribute('aria-label')).toBe('Notifiche');
    requireChromium(ctx);
    const ax = await axInfo(reg);
    expect(ax.role).toBe('region');
    expect(ax.name).toBe('Notifiche');
  });

  it('AC-TOAST-02 a success toast is written to the polite region (with prefix), a danger one to the assertive region; no request/dismiss/action events', async () => {
    const r = await regionOf([]);
    const rec = recordEvents();
    await setProps(r, { toasts: [{ id: 's', variant: 'success', message: 'Salvato.' }] });
    expect(flatText(part(r, 'live-polite'))).toContain('Operazione riuscita: Salvato.');
    expect(flatText(part(r, 'live-assertive'))).toBe('');
    await setProps(r, { toasts: [...r.toasts, { id: 'd', variant: 'danger', message: 'Invio non riuscito.' }] });
    expect(flatText(part(r, 'live-assertive'))).toContain('Errore: Invio non riuscito.');
    expect(flatText(part(r, 'live-polite'))).not.toContain('Invio non riuscito');
    expect(rec.count(EV.toastDismiss) + rec.count(EV.action) + rec.count(EV.openRequest) + rec.count(EV.closeRequest)).toBe(0);
    expect(rec.of(EV.open).map((e) => e.detail.id), 'only prism-open notifications').toEqual(['s', 'd']);
    expectEventContract(rec.log);
  });

  it('AC-TOAST-02b screen-reader prefix per variant (DOC-12, decided): "Informazione:", "Operazione riuscita:", "Attenzione:" in the polite region, "Errore:" in the assertive one, and the same sr-only prefix inside each toast', async () => {
    const r = await regionOf(
      [
        { id: 'i', variant: 'info', message: 'Uno.' },
        { id: 's', variant: 'success', message: 'Due.' },
        { id: 'w', variant: 'warning', message: 'Tre.' },
      ],
      { maxVisible: 4 },
    );
    await setProps(r, { toasts: [...r.toasts, { id: 'd', variant: 'danger', message: 'Quattro.' }] });
    const polite = flatText(part(r, 'live-polite'));
    expect(polite).toContain('Informazione: Uno.');
    expect(polite).toContain('Operazione riuscita: Due.');
    expect(polite).toContain('Attenzione: Tre.');
    expect(flatText(part(r, 'live-assertive'))).toContain('Errore: Quattro.');
    const prefixes = toasts(r).map((t) => flatText(t.shadowRoot!.querySelector('.sr-only')!));
    expect(prefixes).toEqual(['Informazione:', 'Operazione riuscita:', 'Attenzione:', 'Errore:']);
  });

  it('AC-TOAST-03 a toast appearing does not move document.activeElement', async () => {
    const r = await regionOf([]);
    const b = outsideButton();
    b.focus();
    await setProps(r, { toasts: items(2) });
    expect(document.activeElement).toBe(b);
    expect(deepActiveElement()).toBe(b);
  });

  it('AC-TOAST-04 info: prism-toast-dismiss {reason: timeout} at 6 s (not before), not cancelable, and the toast stays; warning at 8 s; danger never', async () => {
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    const r = await regionOf([
      { id: 'i', variant: 'info', message: 'Breve.' },
      { id: 'w', variant: 'warning', message: 'Attenzione breve.' },
      { id: 'd', variant: 'danger', message: 'Grave.' },
    ]);
    await advance(5999);
    expect(dismisses(rec)).toEqual([]);
    await advance(1);
    expect(dismisses(rec)).toEqual([{ id: 'i', reason: 'timeout' }]);
    expectNotCancelable(rec.last(EV.toastDismiss));
    await advance(1999);
    expect(dismisses(rec).length).toBe(1);
    await advance(1);
    expect(dismisses(rec)).toEqual([
      { id: 'i', reason: 'timeout' },
      { id: 'w', reason: 'timeout' },
    ]);
    await advance(120000);
    expect(dismisses(rec).map((d) => d.id), 'danger never times out; no repeats').toEqual(['i', 'w']);
    await settle();
    expect(visibleIds(r), 'controlled: nothing removed').toEqual(['i', 'w', 'd']);
  });

  it('AC-TOAST-05 with an action: no timeout even with duration; Enter on the action emits prism-action {id} (not cancelable) and no dismiss; the toast stays', async () => {
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    const r = await regionOf([{ id: 'u', message: 'Elemento eliminato.', duration: 3000, action: { label: 'Annulla' } }]);
    await advance(120000);
    expect(rec.count(EV.toastDismiss)).toBe(0);
    vi.useRealTimers();
    const action = part(toasts(r)[0]!, 'action');
    expect(flatText(action)).toBe('Annulla');
    action.focus();
    await press('Enter');
    await settle();
    expect(rec.of(EV.action).map((e) => e.detail)).toEqual([{ id: 'u' }]);
    expectNotCancelable(rec.last(EV.action));
    expect(rec.count(EV.toastDismiss)).toBe(0);
    expect(visibleIds(r)).toEqual(['u']);
  });

  it('AC-TOAST-06 hovering pauses the timer; on leave it resumes with the time left, at least 2 s', async () => {
    // Deterministic hover (OSS-TOAST-06): pointerenter/pointerleave are dispatched on the toast host, where the
    // component listens, instead of moving the real mouse (on WebKit userEvent.hover under fake timers let the
    // clock run before the pause). The real mouse is parked outside so it cannot add its own enter/leave.
    await parkMouse();
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    const r = await regionOf([{ id: 'h', message: 'Passa sopra.' }]);
    const toast = toasts(r)[0]!;
    const pointer = (type: 'pointerenter' | 'pointerleave') =>
      toast.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', pointerId: 1, isPrimary: true }));
    await advance(5000);
    pointer('pointerenter');
    await advance(30000);
    expect(rec.count(EV.toastDismiss), 'paused while hovered').toBe(0);
    pointer('pointerleave');
    await advance(1999);
    expect(rec.count(EV.toastDismiss), 'resumes with >= 2 s (1 s was left)').toBe(0);
    await advance(1);
    expect(dismisses(rec)).toEqual([{ id: 'h', reason: 'timeout' }]);
  });

  it('AC-TOAST-07 focus inside (no hover) pauses the timer; on blur it resumes with the time left, at least 2 s', async () => {
    await parkMouse();
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    const r = await regionOf([{ id: 'f', message: 'Focus.' }]);
    const out = outsideButton();
    await advance(4500);
    part(toasts(r)[0]!, 'close-button').focus();
    await advance(30000);
    expect(rec.count(EV.toastDismiss), 'paused while focused').toBe(0);
    out.focus();
    await advance(1999);
    expect(rec.count(EV.toastDismiss)).toBe(0);
    await advance(1);
    expect(dismisses(rec)).toEqual([{ id: 'f', reason: 'timeout' }]);
  });

  it('TOAST-PAUSE-HIDDEN the timer pauses while the page is hidden (visibilitychange) and resumes with >= 2 s', async () => {
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    await regionOf([{ id: 'v', message: 'Pagina nascosta.' }]);
    await advance(5500);
    const set = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    try {
      set(true);
      await advance(60000);
      expect(rec.count(EV.toastDismiss)).toBe(0);
      set(false);
      await advance(1999);
      expect(rec.count(EV.toastDismiss)).toBe(0);
      await advance(1);
      expect(dismisses(rec)).toEqual([{ id: 'v', reason: 'timeout' }]);
    } finally {
      delete (document as unknown as Record<string, unknown>).hidden;
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  it('AC-TOAST-08 duration-scale=10 → info timeout at 60 s; no-auto-dismiss → never', async () => {
    vi.useFakeTimers(FAKE);
    let rec = recordEvents();
    await regionOf([{ id: 'x', message: 'Scala.' }], { scale: 10 });
    await advance(59999);
    expect(rec.count(EV.toastDismiss)).toBe(0);
    await advance(1);
    expect(dismisses(rec)).toEqual([{ id: 'x', reason: 'timeout' }]);
    rec.stop();
    cleanupFixtures();
    rec = recordEvents();
    await regionOf([{ id: 'y', message: 'Mai.' }], { noAuto: true });
    await advance(600000);
    expect(rec.count(EV.toastDismiss)).toBe(0);
  });

  it('AC-TOAST-09 F6 moves focus to the first toast; Esc emits dismiss {reason: escape}; when the owner removes it focus returns to the previous element', async () => {
    const r = await regionOf([{ id: 'k', message: 'Tastiera.', variant: 'danger' }]);
    const b = outsideButton('Salva');
    b.focus();
    const rec = recordEvents();
    consumer(r, EV.toastDismiss, (el, d) => {
      el.toasts = el.toasts.filter((t) => t.id !== d.id);
    });
    await userEvent.keyboard('{F6}');
    await settle();
    expect(toasts(r)[0]!.shadowRoot!.contains(deepActiveElement()), 'focus in the first toast').toBe(true);
    await press('Escape');
    await settle();
    expect(dismisses(rec)).toEqual([{ id: 'k', reason: 'escape' }]);
    expectNotCancelable(rec.last(EV.toastDismiss));
    expect(toasts(r).length).toBe(0);
    expect(deepActiveElement(), 'focus back on "Salva"').toBe(b);
  });

  it('TOAST-FOCUS-NEXT when the owner removes the focused toast and others remain, focus goes to the next toast', async () => {
    const r = await regionOf([
      { id: 'a', message: 'Uno.', variant: 'danger' },
      { id: 'b', message: 'Due.', variant: 'danger' },
    ]);
    outsideButton().focus();
    consumer(r, EV.toastDismiss, (el, d) => {
      el.toasts = el.toasts.filter((t) => t.id !== d.id);
    });
    await userEvent.keyboard('{F6}');
    await press('Escape');
    await settle();
    expect(visibleIds(r)).toEqual(['b']);
    expect(toasts(r)[0]!.shadowRoot!.contains(deepActiveElement())).toBe(true);
  });

  it('AC-TOAST-10 the close button is named "Chiudi notifica"; click emits dismiss {reason: close-button} and the toast stays without an owner', async () => {
    const r = await regionOf([{ id: 'c', message: 'Chiudimi.', variant: 'danger' }]);
    const close = part(toasts(r)[0]!, 'close-button');
    expect(close.getAttribute('aria-label')).toBe('Chiudi notifica');
    const rec = recordEvents();
    await userEvent.click(close);
    await settle();
    expect(dismisses(rec)).toEqual([{ id: 'c', reason: 'close-button' }]);
    expectNotCancelable(rec.last(EV.toastDismiss));
    expect(visibleIds(r)).toEqual(['c']);
  });

  it('AC-TOAST-10b close and action are >= 44x44 with pointer: coarse at 390x844 (viewport before mount)', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    const r = await regionOf([{ id: 'm', message: 'Touch.', variant: 'danger', action: { label: 'Riprova' } }]);
    const t = toasts(r)[0]!;
    expectTargetAtLeast(part(t, 'close-button'), 44, 'close-button');
    expectTargetAtLeast(part(t, 'action'), 44, 'action');
  });

  it('AC-TOAST-11 at 360px (before mount) the region is at the bottom, full width, padding >= safe-area; no horizontal scroll; close button visible', async () => {
    await bpage.viewport(360, 800);
    const r = await regionOf([{ id: 'b', message: 'In basso.', variant: 'danger' }]);
    const rect = r.getBoundingClientRect();
    expect(Math.round(rect.left)).toBe(0);
    expect(Math.round(rect.right)).toBe(window.innerWidth);
    expect(Math.abs(rect.bottom - window.innerHeight)).toBeLessThanOrEqual(1);
    expect(parseFloat(getComputedStyle(r).paddingBottom)).toBeGreaterThanOrEqual(16);
    const close = part(toasts(r)[0]!, 'close-button');
    const c = close.getBoundingClientRect();
    expect(c.width > 0 && c.right <= window.innerWidth && c.bottom <= window.innerHeight).toBe(true);
    expectNoPageHorizontalScroll();
  });

  it('AC-TOAST-11b swipe (real CDP touch at 390x844) emits dismiss {reason: swipe}; the toast stays without an owner', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    const r = await regionOf([{ id: 's', message: 'Scorri per chiudere.', variant: 'danger' }]);
    const rec = recordEvents();
    await touch(part(toasts(r)[0]!, 'message'), { dx: 220 });
    await settle();
    expect(dismisses(rec)).toEqual([{ id: 's', reason: 'swipe' }]);
    expect(visibleIds(r)).toEqual(['s']);
  });

  it('TOAST-PAUSE-TOUCH a finger resting on the toast pauses the timer (real CDP touch)', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    vi.useFakeTimers(FAKE);
    const rec = recordEvents();
    const r = await regionOf([{ id: 'p', message: 'Dito appoggiato.' }]);
    await advance(5000);
    await touch(part(toasts(r)[0]!, 'message'), { hold: true });
    await advance(30000);
    expect(rec.count(EV.toastDismiss)).toBe(0);
    await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await advance(1999);
    expect(rec.count(EV.toastDismiss)).toBe(0);
    await advance(1);
    expect(dismisses(rec)).toEqual([{ id: 'p', reason: 'timeout' }]);
  });

  it('AC-TOAST-13 5 toasts, no max-visible: 1 visible at 360px; the queue is untouched, unannounced, without prism-open and without timers; removing the visible one promotes the next', async () => {
    await bpage.viewport(360, 800);
    vi.useFakeTimers(FAKE);
    const list = Object.freeze(items(5)) as unknown as Item[];
    const rec = recordEvents();
    const r = await regionOf(list);
    expect(visibleIds(r)).toEqual(['t1']);
    expect(rec.of(EV.open).map((e) => e.detail.id)).toEqual(['t1']);
    expect(part(r, 'live-polite').childElementCount, 'only the visible one is announced').toBe(1);
    await advance(30000);
    expect(dismisses(rec), 'queued timers never started').toEqual([{ id: 't1', reason: 'timeout' }]);
    expect(r.toasts).toBe(list);
    await setProps(r, { toasts: list.slice(1) });
    expect(visibleIds(r)).toEqual(['t2']);
    expect(rec.of(EV.open).map((e) => e.detail.id)).toEqual(['t1', 't2']);
    expect(rec.of(EV.close).map((e) => e.detail.id)).toEqual(['t1']);
    expect(flatText(part(r, 'live-polite'))).toContain('Messaggio 2');
    expect(flatText(part(r, 'live-polite'))).not.toContain('Messaggio 3');
    await advance(5999);
    expect(dismisses(rec).length).toBe(1);
    await advance(1);
    expect(dismisses(rec)[1]).toEqual({ id: 't2', reason: 'timeout' });
  });

  it('AC-TOAST-13b 5 toasts, no max-visible: the first 3 are visible at 1024px (viewport before mount)', async () => {
    await bpage.viewport(1024, 768);
    const rec = recordEvents();
    const r = await regionOf(items(5));
    expect(visibleIds(r)).toEqual(['t1', 't2', 't3']);
    expect(rec.of(EV.open).map((e) => e.detail.id)).toEqual(['t1', 't2', 't3']);
    expect(r.toasts.length).toBe(5);
  });

  it('AC-TOAST-14 max-visible=2 shows 2 toasts both at 360px and at 1024px; the region never modifies toasts', async () => {
    for (const [w, h] of [
      [360, 800],
      [1024, 768],
    ] as const) {
      await bpage.viewport(w, h);
      const list = Object.freeze(items(5)) as unknown as Item[];
      const r = await regionOf(list, { maxVisible: 2 });
      expect(visibleIds(r), `${w}px`).toEqual(['t1', 't2']);
      expect(r.toasts).toBe(list);
      expect(r.toasts.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4', 't5']);
      cleanupFixtures();
    }
  });

  it('TOAST-CTRL setting toasts emits no dismiss/action; a dismissed toast is never removed by the component; standalone prism-toast dismiss is not cancelable', async () => {
    const rec = recordEvents();
    const r = await regionOf(items(2));
    await setProps(r, { toasts: items(3) });
    await setProps(r, { toasts: [] });
    expect(rec.count(EV.toastDismiss) + rec.count(EV.action)).toBe(0);
    cleanupFixtures();
    const t = await fixture<ToastEl>(html`<prism-toast toast-id="solo" variant="danger" message="Da solo."></prism-toast>`, it_);
    await userEvent.click(part(t, 'close-button'));
    await settle();
    expect(rec.of(EV.toastDismiss).map((e) => e.detail)).toEqual([{ id: 'solo', reason: 'close-button' }]);
    expect(t.isConnected).toBe(true);
    expect(partMaybe(t, 'base')).not.toBeNull();
  });
});
