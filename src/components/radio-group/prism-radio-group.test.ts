/**
 * QA tests — prism-radio-group + prism-radio (ux-spec v0.5 §2.x Radio, AC-RADIO-01..09; AC-RADIO-10 is manual).
 * Events: prism-change { value, previousValue, reason: 'click' | 'keyboard' | 'reset' | 'restore' } from the GROUP,
 * NOT cancelable, then native input → change synchronously (not for reset/restore). Controlled: aria-checked and the
 * single tabindex=0 follow `value`; `value` never changes by itself. Mobile: viewport set BEFORE the mount.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  recordEvents,
  EV,
  controlledHost,
  axInfo,
  requireChromium,
  baselineSuite,
  tab,
  press,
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

type GroupEl = HTMLElement & { value: string; checkValidity(): boolean };
const it_ = { lang: 'it' } as const;
const group = (value = '', extra: { dir?: string; readonly?: boolean; required?: boolean; def?: string } = {}) => html`<prism-radio-group
  label="Spedizione"
  name="spedizione"
  value=${value}
  default-value=${extra.def ?? ''}
  ?readonly=${!!extra.readonly}
  ?required=${!!extra.required}
  dir=${extra.dir ?? 'ltr'}
>
  <prism-radio value="standard">Standard</prism-radio>
  <prism-radio value="express">Express</prism-radio>
  <prism-radio value="ritiro" disabled>Ritiro in negozio</prism-radio>
  <prism-radio value="weekend">Sabato</prism-radio>
</prism-radio-group>`;
const radio = (g: Element, v: string) => g.querySelector<HTMLElement>(`prism-radio[value="${v}"]`)!;
const radios = (g: Element) => Array.from(g.querySelectorAll<HTMLElement>('prism-radio'));
const checkedValues = (g: Element) => radios(g).filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.getAttribute('value'));
const tabStops = (g: Element) => radios(g).filter((r) => r.tabIndex === 0).map((r) => r.getAttribute('value'));
const focusedValue = () => (deepActiveElement() as HTMLElement | null)?.closest?.('prism-radio')?.getAttribute('value') ?? deepActiveElement()?.getAttribute('value');
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) => rec.of(type).filter((r) => r.target === el);

baselineSuite({
  tag: 'prism-radio-group',
  id: 'RADIO',
  focusable: true,
  render: () => fixture(group('express'), it_),
  touchTargets: (h) => radios(h).filter((r) => !r.hasAttribute('disabled')),
});

describe('prism-radio-group', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-RADIO-01 Tab enters on the selected radio (or the first enabled one); another Tab leaves the group', async () => {
    for (const [value, expected] of [
      ['express', 'express'],
      ['', 'standard'],
    ] as const) {
      const g = await fixture<GroupEl>(group(value), it_);
      const { before, after } = addSentinels(g);
      before.focus();
      await tab();
      expect(focusedValue(), `value="${value}"`).toBe(expected);
      await tab();
      expect(deepActiveElement()).toBe(after);
      cleanupFixtures();
    }
  });

  it('AC-RADIO-02 ↓ moves focus to the next radio (wrapping) and emits ONE prism-change {value, previousValue, reason: keyboard} (not cancelable) then native input → change from the group; aria-checked changes only when the owner sets value', async () => {
    const g = await fixture<GroupEl>(group('standard'), it_);
    const seen: Array<[string, string]> = [];
    for (const t of [EV.change, 'input', 'change'])
      g.addEventListener(t, (e) => {
        if (e.target === g) seen.push([t, g.value]);
      });
    radio(g, 'standard').focus();
    const rec = recordEvents();
    await press('ArrowDown');
    await settle();
    expect(focusedValue()).toBe('express');
    const r = own(rec, g, EV.change);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ value: 'express', previousValue: 'standard', reason: 'keyboard' });
    expectNotCancelable(r[0]);
    expect(nativeSequence(rec.log, g)).toEqual([EV.change, 'input', 'change']);
    expect(seen, 'during dispatch the getter reads the proposed value').toEqual([
      [EV.change, 'express'],
      ['input', 'express'],
      ['change', 'express'],
    ]);
    expect(g.value, 'no owner: unchanged').toBe('standard');
    expect(checkedValues(g)).toEqual(['standard']);
    expect(tabStops(g)).toEqual(['standard']);
    expectEventContract(rec.log);
    // wrap: from the last enabled radio ↓ goes to the first
    radio(g, 'weekend').focus();
    rec.clear();
    await press('ArrowDown');
    expect(focusedValue()).toBe('standard');
    expect(own(rec, g, EV.change).length, 'standard is already the value: no request').toBe(0);
    // with an owner the selection follows
    const off = controlledHost(g);
    radio(g, 'standard').focus();
    await press('ArrowDown');
    await settle();
    off();
    expect(g.value).toBe('express');
    expect(checkedValues(g)).toEqual(['express']);
    expect(tabStops(g)).toEqual(['express']);
  });

  it('AC-RADIO-02b ↑ / Home / End / Space and click propose the right value; click reason is "click"', async () => {
    const g = await fixture<GroupEl>(group('express'), it_);
    const rec = recordEvents();
    radio(g, 'express').focus();
    await press('ArrowUp');
    expect(focusedValue()).toBe('standard');
    await press('End');
    expect(focusedValue()).toBe('weekend');
    await press('Home');
    expect(focusedValue()).toBe('standard');
    await press('Space');
    await userEvent.click(radio(g, 'weekend'));
    await settle();
    expect(own(rec, g, EV.change).map((r) => [r.detail.value, r.detail.reason])).toEqual([
      ['standard', 'keyboard'],
      ['weekend', 'keyboard'],
      ['standard', 'keyboard'],
      ['standard', 'keyboard'],
      ['weekend', 'click'],
    ]);
    expect(g.value).toBe('express');
  });

  it('AC-RADIO-03 in dir="rtl" → goes to the previous radio and ← to the next', async () => {
    const g = await fixture<GroupEl>(group('express', { dir: 'rtl' }), it_);
    radio(g, 'express').focus();
    await press('ArrowRight');
    expect(focusedValue()).toBe('standard');
    await press('ArrowLeft');
    expect(focusedValue()).toBe('express');
  });

  it('AC-RADIO-04 disabled radios are skipped by the arrows, never focused, and a click on them emits nothing', async () => {
    const g = await fixture<GroupEl>(group('express'), it_);
    const rec = recordEvents();
    radio(g, 'express').focus();
    await press('ArrowDown');
    expect(focusedValue(), 'skips "ritiro"').toBe('weekend');
    await press('ArrowUp');
    expect(focusedValue()).toBe('express');
    expect(radio(g, 'ritiro').getAttribute('aria-disabled')).toBe('true');
    expect(radio(g, 'ritiro').tabIndex).toBe(-1);
    rec.clear();
    await userEvent.click(radio(g, 'ritiro'), { force: true });
    await settle();
    expect(own(rec, g, EV.change).length).toBe(0);
    expect(focusedValue()).not.toBe('ritiro');
  });

  it('AC-RADIO-05 exactly one radio has tabindex="0" (selected, else first enabled), also after value changes by property', async () => {
    const g = await fixture<GroupEl>(group(''), it_);
    expect(tabStops(g)).toEqual(['standard']);
    await setProps(g, { value: 'weekend' });
    expect(tabStops(g)).toEqual(['weekend']);
    await setProps(g, { value: 'inesistente' });
    expect(tabStops(g)).toEqual(['standard']);
  });

  it('AC-RADIO-06 host role radiogroup named by label; each radio role radio with aria-checked consistent with value', async (ctx) => {
    const g = await fixture<GroupEl>(group('express'), it_);
    expect(checkedValues(g)).toEqual(['express']);
    expect(radios(g).map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false']);
    requireChromium(ctx);
    const ax = await axInfo(g);
    expect(ax.role).toBe('radiogroup');
    expect(ax.name).toBe('Spedizione');
    const r = await axInfo(radio(g, 'express'));
    expect(r.role).toBe('radio');
    expect(r.name).toBe('Express');
    expect(String(r.props.checked)).toBe('true');
  });

  it('AC-RADIO-07 required without value → form invalid; value in FormData under name; form.reset() emits prism-change {value: default-value, reason: reset} without natives and without changing value', async () => {
    const { form, el } = await formFixture<GroupEl>(group('', { required: true, def: 'standard' }));
    expect(form.checkValidity()).toBe(false);
    await setProps(el, { value: 'express' });
    expect(form.checkValidity()).toBe(true);
    expect(entries(form)).toContainEqual(['spedizione', 'express']);
    const rec = recordEvents();
    form.reset();
    await settle();
    const r = own(rec, el, EV.change);
    expect(r.length).toBe(1);
    expect(r[0]!.detail).toMatchObject({ value: 'standard', reason: 'reset' });
    expect(nativeSequence(rec.log, el)).toEqual([EV.change]);
    expect(el.value).toBe('express');
  });

  it('AC-RADIO-08 in readonly the arrows move focus without prism-change; Space and click emit nothing', async () => {
    const g = await fixture<GroupEl>(group('express', { readonly: true }), it_);
    const rec = recordEvents();
    radio(g, 'express').focus();
    await press('ArrowDown');
    expect(focusedValue()).toBe('weekend');
    await press('Space');
    await userEvent.click(radio(g, 'standard'));
    await settle();
    expect(own(rec, g, EV.change).length + nativeSequence(rec.log, g).length).toBe(0);
    expect(g.value).toBe('express');
  });

  it('AC-RADIO-09 every radio has an active area >= 44x44 with pointer: coarse at 390x844 (viewport before mount); >= 24 with pointer: fine', async (ctx) => {
    for (const r of radios(await fixture(group('express'), it_)).filter((x) => !x.hasAttribute('disabled')))
      expectTargetAtLeast(r, 24, `fine ${r.getAttribute('value')}`);
    cleanupFixtures();
    requireChromium(ctx);
    await useMobile();
    expect(isCoarse()).toBe(true);
    const g = await fixture(group('express'), it_);
    for (const r of radios(g)) expectTargetAtLeast(r, 44, `coarse ${r.getAttribute('value')}`);
  });

  it('RADIO-CTRL setting value by property emits no events; without an owner value never changes after any interaction', async () => {
    const g = await fixture<GroupEl>(group('express'), it_);
    const rec = recordEvents();
    await setProps(g, { value: 'weekend' });
    await setProps(g, { value: 'standard' });
    expect(rec.log.filter((r) => r.type.startsWith('prism-') || r.type === 'input' || r.type === 'change').length).toBe(0);
    radio(g, 'standard').focus();
    await press('ArrowDown');
    await press('End');
    await userEvent.click(radio(g, 'express'));
    await settle();
    expect(g.value).toBe('standard');
    expect(checkedValues(g)).toEqual(['standard']);
  });
});
