/**
 * QA tests — prism-switch (ux-spec v0.5 Switch, AC-SWITCH-01..06; AC-SWITCH-07 manual, its 3:1 part is automated in
 * prism-switch.contrast.test.ts). Events: ONE prism-change { checked, value, reason: 'click'|'keyboard'|'reset'|'restore' },
 * NOT cancelable, then native input → change synchronously (not for reset/restore). Controlled: `checked` never changes
 * by itself. The pending state is the `loading` attribute (not `pending`): no events, aria-busy, spinner instead of
 * the thumb. Mobile: viewport set BEFORE the mount.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  $,
  $maybe,
  recordEvents,
  EV,
  controlledHost,
  axInfo,
  requireChromium,
  baselineSuite,
  press,
  tab,
  addSentinels,
  deepActiveElement,
  useDesktop,
  useMobile,
  isCoarse,
  expectTargetAtLeast,
  expectNotCancelable,
  expectEventContract,
  nativeSequence,
  formFixture,
  entries,
} from '../../../test/qa/index';

type SwitchEl = HTMLElement & { checked: boolean; loading: boolean };
const it_ = { lang: 'it' } as const;
const basic = (extra = {} as { checked?: boolean; loading?: boolean; def?: boolean; size?: string }) =>
  html`<prism-switch
    name="notifiche"
    value="si"
    size=${extra.size ?? 'md'}
    ?checked=${!!extra.checked}
    ?loading=${!!extra.loading}
    ?default-checked=${!!extra.def}
    >Notifiche push</prism-switch
  >`;
const track = (el: Element) => part<HTMLButtonElement>(el, 'track');
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);
const anyEvents = (rec: ReturnType<typeof recordEvents>, el: Element) =>
  own(rec, el, EV.change).length + nativeSequence(rec.log, el).length;

baselineSuite({
  tag: 'prism-switch',
  id: 'SWITCH',
  focusable: true,
  render: () => fixture(basic(), it_),
  // the whole row (label + track) is the target (ux-spec mobile behaviour): measure the host
  touchTargets: (h) => [h],
});

describe('prism-switch', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-SWITCH-01 the focusable element has role=switch and aria-checked consistent with checked (never mixed)', async (ctx) => {
    const el = await fixture<SwitchEl>(basic(), it_);
    const { before } = addSentinels(el);
    before.focus();
    await tab();
    expect(deepActiveElement()).toBe(track(el));
    expect(track(el).getAttribute('role')).toBe('switch');
    expect(track(el).getAttribute('aria-checked')).toBe('false');
    await setProps(el, { checked: true });
    expect(track(el).getAttribute('aria-checked')).toBe('true');
    requireChromium(ctx);
    const ax = await axInfo(track(el));
    expect(ax.role).toBe('switch');
    expect(String(ax.props.checked)).toBe('true');
  });

  it('AC-SWITCH-02 Space, Enter and click each emit ONE prism-change {checked: true, value, reason} (not cancelable) followed by ONE input and ONE change; during dispatch checked reads true; aria-checked unchanged without owner', async () => {
    const el = await fixture<SwitchEl>(basic(), it_);
    const seen: Array<[string, boolean]> = [];
    for (const t of [EV.change, 'input', 'change'])
      el.addEventListener(t, (e) => {
        if (e.target === el) seen.push([t, el.checked]);
      });
    track(el).focus();
    for (const [act, reason] of [
      [() => press('Space'), 'keyboard'],
      [() => press('Enter'), 'keyboard'],
      [() => userEvent.click(track(el)), 'click'],
    ] as const) {
      const rec = recordEvents();
      seen.length = 0;
      await act();
      await settle();
      const r = own(rec, el, EV.change);
      expect(r.length, reason).toBe(1);
      expect(r[0]!.detail).toMatchObject({ checked: true, value: 'si', reason });
      expectNotCancelable(r[0]);
      expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'input', 'change']);
      expect(seen).toEqual([
        [EV.change, true],
        ['input', true],
        ['change', true],
      ]);
      expect(rec.of('change').filter((x) => x.target !== el).length, 'no inner native change leaks').toBe(0);
      expect(el.checked).toBe(false);
      expect(track(el).getAttribute('aria-checked')).toBe('false');
      expectEventContract(rec.log);
      rec.stop();
    }
  });

  it('AC-SWITCH-03 a click on the label emits prism-change; with an owner the switch turns on', async () => {
    const el = await fixture<SwitchEl>(basic(), it_);
    const rec = recordEvents();
    await userEvent.click(part(el, 'label'), { force: true });
    await settle();
    expect(own(rec, el, EV.change).length).toBe(1);
    expect(rec.last(EV.change)!.detail).toMatchObject({ checked: true, value: 'si', reason: 'click' });
    const off = controlledHost(el);
    await userEvent.click(part(el, 'label'), { force: true });
    await settle();
    off();
    expect(el.checked).toBe(true);
    expect(track(el).getAttribute('aria-checked')).toBe('true');
  });

  it('AC-SWITCH-04 the accessible name is the visible label (slot or label attribute); without a label or aria-label a dev warning', async (ctx) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<SwitchEl>(basic(), it_);
    const b = await fixture<SwitchEl>(html`<prism-switch label="Modalità scura"></prism-switch>`, it_);
    const c = await fixture<SwitchEl>(html`<prism-switch aria-label="Wi-Fi"></prism-switch>`, it_);
    await fixture<SwitchEl>(html`<prism-switch></prism-switch>`, it_);
    // the component warns once per page load (module flag); this is the first unnamed switch of the file
    const warned = warn.mock.calls.some((a) => String(a[0]).includes('prism-switch'));
    expect(warned, 'dev warning for a switch without a name').toBe(true);
    requireChromium(ctx);
    expect((await axInfo(track(el))).name).toBe('Notifiche push');
    expect((await axInfo(track(b))).name).toBe('Modalità scura');
    expect((await axInfo(track(c))).name).toBe('Wi-Fi');
  });

  it('AC-SWITCH-05 with loading: aria-busy=true, the spinner replaces the thumb, and click, Space and Enter emit nothing', async () => {
    const el = await fixture<SwitchEl>(basic({ loading: true }), it_);
    expect(track(el).getAttribute('aria-busy')).toBe('true');
    expect(el.hasAttribute('pending'), 'the attribute is loading, not pending').toBe(false);
    const spinner = part(el, 'thumb').querySelector<HTMLElement>('.spinner');
    expect(spinner, 'spinner in the thumb').not.toBeNull();
    expect(spinner!.getBoundingClientRect().width).toBeGreaterThan(0);
    const rec = recordEvents();
    track(el).focus();
    expect(deepActiveElement(), 'stays focusable while loading').toBe(track(el));
    await press('Space');
    await press('Enter');
    await userEvent.click(track(el));
    await userEvent.click(part(el, 'label'), { force: true });
    await settle();
    expect(anyEvents(rec, el)).toBe(0);
    await setProps(el, { loading: false });
    expect(track(el).hasAttribute('aria-busy')).toBe(false);
    expect($maybe(el, '.spinner')).toBeNull();
    expect(rec.log.filter((r) => r.type.startsWith('prism-')).length, 'loading change emits nothing').toBe(0);
    await press('Space');
    await settle();
    expect(own(rec, el, EV.change).length).toBe(1);
  });

  it('SWITCH-LOADING-THUMB with loading the spinner replaces the thumb (ux-spec mobile behaviour): the thumb fill is not drawn under the spinner', async () => {
    const el = await fixture<SwitchEl>(basic({ loading: true }), it_);
    const th = part(el, 'thumb');
    expect(th.querySelector('.spinner')).not.toBeNull();
    const bg = getComputedStyle(th).backgroundColor;
    expect(['rgba(0, 0, 0, 0)', 'transparent'].includes(bg), `thumb fill still drawn under the spinner: ${bg}`).toBe(true);
  });

  it('AC-SWITCH-06 active area (row: label + track) >= 24 with pointer: fine and >= 44x44 with pointer: coarse at 390x844 (viewport before mount), every size', async (ctx) => {
    for (const size of ['sm', 'md', 'lg']) {
      const el = await fixture(basic({ size }), it_);
      expectTargetAtLeast(el, 24, `fine ${size}`);
      cleanupFixtures();
    }
    requireChromium(ctx);
    await useMobile();
    expect(isCoarse()).toBe(true);
    for (const size of ['sm', 'md', 'lg']) {
      const el = await fixture(basic({ size }), it_);
      expectTargetAtLeast(el, 44, `coarse ${size}`);
      cleanupFixtures();
    }
  });

  it('AC-SWITCH-06c without a visible label (aria-label only) the track alone must still give >= 44x44 with pointer: coarse (viewport before mount)', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    for (const size of ['sm', 'md', 'lg']) {
      const el = await fixture(html`<prism-switch size=${size} aria-label="Wi-Fi"></prism-switch>`, it_);
      expectTargetAtLeast(el, 44, `coarse, no label, ${size}`);
      cleanupFixtures();
    }
  });

  it('AC-SWITCH-06b checked → name=value in FormData; form.reset() emits prism-change {checked: default-checked, reason: reset} without natives and without changing checked', async () => {
    const { form, el } = await formFixture<SwitchEl>(basic({ checked: true, def: false }));
    expect(entries(form)).toContainEqual(['notifiche', 'si']);
    const rec = recordEvents();
    form.reset();
    await settle();
    const r = own(rec, el, EV.change);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ checked: false, reason: 'reset' });
    expect(nativeSequence(rec.log, el)).toEqual([EV.change]);
    expect(el.checked).toBe(true);
    await setProps(el, { checked: false });
    expect(entries(form).find(([k]) => k === 'notifiche')).toBeUndefined();
  });

  it('SWITCH-DISABLED disabled: not focusable, no events', async () => {
    const el = await fixture<SwitchEl>(html`<prism-switch disabled>Bluetooth</prism-switch>`, it_);
    const { before, after } = addSentinels(el);
    before.focus();
    await tab();
    expect(deepActiveElement()).toBe(after);
    const rec = recordEvents();
    await userEvent.click(track(el), { force: true });
    await settle();
    expect(anyEvents(rec, el)).toBe(0);
  });

  it('SWITCH-CTRL setting checked/loading by property emits no events; without an owner checked never changes', async () => {
    const el = await fixture<SwitchEl>(basic(), it_);
    const rec = recordEvents();
    await setProps(el, { checked: true });
    await setProps(el, { checked: false, loading: true });
    await setProps(el, { loading: false });
    expect(rec.log.filter((r) => r.type.startsWith('prism-') || r.type === 'input' || r.type === 'change').length).toBe(0);
    await userEvent.click(track(el));
    await userEvent.click(track(el));
    await settle();
    expect(el.checked).toBe(false);
    expect($(el, 'button').getAttribute('aria-checked')).toBe('false');
  });
});
