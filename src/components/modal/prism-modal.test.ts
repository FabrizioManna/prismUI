/**
 * QA tests — prism-modal (also the drawer via `placement`) (ux-spec v0.5 §4.1, architecture §6.11/§7.2, a11y-checklist dialog).
 * Events: src/core/events.ts @02a9fc6. Controlled: the modal opens/closes ONLY when `open` changes; Esc, close button,
 * backdrop, swipe and <form method="dialog"> emit prism-close-request (cancelable; preventDefault never changes state).
 * Exception: when the browser closes the <dialog> anyway, prism-close-request has detail.forced=true and is NOT cancelable.
 * The modal never emits prism-open-request (no trigger of its own).
 * STATUS: not executable until src/components/modal/define.ts exists.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import { userEvent, page, cdp } from 'vitest/browser';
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
  tab,
  press,
  chord,
  deepActiveElement,
  hasFocusWithin,
  containsDeep,
  expectVisibleFocusRing,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectNotCancelable,
  expectEventContract,
} from '../../../test/qa/index';

type ModalEl = HTMLElement & {
  open: boolean;
  variant: string;
  mobile: string;
  returnFocus?: HTMLElement | string;
  requestClose?: (reason?: string) => void;
};

const basic = (open = false) => html`<prism-modal heading="Modifica profilo" ?open=${open}>
  <p>Aggiorna i tuoi dati.</p>
  <input aria-label="Nome" data-qa="first" />
  <button type="button" data-qa="second">Altro</button>
  <button slot="footer" type="button" data-qa="save">Salva</button>
</prism-modal>`;

const dialog = (el: Element) => part<HTMLDialogElement>(el, 'dialog');
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const closeButton = (el: Element) => part(el, 'close-button');

/** Opener placed BEFORE the fixture (prepend) so it is never under the dialog. */
function opener(): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = 'Apri';
  b.setAttribute('data-qa-sentinel', 'opener');
  document.body.prepend(b);
  return b;
}

/** Click on the scrim: a pointer sequence on the <dialog> at a point outside the panel (hit-test, architecture §6.11). */
function clickBackdrop(el: Element) {
  const d = dialog(el);
  const init = { bubbles: true, composed: true, cancelable: true, clientX: 2, clientY: 2, button: 0 };
  d.dispatchEvent(new PointerEvent('pointerdown', init));
  d.dispatchEvent(new MouseEvent('mousedown', init));
  d.dispatchEvent(new PointerEvent('pointerup', init));
  d.dispatchEvent(new MouseEvent('mouseup', init));
  d.dispatchEvent(new MouseEvent('click', init));
}

baselineSuite({
  tag: 'prism-modal',
  id: 'MODAL',
  // the modal has no focus stop of its own while closed; focus is tested in FOCUS-MODAL below
  focusable: false,
  render: () => fixture(basic(true), { lang: 'it' }),
  touchTargets: (h) => [closeButton(h)],
});

