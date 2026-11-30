/**
 * QA acceptance tests — prism-date-picker (controlled popover + calendar, typed parsing, invalid events,
 * native input[type=date] on coarse pointer, form association, a11y).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import type { PrismDatePicker } from './prism-date-picker';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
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
  fixture<PrismDatePicker>(
    html`<prism-date-picker label="Birth date" name="dob" value="2026-11-15"></prism-date-picker>`,
  );

baselineSuite({
  tag: 'prism-date-picker',
  id: 'DATE-PICKER',
  focusable: true,
  render: () => basic(),
  touchTargets: (h) => [part(h, 'input-wrapper')],
});

describe('prism-date-picker', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-DATE-PICKER-01 desktop renders text input + trigger button with dialog popup attributes; registers prism-calendar', async () => {
    const el = await basic();
    expect(customElements.get('prism-calendar')).toBeTruthy();
    expect(input(el).type).toBe('text');
    expect(input(el).value).toBe('2026-11-15');
    expect(trigger(el).getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger(el).getAttribute('aria-expanded')).toBe('false');
  });

  it('AC-DATE-PICKER-02 trigger emits cancelable prism-open-request without self-opening; Escape emits prism-close-request', async () => {
    const el = await basic();
    const rec = recordEvents();

    trigger(el).click();
    await settle();
    expect(rec.count(EV.openRequest)).toBe(1);
    expect(rec.last(EV.openRequest)!.detail.reason).toBe('trigger');
    expectCancelableRequest(rec.last(EV.openRequest));
    expect(el.open, 'controlled picker must not open itself').toBe(false);

    controlledHost(el);
    trigger(el).click();
    await settle();
    expect(el.open).toBe(true);
    expect(trigger(el).getAttribute('aria-expanded')).toBe('true');
    expect(rec.count(EV.open)).toBe(1);

    await press('Escape');
    await settle();
    expect(rec.count(EV.closeRequest)).toBe(1);
    expect(rec.last(EV.closeRequest)!.detail.reason).toBe('escape');
    expect(el.open).toBe(false);
    expect(rec.count(EV.close)).toBe(1);
    expectEventContract(rec.log);
  });

  it('AC-DATE-PICKER-03 selecting a date in the popover emits prism-change + native input/change and requests close', async () => {
    const el = await basic();
    controlledHost(el);
    await setProps(el, { open: true });
    const rec = recordEvents();
    const hostChanges: CustomEvent[] = [];
    el.addEventListener(EV.change, (e) => hostChanges.push(e as CustomEvent));

    const cal = el.shadowRoot!.querySelector('prism-calendar')!;
    const day20 = cal.shadowRoot!.querySelector<HTMLButtonElement>('button.day[data-date="2026-11-20"]')!;
    day20.click();
    await settle();

    expect(hostChanges).toHaveLength(1);
    expect(hostChanges[0]!.detail).toEqual({
      value: '2026-11-20',
      previousValue: '2026-11-15',
      reason: 'pick',
    });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el).slice(-3)).toEqual(['prism-change', 'input', 'change']);
    expect(el.value).toBe('2026-11-20');
    expect(el.open).toBe(false);
    expectEventContract(rec.log);
  });

  it('AC-DATE-PICKER-04 typing a valid date and pressing Enter emits prism-change; unparsable or out-of-range emits prism-invalid', async () => {
    const el = await fixture<PrismDatePicker>(
      html`<prism-date-picker
        label="Start date"
        value="2026-11-15"
        min="2026-11-01"
        max="2026-11-30"
      ></prism-date-picker>`,
    );
    controlledHost(el);
    const rec = recordEvents();

    const inp = input(el);
    inp.focus();
    inp.select();
    await userEvent.type(inp, '2026-11-22');
    await press('Enter');
    await settle();

    expect(el.value).toBe('2026-11-22');
    expect(rec.last(EV.change)!.detail.reason).toBe('enter');

    rec.clear();
    inp.select();
    await userEvent.type(inp, 'not-a-date');
    await press('Enter');
    await settle();

    expect(rec.count(EV.invalid)).toBe(1);
    expect(rec.last(EV.invalid)!.detail.input).toBe('not-a-date');
    expect(rec.last(EV.invalid)!.detail.reason).toBe('parse');
    expect(el.value).toBe('2026-11-22');
    expect(inp.value).toBe('2026-11-22');

    rec.clear();
    inp.select();
    await userEvent.type(inp, '2026-12-05');
    await press('Enter');
    await settle();

    expect(rec.count(EV.invalid)).toBe(1);
    expect(rec.last(EV.invalid)!.detail.input).toBe('2026-12-05');
    expect(rec.last(EV.invalid)!.detail.reason).toBe('range');
    expect(el.value).toBe('2026-11-22');
    expectEventContract(rec.log);
  });

  it('AC-DATE-PICKER-05 uses native <input type="date"> on coarse pointer devices', async (ctx) => {
    await useMobile();
    if (!isCoarse()) ctx.skip();
    const el = await basic();
    await settle();

    const inp = input(el);
    expect(inp.type).toBe('date');
    expect(el.shadowRoot!.querySelector('[part~="trigger"]')).toBeNull();
  });

  it('AC-DATE-PICKER-06 participates in native forms: FormData, required validation, and reset', async () => {
    const { form, el: control } = await formFixture<PrismDatePicker>(
      html`<prism-date-picker label="Event date" name="eventDate" default-value="2026-11-01" required></prism-date-picker>`,
    );
    expect(control.checkValidity()).toBe(false);
    expect(control.validity?.valueMissing).toBe(true);

    await setProps(control, { value: '2026-11-25' });
    expect(control.checkValidity()).toBe(true);
    expect(entries(form)).toEqual([['eventDate', '2026-11-25']]);

    const rec = recordEvents();
    controlledHost(control);
    form.reset();
    await settle();
    expect(rec.last(EV.change)!.detail.reason).toBe('reset');
    expect(control.value).toBe('2026-11-01');
  });
});
