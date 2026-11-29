/**
 * QA tests — prism-select (ux-spec §2.3, architecture §6.3, a11y-checklist §2.3; APG select-only combobox). Events: src/core/events.ts @02a9fc6 + ux-spec v0.5.
 * Controlled: opening/closing and the selected value are requests; tests use a consumer (controlledHost).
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
  $$,
  recordEvents,
  EV,
  controlledHost,
  axInfo,
  requireChromium,
  baselineSuite,
  formFixture,
  entries,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  useDesktop,
  flatText,
  waitForAnnouncement,
  assertEventShape,
  axQuery,
  useMobile,
  expectTargetAtLeast,
  containsDeep,
  expectCancelableRequest,
  preventAll,
  expectNotCancelable,
  expectEventContract,
  nativeSequence,
} from '../../../test/qa/index';

type SelectEl = HTMLElement & { value: string | string[]; open: boolean };
const combobox = (el: Element) => part(el, 'combobox');
const activeOption = (el: Element) => {
  const id = combobox(el).getAttribute('aria-activedescendant');
  return id ? el.shadowRoot!.getElementById(id) : null;
};
interface Opts {
  multiple?: boolean;
  searchable?: boolean;
  required?: boolean;
  value?: string;
}
const tpl = (o: Opts = {}) =>
  html`<prism-select
    label="Paese"
    name="paese"
    ?multiple=${!!o.multiple}
    ?searchable=${!!o.searchable}
    ?required=${!!o.required}
    value=${o.value ?? ''}
  >
    <prism-option value="fr">Francia</prism-option> <prism-option value="de" disabled>Germania</prism-option>
    <prism-option value="is">Islanda</prism-option> <prism-option value="ita">Ítaca</prism-option>
    <prism-option value="it">Italia</prism-option>
  </prism-select>`;
const basic = () => fixture<SelectEl>(tpl());

baselineSuite({
  tag: 'prism-select',
  id: 'SELECT',
  focusable: true,
  render: () => basic(),
  touchTargets: (h) => [combobox(h)],
});

describe('prism-select', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-SELECT-01 trigger has role combobox, aria-haspopup=listbox, aria-expanded follows `open`', async (ctx) => {
    const el = await basic();
    const cb = combobox(el);
    expect(cb.getAttribute('aria-haspopup')).toBe('listbox');
    expect(cb.getAttribute('aria-expanded')).toBe('false');
    await setProps(el, { open: true });
    expect(cb.getAttribute('aria-expanded')).toBe('true');
    await setProps(el, { open: false });
    expect(cb.getAttribute('aria-expanded')).toBe('false');
    requireChromium(ctx);
    expect((await axInfo(cb)).role).toBe('combobox');
  });

  it('AC-SELECT-02 / AC-SELECT-CTRL ↓ on the closed combobox emits prism-open-request (trigger, cancelable) and does not open; once opened, aria-activedescendant is the selected option', async () => {
    const el = await fixture<SelectEl>(
      html`<prism-select label="Paese" value="is"
        ><prism-option value="fr">Francia</prism-option><prism-option value="is">Islanda</prism-option></prism-select
      >`,
    );
    const rec = recordEvents();
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    expect(rec.count(EV.openRequest)).toBe(1);
    expect(rec.last(EV.openRequest)!.detail.reason, 'ux-spec v0.5 AC-SELECT-02').toBe('trigger');
    expectCancelableRequest(rec.last(EV.openRequest));
    assertEventShape(rec.last(EV.openRequest)!);
    expect(el.open, 'select must not open by itself').toBe(false);
    controlledHost(el);
    await press('ArrowDown');
    await settle();
    expect(el.open).toBe(true);
    expect(rec.count(EV.open)).toBe(1);
    expect(flatText(activeOption(el)!)).toBe('Islanda');
    expectEventContract(rec.log);
  });

  it('AC-SELECT-02b with no value the first option becomes active', async () => {
    const el = await basic();
    controlledHost(el);
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    expect(flatText(activeOption(el)!)).toBe('Francia');
  });

  it('AC-SELECT-03 ↓/↑/Home/End move aria-activedescendant skipping aria-disabled options; DOM focus stays on the combobox', async () => {
    const el = await basic();
    controlledHost(el);
    const cb = combobox(el);
    cb.focus();
    await press('ArrowDown');
    await settle();
    await press('ArrowDown');
    expect(flatText(activeOption(el)!)).toBe('Islanda'); // Germania is disabled
    await press('End');
    expect(flatText(activeOption(el)!)).toBe('Italia');
    await press('Home');
    expect(flatText(activeOption(el)!)).toBe('Francia');
    await press('ArrowDown');
    await press('ArrowUp');
    expect(flatText(activeOption(el)!)).toBe('Francia');
    expect(deepActiveElement()).toBe(cb);
    const disabled = $$(el, '[role="option"]').find((o) => flatText(o) === 'Germania')!;
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
  });

  it('AC-SELECT-04 Enter emits prism-change {value, reason: select} (NOT cancelable) + prism-close-request (select, cancelable); native input+change follow synchronously; the trigger shows the new value', async () => {
    const el = await basic();
    controlledHost(el);
    const rec = recordEvents();
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    await press('ArrowDown');
    await press('Enter');
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail).toMatchObject({ value: 'is', reason: 'select' });
    expectNotCancelable(rec.last(EV.change));
    expect(rec.of('change').filter((r) => r.target === el).length, 'one native change').toBe(1);
    expect(nativeSequence(rec.log, el), 'prism-change → input → change, synchronous (events.ts @02a9fc6)').toEqual([
      EV.change,
      'input',
      'change',
    ]);
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('select');
    expectCancelableRequest(rec.last(EV.closeRequest));
    expectEventContract(rec.log);
    expect(el.open).toBe(false);
    expect(flatText(part(el, 'display-value'))).toContain('Islanda');
  });

  it('AC-SELECT-04b without a consumer the value and the trigger text do not change; natives still fire synchronously with the proposed value during dispatch', async () => {
    const el = await basic();
    controlledHost(el, { change: false });
    const rec = recordEvents();
    let during: unknown;
    el.addEventListener('change', (e) => {
      if (e.target === el) during = el.value;
    });
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    await press('Enter');
    await settle();
    expect(el.value).toBe('');
    expect(flatText(part(el, 'display-value'))).not.toContain('Francia');
    expect(rec.count(EV.change)).toBe(1);
    expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'input', 'change']);
    expect(during, 'host value reads as the proposed value during the native dispatch').toBe('fr');
  });

  it('AC-SELECT-05 Esc emits prism-close-request (escape, cancelable) and the popup stays open until `open` is false; then prism-close and focus on the combobox', async () => {
    const el = await fixture<SelectEl>(tpl({ value: 'fr' }));
    await setProps(el, { value: 'fr', open: true });
    const rec = recordEvents();
    combobox(el).focus();
    await press('Escape');
    await settle();
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('escape');
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open).toBe(true);
    expect(combobox(el).getAttribute('aria-expanded')).toBe('true');
    expect(rec.count(EV.close)).toBe(0);
    await setProps(el, { open: false });
    expect(rec.count(EV.close)).toBe(1);
    expect(rec.count(EV.change)).toBe(0);
    expect(el.value).toBe('fr');
    expect(deepActiveElement()).toBe(combobox(el));
    expectEventContract(rec.log);
  });

  it('AC-SELECT-06 listbox is popover="manual"; tap outside emits prism-close-request (outside, cancelable) without prism-change and the popup stays open until `open` is false', async () => {
    const el = await basic();
    const outside = document.createElement('p');
    outside.textContent = 'fuori';
    document.body.prepend(outside);
    await setProps(el, { open: true });
    expect(
      part(el, 'listbox').getAttribute('popover'),
      'never popover="auto" (native light dismiss would close by itself)',
    ).toBe('manual');
    const rec = recordEvents();
    await userEvent.click(outside);
    await settle();
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('outside');
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open, 'stays open without consumer').toBe(true);
    expect(rec.count(EV.change)).toBe(0);
    controlledHost(el);
    await userEvent.click(outside);
    await settle();
    expect(el.open).toBe(false);
    expectEventContract(rec.log);
    outside.remove();
  });

  it('AC-SELECT-07 typeahead "it" activates the first option starting with "it" (case/accent-insensitive)', async () => {
    const el = await basic();
    controlledHost(el);
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    await userEvent.keyboard('it');
    expect(flatText(activeOption(el)!)).toBe('Ítaca');
  });

  it('AC-SELECT-08 multiple: Enter toggles aria-selected and keeps the popup open; listbox is multiselectable; chips have reachable "Rimuovi {label}" buttons', async (ctx) => {
    const el = await fixture<SelectEl>(tpl({ multiple: true }), { lang: 'it' });
    const offHost = controlledHost(el);
    const rec = recordEvents();
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    await press('Enter');
    await settle();
    expect(rec.last(EV.change)!.detail.value).toEqual(['fr']);
    expectNotCancelable(rec.last(EV.change));
    expect(el.open).toBe(true);
    expect(rec.count(EV.closeRequest)).toBe(0);
    expect(part(el, 'listbox').getAttribute('aria-multiselectable')).toBe('true');
    const fr = $$(el, '[role="option"]').find((o) => flatText(o) === 'Francia')!;
    expect(fr.getAttribute('aria-selected')).toBe('true');
    await press('Enter');
    await settle();
    expect(fr.getAttribute('aria-selected')).toBe('false');
    await setProps(el, { open: false, value: ['fr', 'is'] });
    requireChromium(ctx);
    for (const label of ['Francia', 'Islanda']) {
      const found = Array.from(el.shadowRoot!.querySelectorAll('[part~="tag"], prism-badge'));
      expect(found.length).toBeGreaterThanOrEqual(2);
      const btn = await axQuery(el, { role: 'button', accessibleName: `Rimuovi ${label}` });
      expect(btn.length, `chip remove button "Rimuovi ${label}"`).toBe(1);
    }
    offHost();
    const r2 = recordEvents();
    const removeFr = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('[part~="tag"], prism-badge')).find((t) =>
      flatText(t).includes('Francia'),
    )!;
    const btnEl = (removeFr.shadowRoot?.querySelector('button') ?? removeFr.querySelector('button')) as HTMLElement;
    await userEvent.click(btnEl);
    await settle();
    // ux-spec v0.5 AC-SELECT-08: prism-change without that value; events.ts PrismRemoveDetail also mentions "select tag" (DOC-06)
    expect(r2.last(EV.change)!.detail).toMatchObject({ value: ['is'], reason: 'remove' });
    expectNotCancelable(r2.last(EV.change));
    expect(el.value, 'chip removal does not change value by itself').toEqual(['fr', 'is']);
  });

  it('AC-SELECT-09 searchable: typing emits prism-search, the select does NOT filter (shows exactly its options); when options change the count is announced', async () => {
    const el = await fixture<SelectEl>(tpl({ searchable: true }));
    controlledHost(el);
    const rec = recordEvents();
    await setProps(el, { open: true });
    combobox(el).focus();
    await userEvent.keyboard('is');
    await new Promise((r) => setTimeout(r, 600));
    expect(rec.count(EV.search)).toBeGreaterThan(0);
    expect(rec.last(EV.search)!.detail.query).toBe('is');
    expect($$(el, '[role="option"]').length, 'no internal filtering').toBe(5);
    el.querySelectorAll('prism-option').forEach((o) => {
      if (!o.textContent!.toLowerCase().startsWith('is')) o.remove();
    });
    await settle();
    expect($$(el, '[role="option"]').length).toBe(1);
    await waitForAnnouncement(/\b1\b/, 1500);
  });

  it('AC-SELECT-10 value is in FormData; required without value makes the form invalid', async () => {
    const { form, el } = await formFixture<SelectEl>(tpl({ required: true }));
    expect(form.checkValidity()).toBe(false);
    await setProps(el, { value: 'it' });
    expect(form.checkValidity()).toBe(true);
    expect(entries(form)).toContainEqual(['paese', 'it']);
  });

  it('AC-SELECT-11 viewport 360 + pointer coarse: bottom sheet dialog (aria-modal), focus trapped, options >= 44px, "Chiudi" emits close-request close-button', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    await page.viewport(360, 800);
    const el = await basic();
    const rec = recordEvents();
    await setProps(el, { open: true });
    const dialog = el.shadowRoot!.querySelector<HTMLElement>('[role="dialog"], dialog')!;
    expect(dialog, 'bottom sheet dialog').not.toBeNull();
    expect(
      dialog.getAttribute('aria-modal') ??
        (dialog.localName === 'dialog' && (dialog as HTMLDialogElement).open ? 'true' : null),
    ).toBe('true');
    for (const o of $$(el, '[role="option"]')) expect(o.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    const close = Array.from(dialog.querySelectorAll<HTMLElement>('button, prism-button')).find(
      (b) => /chiudi|close/i.test(b.textContent ?? '') || /chiudi|close/i.test(b.getAttribute('aria-label') ?? ''),
    )!;
    expect(close, 'Chiudi button').toBeTruthy();
    expectTargetAtLeast(close, 44, 'Chiudi');
    for (let i = 0; i < 6; i++) {
      await tab();
      expect(containsDeep(el, deepActiveElement())).toBe(true);
    }
    await userEvent.click(close);
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('close-button');
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(el.open, 'sheet stays open until the consumer closes it').toBe(true);
  });

  it('SELECT-CANCEL only open/close-request are cancelable; preventDefault() never changes `open`/`value`; prism-change is NOT cancelable', async () => {
    const el = await basic();
    const rec = recordEvents();
    preventAll(el, EV.openRequest);
    preventAll(el, EV.closeRequest);
    preventAll(el, EV.change);
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    expectCancelableRequest(rec.last(EV.openRequest));
    expect(rec.last(EV.openRequest)!.event.defaultPrevented).toBe(true);
    expect(el.open, 'preventDefault must not change state; the component never opens by itself').toBe(false);
    // the owner sets `open` anyway (an owner that ignores preventDefault): the component follows the property
    await setProps(el, { open: true });
    await press('Enter');
    await settle();
    const ch = rec.last(EV.change)!;
    expectNotCancelable(ch);
    expect(ch.event.defaultPrevented, 'preventDefault() on a non-cancelable event has no effect').toBe(false);
    expect(el.value).toBe('');
    await press('Escape');
    await settle();
    expectCancelableRequest(rec.last(EV.closeRequest));
    expect(rec.last(EV.closeRequest)!.event.defaultPrevented).toBe(true);
    expect(el.open, 'no rollback and no self-close: open stays as the owner set it').toBe(true);
    await setProps(el, { open: false });
    expect(combobox(el).getAttribute('aria-expanded')).toBe('false');
    expectEventContract(rec.log);
  });

  it('SELECT-CTRL-API no state-changing methods: show()/hide()/toggle() do not exist (Manager decision DOC-02)', async () => {
    const el = (await basic()) as unknown as Record<string, unknown>;
    expect(el.show).toBeUndefined();
    expect(el.hide).toBeUndefined();
    expect(el.toggle).toBeUndefined();
  });

  it('KEYBOARD Tab while open requests close (reason tab) and moves on, no focus trap', async () => {
    const el = await basic();
    controlledHost(el);
    const { after } = addSentinels(el);
    const rec = recordEvents();
    combobox(el).focus();
    await press('ArrowDown');
    await settle();
    await tab();
    await settle();
    expect(rec.last(EV.closeRequest)?.detail.reason).toBe('tab');
    expect(document.activeElement).toBe(after);
  });
});
