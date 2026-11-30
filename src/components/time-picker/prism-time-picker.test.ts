/**
 * QA acceptance tests — prism-time-picker (APG combobox + listbox, step/min/max, hour-cycle,
 * typed parsing + prism-invalid, native input[type=time] on coarse pointer, forms, a11y).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import type { PrismTimePicker } from './prism-time-picker';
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
  baselineSuite,
  formFixture,
  entries,
  press,
  useDesktop,
  useMobile,
  isCoarse,
  expectCancelableRequest,
  expectNotCancelable,
  expectEventContract,
  nativeSequence,
} from '../../../test/qa/index';

const input = (el: Element) => part(el, 'input') as HTMLInputElement;
const trigger = (el: Element) => part(el, 'trigger') as HTMLButtonElement;

const basic = () =>
  fixture<PrismTimePicker>(
    html`<prism-time-picker label="Meeting time" name="meeting" value="14:30" hour-cycle="24"></prism-time-picker>`,
  );

baselineSuite({
  tag: 'prism-time-picker',
  id: 'TIME-PICKER',
  focusable: true,
  render: () => basic(),
  touchTargets: (h) => [part(h, 'input-wrapper')],
});

describe('prism-time-picker', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-TIME-PICKER-01 desktop renders APG combobox input + listbox popover with step-generated options', async () => {
    const el = await basic();
    const inp = input(el);
    expect(inp.getAttribute('role')).toBe('combobox');
    expect(inp.getAttribute('aria-haspopup')).toBe('listbox');
    expect(inp.getAttribute('aria-expanded')).toBe('false');
    expect(inp.value).toBe('14:30');

    await setProps(el, { open: true });
    expect(inp.getAttribute('aria-expanded')).toBe('true');
    const opts = $$(el, '[role="option"]');
    expect(opts.length).toBe(48); // 24h * 2 (step=30 min)
    const selected = el.shadowRoot!.querySelector('[role="option"][aria-selected="true"]');
    expect(selected?.getAttribute('data-value')).toBe('14:30');
  });

  it('AC-TIME-PICKER-02 controlled open/close requests and keyboard listbox navigation', async () => {
    const el = await basic();
    const rec = recordEvents();

    input(el).focus();
    await press('ArrowDown');
    await settle();
    expect(rec.count(EV.openRequest)).toBe(1);
    expectCancelableRequest(rec.last(EV.openRequest));
    expect(el.open, 'controlled picker must not open itself').toBe(false);

    controlledHost(el);
    await press('ArrowDown');
    await settle();
    expect(el.open).toBe(true);
    expect(rec.count(EV.open)).toBe(1);

    // Move to next option (15:00) and select with Enter
    await press('ArrowDown');
    await settle();
    await press('Enter');
    await settle();

    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail).toEqual({
      value: '15:00',
      previousValue: '14:30',
      reason: 'pick',
    });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el)).toEqual(['prism-change', 'input', 'change']);
    expect(el.value).toBe('15:00');
    expect(el.open).toBe(false);
    expectEventContract(rec.log);
  });

  it('AC-TIME-PICKER-03 clicking trigger toggles open/close requests; Escape closes', async () => {
    const el = await basic();
    controlledHost(el);
    const rec = recordEvents();

    trigger(el).click();
    await settle();
    expect(el.open).toBe(true);

    await press('Escape');
    await settle();
    expect(el.open).toBe(false);
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('escape');
    expectEventContract(rec.log);
  });

  it('AC-TIME-PICKER-04 typing valid 24h or 12h time commits; unparsable or out-of-range emits prism-invalid', async () => {
    const el = await fixture<PrismTimePicker>(
      html`<prism-time-picker
        label="Office hours"
        value="10:00"
        min="09:00"
        max="17:00"
        hour-cycle="24"
      ></prism-time-picker>`,
    );
    controlledHost(el);
    const rec = recordEvents();

    const inp = input(el);
    inp.focus();
    inp.select();
    await userEvent.type(inp, '2:15 PM');
    await press('Enter');
    await settle();

    expect(el.value).toBe('14:15');
    expect(rec.last(EV.change)!.detail.reason).toBe('enter');

    rec.clear();
    inp.select();
    await userEvent.type(inp, '25:99');
    await press('Enter');
    await settle();

    expect(rec.count(EV.invalid)).toBe(1);
    expect(rec.last(EV.invalid)!.detail.input).toBe('25:99');
    expect(rec.last(EV.invalid)!.detail.reason).toBe('parse');
    expect(el.value).toBe('14:15');

    rec.clear();
    inp.select();
    await userEvent.type(inp, '18:30');
    await press('Enter');
    await settle();

    expect(rec.count(EV.invalid)).toBe(1);
    expect(rec.last(EV.invalid)!.detail.input).toBe('18:30');
    expect(rec.last(EV.invalid)!.detail.reason).toBe('range');
    expect(el.value).toBe('14:15');
    expectEventContract(rec.log);
  });

  it('AC-TIME-PICKER-05 respects hour-cycle (12 vs 24) and sub-minute step for seconds', async () => {
    const el = await fixture<PrismTimePicker>(
      html`<prism-time-picker label="Alarm" value="14:30" hour-cycle="12" lang="en-US"></prism-time-picker>`,
    );
    expect(input(el).value).toMatch(/02:30\s*PM/i);

    const elSec = await fixture<PrismTimePicker>(
      html`<prism-time-picker
        label="Precise time"
        value="10:00:30"
        min="10:00:00"
        max="10:02:00"
        .step=${0.5}
        hour-cycle="24"
        open
      ></prism-time-picker>`,
    );
    const vals = $$(elSec, '[role="option"]').map((o) => o.getAttribute('data-value'));
    expect(vals).toEqual(['10:00:00', '10:00:30', '10:01:00', '10:01:30', '10:02:00']);
  });

  it('AC-TIME-PICKER-06 uses native <input type="time"> on coarse pointer devices', async (ctx) => {
    await useMobile();
    if (!isCoarse()) ctx.skip();
    const el = await basic();
    await settle();

    const inp = input(el);
    expect(inp.type).toBe('time');
    expect(el.shadowRoot!.querySelector('[part~="trigger"]')).toBeNull();
  });

  it('AC-TIME-PICKER-07 participates in native forms: FormData, required validation, and reset', async () => {
    const { form, el: control } = await formFixture<PrismTimePicker>(
      html`<prism-time-picker
        label="Start time"
        name="startTime"
        default-value="09:00"
        hour-cycle="24"
        required
      ></prism-time-picker>`,
    );
    expect(control.checkValidity()).toBe(false);
    expect(control.validity?.valueMissing).toBe(true);

    await setProps(control, { value: '11:30' });
    expect(control.checkValidity()).toBe(true);
    expect(entries(form)).toEqual([['startTime', '11:30']]);

    const rec = recordEvents();
    controlledHost(control);
    form.reset();
    await settle();
    expect(rec.last(EV.change)!.detail.reason).toBe('reset');
    expect(control.value).toBe('09:00');
  });
});
