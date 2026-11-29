/**
 * QA tests — prism-alert. ux-spec v0.5 has no AC-ALERT section yet (qa-bugs.md DOC-10): the criteria
 * AC-ALERT-01..10 (test-plan.md §10.2, QA supplementary) come from architecture.md §6.31 (+ the FE implementation
 * note of 29/11) and the shared rules of the ux-spec (§1.3 events, §1.6 touch targets). Controlled: no visibility property; X and Esc (focus inside) only emit
 * prism-close-request { reason } (cancelable), the app removes the alert. live polite → role status, assertive → alert.
 * Mobile: the viewport is set BEFORE the mount.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import '../button/define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  partMaybe,
  $$,
  flatText,
  recordEvents,
  EV,
  consumer,
  axInfo,
  requireChromium,
  baselineSuite,
  press,
  tab,
  addSentinels,
  deepActiveElement,
  useDesktop,
  useMobile,
  expectTargetAtLeast,
  expectCancelableRequest,
  expectEventContract,
  expectNoPageHorizontalScroll,
} from '../../../test/qa/index';

type AlertEl = HTMLElement & { live: string; heading: string; variant: string; dismissible: boolean };
const it_ = { lang: 'it' } as const;
const dismissible = (variant = 'danger') =>
  fixture<AlertEl>(
    html`<prism-alert variant=${variant} heading="Pagamento non riuscito" dismissible
      >La carta è stata rifiutata.<prism-button slot="actions">Riprova</prism-button></prism-alert
    >`,
    it_,
  );
const srPrefix = (el: Element) => flatText(el.shadowRoot!.querySelector('.sr-only')!);
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);

baselineSuite({
  tag: 'prism-alert',
  id: 'ALERT',
  focusable: true,
  render: () => dismissible(),
  touchTargets: (h) => [part(h, 'close-button')],
});

describe('prism-alert', () => {
  afterEach(async () => {
    cleanupFixtures();
    document.querySelectorAll('[data-qa-outside]').forEach((n) => n.remove());
    await useDesktop();
  });

  it('AC-ALERT-01 the variant is not colour only: localised sr-only prefix per intent and an aria-hidden icon; no-icon removes the icon', async () => {
    const expected: Record<string, string> = {
      info: 'Informazione:',
      success: 'Operazione riuscita:',
      warning: 'Attenzione:',
      danger: 'Errore:',
    };
    for (const [variant, prefix] of Object.entries(expected)) {
      const el = await fixture<AlertEl>(html`<prism-alert variant=${variant}>Testo</prism-alert>`, it_);
      expect(srPrefix(el), variant).toBe(prefix);
      expect(part(el, 'icon').getAttribute('aria-hidden')).toBe('true');
      cleanupFixtures();
    }
    const el = await fixture<AlertEl>(html`<prism-alert no-icon>Testo</prism-alert>`, it_);
    expect(partMaybe(el, 'icon')).toBeNull();
  });

  it('AC-ALERT-02 by default no live role (static content); live="polite" → role status, live="assertive" → role alert; setting live emits nothing', async (ctx) => {
    requireChromium(ctx);
    const el = await fixture<AlertEl>(html`<prism-alert variant="info">Aggiornamento disponibile.</prism-alert>`, it_);
    const rec = recordEvents();
    expect(['generic', 'none', ''].includes((await axInfo(el)).role), `default role: ${(await axInfo(el)).role}`).toBe(true);
    await setProps(el, { live: 'polite' });
    expect((await axInfo(el)).role).toBe('status');
    await setProps(el, { live: 'assertive' });
    expect((await axInfo(el)).role).toBe('alert');
    await setProps(el, { live: 'off' });
    expect((await axInfo(el)).role).not.toBe('alert');
    expect(rec.log.filter((r) => r.type.startsWith('prism-')).length).toBe(0);
  });

  it('AC-ALERT-02b live as an attribute at mount: assertive → role alert', async (ctx) => {
    requireChromium(ctx);
    const el = await fixture<AlertEl>(html`<prism-alert live="assertive" variant="danger">Connessione persa.</prism-alert>`, it_);
    expect((await axInfo(el)).role).toBe('alert');
  });

  it('AC-ALERT-03 X ("Chiudi avviso") emits prism-close-request {reason: close-button}, cancelable; without an owner the alert stays', async () => {
    const el = await dismissible();
    const close = part(el, 'close-button');
    expect(close.localName).toBe('button');
    expect(close.getAttribute('aria-label')).toBe('Chiudi avviso');
    const rec = recordEvents();
    await userEvent.click(close);
    await settle();
    const r = own(rec, el, EV.closeRequest);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ reason: 'close-button' });
    expectCancelableRequest(r[0]);
    expect(el.isConnected && !el.hidden, 'controlled: the alert stays').toBe(true);
    expectEventContract(rec.log);
  });

  it('AC-ALERT-03b close-label overrides the close button name', async () => {
    const el = await fixture<AlertEl>(html`<prism-alert dismissible close-label="Nascondi messaggio">x</prism-alert>`, it_);
    expect(part(el, 'close-button').getAttribute('aria-label')).toBe('Nascondi messaggio');
  });

  it('AC-ALERT-04 Esc with focus inside emits prism-close-request {reason: escape} (cancelable); Esc with focus outside emits nothing', async () => {
    const el = await dismissible();
    const out = document.createElement('button');
    out.textContent = 'Fuori';
    out.setAttribute('data-qa-outside', '');
    document.body.prepend(out);
    const rec = recordEvents();
    out.focus();
    await press('Escape');
    expect(own(rec, el, EV.closeRequest).length, 'focus outside').toBe(0);
    el.querySelector<HTMLElement>('prism-button')!.focus();
    await press('Escape');
    await settle();
    const r = own(rec, el, EV.closeRequest);
    expect(r.map((x) => x.detail.reason)).toEqual(['escape']);
    expectCancelableRequest(r[0]);
    part(el, 'close-button').focus();
    await press('Escape');
    expect(own(rec, el, EV.closeRequest).length).toBe(2);
  });

  it('AC-ALERT-04b without dismissible there is no close button and Esc emits nothing', async () => {
    const el = await fixture<AlertEl>(
      html`<prism-alert variant="warning">Testo<prism-button slot="actions">Dettagli</prism-button></prism-alert>`,
      it_,
    );
    expect(partMaybe(el, 'close-button')).toBeNull();
    const rec = recordEvents();
    el.querySelector<HTMLElement>('prism-button')!.focus();
    await press('Escape');
    expect(own(rec, el, EV.closeRequest).length).toBe(0);
  });

  it('AC-ALERT-05 heading-level 1–6 gives role heading with aria-level; 0 (default) is bold text without heading role', async () => {
    const el = await fixture<AlertEl>(html`<prism-alert heading="Titolo" heading-level="2">x</prism-alert>`, it_);
    const h = part(el, 'heading');
    expect(h.getAttribute('role')).toBe('heading');
    expect(h.getAttribute('aria-level')).toBe('2');
    cleanupFixtures();
    const el0 = await fixture<AlertEl>(html`<prism-alert heading="Titolo">x</prism-alert>`, it_);
    expect(part(el0, 'heading').hasAttribute('role')).toBe(false);
    expect(part(el0, 'heading').localName).toBe('strong');
  });

  it('AC-ALERT-06 slots: heading slot replaces the property; actions part hidden when empty', async () => {
    const el = await fixture<AlertEl>(html`<prism-alert><span slot="heading">Dal slot</span>Messaggio</prism-alert>`, it_);
    expect(partMaybe(el, 'heading')).not.toBeNull();
    expect(part(el, 'actions').hidden).toBe(true);
  });

  it('AC-ALERT-07 changing variant/heading/dismissible/live emits no events; with an owner that removes it, the alert leaves the DOM', async () => {
    const el = await dismissible();
    const rec = recordEvents();
    await setProps(el, { variant: 'success', heading: 'Fatto', live: 'polite', dismissible: false });
    await setProps(el, { dismissible: true });
    expect(rec.log.filter((r) => r.type.startsWith('prism-')).length).toBe(0);
    consumer(el, EV.closeRequest, (a) => a.remove());
    await userEvent.click(part(el, 'close-button'));
    expect(el.isConnected).toBe(false);
  });

  it('AC-ALERT-07b preventDefault on prism-close-request changes nothing in the component (it never hides itself)', async () => {
    const el = await dismissible();
    el.addEventListener(EV.closeRequest, (e) => e.preventDefault());
    await userEvent.click(part(el, 'close-button'));
    await settle();
    expect(el.isConnected && !el.hidden).toBe(true);
    expect(part(el, 'base').getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('AC-ALERT-08 Tab order: app actions then close button', async () => {
    const el = await dismissible();
    const { before } = addSentinels(el);
    before.focus();
    await tab();
    expect(el.querySelector('prism-button')!.shadowRoot!.contains(deepActiveElement())).toBe(true);
    await tab();
    expect(deepActiveElement()).toBe(part(el, 'close-button'));
  });

  it('AC-ALERT-09 at 390x844 (before mount) inline and banner fit the viewport; the close button is >= 24px on every browser', async () => {
    await useMobile();
    for (const layout of ['inline', 'banner']) {
      const el = await fixture<AlertEl>(
        html`<prism-alert layout=${layout} variant="info" heading="Manutenzione programmata" dismissible
          >Il servizio non sarà disponibile domenica dalle 02:00 alle 04:00.<prism-button slot="actions">Dettagli</prism-button></prism-alert
        >`,
        it_,
      );
      expectNoPageHorizontalScroll();
      expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      const c = part(el, 'close-button').getBoundingClientRect();
      expect(Math.min(c.width, c.height), layout).toBeGreaterThanOrEqual(24);
      cleanupFixtures();
    }
  });

  it('AC-ALERT-10 close button >= 44x44 with pointer: coarse (viewport before mount)', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    const el = await dismissible();
    expectTargetAtLeast(part(el, 'close-button'), 44);
    for (const b of $$(el, 'button')) expectTargetAtLeast(b, 44);
  });
});