describe('prism-modal', () => {
  afterEach(async () => {
    cleanupFixtures();
    vi.restoreAllMocks();
    await useDesktop();
  });

  it('AC-MODAL-01 open=true → top layer (:modal), role dialog, aria-modal=true, name = heading; prism-open emitted (no prism-open-request ever)', async (ctx) => {
    const el = await fixture<ModalEl>(basic());
    expect(dialog(el).open).toBe(false);
    const rec = recordEvents();
    await setProps(el, { open: true });
    const d = dialog(el);
    expect(d.localName).toBe('dialog');
    expect(d.matches(':modal'), 'showModal() → top layer').toBe(true);
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(d.getAttribute('role') ?? 'dialog').toBe('dialog');
    expect(rec.count(EV.open)).toBe(1);
    expect(rec.count(EV.openRequest), 'the modal never emits prism-open-request').toBe(0);
    expectEventContract(rec.log);
    requireChromium(ctx);
    const ax = await axInfo(d);
    expect(ax.role).toBe('dialog');
    expect(ax.name).toBe('Modifica profilo');
  });

  it('AC-MODAL-02 initial focus: [autofocus] → first focusable of the body → heading', async () => {
    let el = await fixture<ModalEl>(html`<prism-modal heading="A">
      <input aria-label="Uno" /><input aria-label="Due" autofocus data-qa="af" />
    </prism-modal>`);
    await setProps(el, { open: true });
    expect(deepActiveElement()).toBe(q(el, '[data-qa="af"]'));
    cleanupFixtures();
    el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    expect(deepActiveElement(), 'first focusable of the BODY (not the close button)').toBe(q(el, '[data-qa="first"]'));
    cleanupFixtures();
    el = await fixture<ModalEl>(html`<prism-modal heading="Solo testo"><p>Nessun controllo.</p></prism-modal>`);
    await setProps(el, { open: true });
    const heading = part(el, 'heading');
    const active = deepActiveElement();
    expect(active === heading || heading.contains(active), 'falls back to the heading (tabindex=-1)').toBe(true);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('AC-MODAL-03 Esc emits prism-close-request {reason: escape} (cancelable, not forced); native cancel is prevented; the modal stays open; consumer preventDefault does not change state', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    const rec = recordEvents();
    const nativeCancel: Event[] = [];
    dialog(el).addEventListener('cancel', (e) => nativeCancel.push(e));
    await press('Escape');
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(1);
    const r = rec.last(EV.closeRequest)!;
    expect(r.detail).toMatchObject({ reason: 'escape' });
    expect(r.detail.forced ?? false).toBe(false);
    expectCancelableRequest(r);
    if (nativeCancel.length) expect(nativeCancel[0]!.defaultPrevented, 'component prevents native cancel').toBe(true);
    expect(el.open).toBe(true);
    expect(dialog(el).open && dialog(el).matches(':modal'), 'still open').toBe(true);
    expect(rec.count(EV.close)).toBe(0);
    const stop = preventAll(el, EV.closeRequest);
    await press('Escape');
    await settle();
    expect(rec.last(EV.closeRequest)!.event.defaultPrevented).toBe(true);
    expect(dialog(el).open, 'preventDefault() changes nothing either').toBe(true);
    stop();
    await setProps(el, { open: false });
    expect(dialog(el).open).toBe(false);
  });

  it('AC-MODAL-04 open → false: prism-close emitted and focus returns to the opener; return-focus overrides it', async () => {
    const btn = opener();
    const el = await fixture<ModalEl>(basic());
    btn.focus();
    await setProps(el, { open: true });
    expect(hasFocusWithin(el)).toBe(true);
    const rec = recordEvents();
    await setProps(el, { open: false });
    expect(rec.count(EV.close)).toBe(1);
    expect(dialog(el).open).toBe(false);
    expect(document.activeElement).toBe(btn);
    const other = document.createElement('button');
    other.textContent = 'Altro target';
    other.setAttribute('data-qa-sentinel', 'rf');
    document.body.prepend(other);
    el.returnFocus = other;
    btn.focus();
    await setProps(el, { open: true });
    await setProps(el, { open: false });
    expect(document.activeElement, 'return-focus').toBe(other);
  });

  it('AC-MODAL-05 Tab and Shift+Tab cycle only inside the modal; the rest of the page is inert', async () => {
    const btn = opener();
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    for (let i = 0; i < 8; i++) {
      await tab();
      expect(hasFocusWithin(el), `Tab #${i + 1} left the modal`).toBe(true);
    }
    for (let i = 0; i < 8; i++) {
      await chord('Shift', 'Tab');
      expect(hasFocusWithin(el), `Shift+Tab #${i + 1} left the modal`).toBe(true);
    }
    btn.focus();
    expect(document.activeElement, 'outside content is inert').not.toBe(btn);
  });

  it('AC-MODAL-06 click on the scrim emits prism-close-request {reason: backdrop}; with no-backdrop-close nothing', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    const rec = recordEvents();
    clickBackdrop(el);
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'backdrop' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(dialog(el).open).toBe(true);
    // a click inside the panel is NOT a backdrop click
    rec.clear();
    await userEvent.click(q(el, 'p'));
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(0);
    cleanupFixtures();
    const nb = await fixture<ModalEl>(html`<prism-modal heading="X" no-backdrop-close><p>Testo</p></prism-modal>`);
    await setProps(nb, { open: true });
    rec.clear();
    clickBackdrop(nb);
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(0);
  });

  it('AC-MODAL-07 variant=alert: role alertdialog, initial focus on the least destructive action, no backdrop close', async (ctx) => {
    const el = await fixture<ModalEl>(html`<prism-modal heading="Eliminare il file?" variant="alert">
      <p>L'operazione non si può annullare.</p>
      <button slot="footer" type="button" data-qa="danger" data-variant="danger">Elimina</button>
      <button slot="footer" type="button" data-qa="cancel">Annulla</button>
    </prism-modal>`);
    await setProps(el, { open: true });
    const d = dialog(el);
    expect(d.getAttribute('role')).toBe('alertdialog');
    expect(deepActiveElement(), 'least destructive action (Annulla)').toBe(q(el, '[data-qa="cancel"]'));
    const rec = recordEvents();
    clickBackdrop(el);
    await settle();
    expect(rec.count(EV.closeRequest), 'alert: no backdrop close').toBe(0);
    await press('Escape');
    await settle();
    expect(rec.last(EV.closeRequest)?.detail, 'alert: Esc still emits the request').toMatchObject({ reason: 'escape' });
    requireChromium(ctx);
    expect((await axInfo(d)).role).toBe('alertdialog');
  });

  it('AC-MODAL-08 360px: mobile=fullscreen fills the viewport, header/footer fixed, "Chiudi" >= 44x44; mobile=sheet is anchored at the bottom', async () => {
    await useMobile();
    await page.viewport(360, 800);
    const long = Array.from({ length: 40 }, (_, i) => html`<p>Riga ${i + 1}</p>`);
    const el = await fixture<ModalEl>(
      html`<prism-modal heading="Modulo" mobile="fullscreen">${long}<button slot="footer" type="button">Salva</button></prism-modal>`,
      { lang: 'it' },
    );
    await setProps(el, { open: true });
    const panel = partMaybe(el, 'panel') ?? dialog(el);
    const r = panel.getBoundingClientRect();
    expect(Math.round(r.width)).toBeGreaterThanOrEqual(window.innerWidth - 1);
    expect(Math.round(r.height)).toBeGreaterThanOrEqual(window.innerHeight - 1);
    const header = part(el, 'header');
    const footer = part(el, 'footer');
    const body = part(el, 'body');
    const h0 = header.getBoundingClientRect().top;
    const f0 = footer.getBoundingClientRect().bottom;
    body.scrollTop = 400;
    await settle();
    expect(body.scrollTop, 'only the body scrolls').toBeGreaterThan(0);
    expect(header.getBoundingClientRect().top).toBeCloseTo(h0, 0);
    expect(footer.getBoundingClientRect().bottom).toBeCloseTo(f0, 0);
    expect(f0).toBeLessThanOrEqual(window.innerHeight + 1);
    const close = closeButton(el);
    expect(isRendered(close)).toBe(true);
    expectTargetAtLeast(close, 44, 'Chiudi (fullscreen)');
    cleanupFixtures();
    const s = await fixture<ModalEl>(html`<prism-modal heading="Conferma" mobile="sheet"><p>Sei sicuro?</p></prism-modal>`);
    await setProps(s, { open: true });
    const sp = (partMaybe(s, 'panel') ?? dialog(s)).getBoundingClientRect();
    expect(Math.abs(sp.bottom - window.innerHeight), 'sheet anchored at the bottom').toBeLessThanOrEqual(2);
    expect(sp.height).toBeLessThanOrEqual(window.innerHeight * 0.85 + 2);
  });

  it('AC-MODAL-09 bottom sheet: swipe down emits prism-close-request {reason: swipe}; a visible "Chiudi" button is always present', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    await page.viewport(360, 800);
    const el = await fixture<ModalEl>(
      html`<prism-modal heading="Conferma" mobile="sheet"><p>Sei sicuro?</p></prism-modal>`,
      { lang: 'it' },
    );
    await setProps(el, { open: true });
    expect(isRendered(closeButton(el)), 'visible close button (WCAG 2.5.7 alternative)').toBe(true);
    const handle = partMaybe(el, 'handle');
    if (handle) expect(handle.getAttribute('aria-hidden')).toBe('true');
    const start = (handle ?? part(el, 'header')).getBoundingClientRect();
    const frame = window.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const x = frame.left + start.left + start.width / 2;
    const y = frame.top + start.top + start.height / 2;
    const rec = recordEvents();
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', py: number) =>
      cdp().send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: py }] });
    await send('touchStart', y);
    for (let dy = 40; dy <= 240; dy += 40) await send('touchMove', y + dy);
    await send('touchEnd', y + 240);
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'swipe' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open).toBe(true);
  });

  it('AC-MODAL-11 no show/hide/open/close/toggle methods; the <dialog> is not reachable from the light DOM', async () => {
    const el = await fixture<ModalEl>(basic());
    for (const m of ['show', 'hide', 'toggle', 'close', 'showModal'])
      expect(typeof (el as any)[m], `method ${m}() must not exist`).not.toBe('function');
    expect(typeof el.open).toBe('boolean');
    expect(document.querySelector('dialog'), 'dialog lives in the shadow root').toBeNull();
    expect(el.querySelector('dialog')).toBeNull();
  });

  it('MODAL-CLOSE-BUTTON click emits prism-close-request {reason: close-button}; name "Chiudi" (lang it); a consumer closes it', async (ctx) => {
    const el = await fixture<ModalEl>(basic(), { lang: 'it' });
    await setProps(el, { open: true });
    const rec = recordEvents();
    await userEvent.click(closeButton(el));
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'close-button' });
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(dialog(el).open, 'no consumer: still open').toBe(true);
    const off = controlledHost(el);
    await userEvent.click(closeButton(el));
    await settle();
    expect(el.open).toBe(false);
    expect(dialog(el).open).toBe(false);
    expect(rec.count(EV.close)).toBe(1);
    off();
    expectEventContract(rec.log);
    requireChromium(ctx);
    await setProps(el, { open: true });
    expect((await axInfo(closeButton(el))).name).toBe('Chiudi');
  });

  it('MODAL-CANCEL a consumer that calls preventDefault() on prism-close-request: `open` and the dialog are unchanged for every reason', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    preventAll(el, EV.closeRequest);
    const rec = recordEvents();
    await press('Escape');
    await userEvent.click(closeButton(el));
    clickBackdrop(el);
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(3);
    rec.of(EV.closeRequest).forEach((r) => {
      expectCancelableRequest(r);
      expect(r.event.defaultPrevented).toBe(true);
    });
    expect(el.open).toBe(true);
    expect(dialog(el).open).toBe(true);
  });

  it('MODAL-FORCED the browser closes the dialog anyway (non-cancelable cancel): prism-close-request {forced: true} is NOT cancelable', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    const rec = recordEvents();
    // simulate a browser-forced close: a non-cancelable `cancel` (canPreventClose = false) followed by the native close
    dialog(el).dispatchEvent(new Event('cancel', { cancelable: false }));
    dialog(el).close();
    await settle();
    const r = rec.last(EV.closeRequest);
    expect(r, 'forced close must still be reported').toBeTruthy();
    expect(r!.detail.forced).toBe(true);
    expectNotCancelable(r);
    expectEventContract(rec.log);
  });

  it('MODAL-FORM submit of an inner <form method="dialog"> emits prism-close-request {reason: form, returnValue} and does not close', async () => {
    const el = await fixture<ModalEl>(html`<prism-modal heading="Scegli">
      <form method="dialog"><button value="ok" data-qa="ok">OK</button></form>
    </prism-modal>`);
    await setProps(el, { open: true });
    const rec = recordEvents();
    await userEvent.click(q(el, '[data-qa="ok"]'));
    await settle();
    expect(rec.last(EV.closeRequest)?.detail).toMatchObject({ reason: 'form', returnValue: 'ok' });
    expect(el.open).toBe(true);
    expect(dialog(el).open).toBe(true);
  });

  it('MODAL-API requestClose(reason) only emits prism-close-request (state unchanged)', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    expect(typeof el.requestClose).toBe('function');
    const rec = recordEvents();
    el.requestClose!('api');
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(1);
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(dialog(el).open).toBe(true);
  });

  it('MODAL-PROP open via property emits prism-open/prism-close (reason property) and no request events', async () => {
    const el = await fixture<ModalEl>(basic());
    const rec = recordEvents();
    await setProps(el, { open: true });
    await setProps(el, { open: false });
    expect(rec.count(EV.openRequest) + rec.count(EV.closeRequest)).toBe(0);
    expect(rec.types().filter((t) => t === EV.open || t === EV.close)).toEqual([EV.open, EV.close]);
  });

  it('MODAL-DRAWER placement=end is a modal drawer anchored to the inline end (start in RTL)', async () => {
    const el = await fixture<ModalEl>(html`<prism-modal heading="Filtri" placement="end"><p>x</p></prism-modal>`);
    await setProps(el, { open: true });
    const r = (partMaybe(el, 'panel') ?? dialog(el)).getBoundingClientRect();
    expect(dialog(el).matches(':modal')).toBe(true);
    expect(Math.abs(r.right - window.innerWidth)).toBeLessThanOrEqual(2);
    cleanupFixtures();
    const rtl = await fixture<ModalEl>(html`<prism-modal heading="Filtri" placement="end"><p>x</p></prism-modal>`, {
      dir: 'rtl',
    });
    await setProps(rtl, { open: true });
    const rr = (partMaybe(rtl, 'panel') ?? dialog(rtl)).getBoundingClientRect();
    expect(Math.abs(rr.left)).toBeLessThanOrEqual(2);
  });

  it('FOCUS-MODAL the close button is reached with Tab and shows a visible >= 2px outline (F-1…F-3)', async () => {
    const el = await fixture<ModalEl>(basic());
    await setProps(el, { open: true });
    const close = closeButton(el);
    for (let i = 0; i < 6 && !containsDeep(close, deepActiveElement()); i++) await tab();
    expect(containsDeep(close, deepActiveElement()), 'close button not reachable with Tab').toBe(true);
    expectVisibleFocusRing(el);
  });
});
