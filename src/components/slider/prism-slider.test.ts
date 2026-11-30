/**
 * QA acceptance tests — prism-slider (single & range, controlled, form-associated, APG Slider / Multi-Thumb Slider).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import './define';
import type { PrismSlider, PrismSliderMark, PrismSliderValue } from './prism-slider';
import { expectNoA11yViolations } from '../../../test/helpers/index';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  parts,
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

const basic = (
  extra: {
    value?: PrismSliderValue;
    defaultValue?: PrismSliderValue;
    range?: boolean;
    min?: number;
    max?: number;
    step?: number;
    orientation?: 'horizontal' | 'vertical';
    disabled?: boolean;
    readonly?: boolean;
    invalid?: boolean;
    errorText?: string;
    helpText?: string;
    label?: string;
    name?: string;
    marks?: PrismSliderMark[];
    formatValue?: (v: number) => string;
    showValue?: boolean;
  } = {},
) =>
  html`<prism-slider
    name=${extra.name ?? 'volume'}
    label=${extra.label ?? 'Volume'}
    .value=${extra.value ?? 50}
    .defaultValue=${extra.defaultValue}
    ?range=${!!extra.range}
    min=${extra.min ?? 0}
    max=${extra.max ?? 100}
    step=${extra.step ?? 1}
    orientation=${extra.orientation ?? 'horizontal'}
    help-text=${extra.helpText ?? ''}
    error-text=${extra.errorText ?? ''}
    ?disabled=${!!extra.disabled}
    ?readonly=${!!extra.readonly}
    ?invalid=${!!extra.invalid}
    ?show-value=${!!extra.showValue}
    .marks=${extra.marks ?? []}
    .formatValue=${extra.formatValue}
  ></prism-slider>`;

const thumb = (el: Element, index = 0) => parts<HTMLElement>(el, 'thumb')[index]!;
const track = (el: Element) => part<HTMLElement>(el, 'track');
const own = (rec: ReturnType<typeof recordEvents>, el: Element, type: string) =>
  rec.of(type).filter((r) => r.target === el);

function dispatchPointer(el: Element, type: string, clientX: number, clientY: number, pointerId = 1) {
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      pointerId,
      clientX,
      clientY,
    }),
  );
}

baselineSuite({
  tag: 'prism-slider',
  id: 'SLIDER',
  focusable: true,
  render: () => fixture(basic()),
  touchTargets: (h) => [thumb(h, 0)],
});

describe('prism-slider', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-SLIDER-01 single slider exposes role=slider, aria-valuemin/max/now/orientation, accessible name, and aria-valuetext', async (ctx) => {
    const el = await fixture<PrismSlider>(
      basic({ value: 40, min: 10, max: 90, formatValue: (v) => `${v}%` }),
    );
    const t = thumb(el);
    expect(t.getAttribute('role')).toBe('slider');
    expect(t.getAttribute('aria-valuemin')).toBe('10');
    expect(t.getAttribute('aria-valuemax')).toBe('90');
    expect(t.getAttribute('aria-valuenow')).toBe('40');
    expect(t.getAttribute('aria-valuetext')).toBe('40%');
    expect(t.getAttribute('aria-orientation')).toBe('horizontal');

    requireChromium(ctx);
    const ax = await axInfo(t);
    expect(ax.role).toBe('slider');
    expect(ax.name).toBe('Volume');
  });

  it('AC-SLIDER-02 keyboard arrows, PageUp/PageDown, Home/End emit prism-change -> input -> change synchronously (not cancelable) and respect controlled state', async () => {
    const el = await fixture<PrismSlider>(basic({ value: 50, min: 0, max: 100, step: 5 }));
    const seen: Array<[string, PrismSliderValue]> = [];
    for (const evt of [EV.change, 'input', 'change']) {
      el.addEventListener(evt, (e) => {
        if (e.target === el) seen.push([evt, el.value]);
      });
    }

    thumb(el).focus();
    const cases: ReadonlyArray<readonly [string, number]> = [
      ['ArrowRight', 55],
      ['ArrowUp', 55],
      ['ArrowLeft', 45],
      ['ArrowDown', 45],
      ['PageUp', 60],
      ['PageDown', 40],
      ['Home', 0],
      ['End', 100],
    ];

    for (const [key, expected] of cases) {
      const rec = recordEvents();
      seen.length = 0;
      await press(key);
      await settle();
      const changes = own(rec, el, EV.change);
      expect(changes.length, key).toBe(1);
      expect(changes[0]!.detail).toMatchObject({ value: expected, previousValue: 50, reason: 'keyboard' });
      expectNotCancelable(changes[0]);
      expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'input', 'change']);
      expect(seen).toEqual([
        [EV.change, expected],
        ['input', expected],
        ['change', expected],
      ]);
      // Controlled: value did not change without an owner.
      expect(el.value).toBe(50);
      expect(thumb(el).getAttribute('aria-valuenow')).toBe('50');
      expectEventContract(rec.log);
      rec.stop();
    }

    // With an owner, value updates.
    const off = controlledHost(el);
    await press('ArrowRight');
    await settle();
    off();
    expect(el.value).toBe(55);
    expect(thumb(el).getAttribute('aria-valuenow')).toBe('55');
  });

  it('AC-SLIDER-03 dragging moves the thumb ephemerally with prism-input -> input, commits with prism-change -> change on release, and snaps back without an owner', async () => {
    const el = await fixture<PrismSlider>(basic({ value: 20, min: 0, max: 100, step: 10 }));
    const rect = track(el).getBoundingClientRect();
    const startX = rect.left + rect.width * 0.2;
    const midX = rect.left + rect.width * 0.7;
    const cy = rect.top + rect.height / 2;

    const rec = recordEvents();
    dispatchPointer(thumb(el), 'pointerdown', startX, cy);
    dispatchPointer(thumb(el), 'pointermove', midX, cy);
    await settle();

    // Ephemeral drag state updates visual aria-valuenow while controlled `value` stays 20.
    expect(thumb(el).getAttribute('aria-valuenow')).toBe('70');
    expect(el.value).toBe(20);
    expect(own(rec, el, EV.input).length).toBe(1);
    expect(own(rec, el, EV.input)[0]!.detail).toEqual({ value: 70 });
    expect(nativeSequence(rec.log, el)).toEqual([EV.input, 'input']);

    // Release without owner: emits prism-change -> change, then snaps back to 20.
    dispatchPointer(thumb(el), 'pointerup', midX, cy);
    await settle();

    const changes = own(rec, el, EV.change);
    expect(changes.length).toBe(1);
    expect(changes[0]!.detail).toMatchObject({ value: 70, previousValue: 20, reason: 'drag' });
    expectNotCancelable(changes[0]);
    expect(nativeSequence(rec.log, el)).toEqual([EV.input, 'input', EV.change, 'change']);
    expect(el.value).toBe(20);
    expect(thumb(el).getAttribute('aria-valuenow')).toBe('20');
    expectEventContract(rec.log);
    rec.stop();
  });

  it('AC-SLIDER-04 clicking the track proposes the clicked value with reason track', async () => {
    const el = await fixture<PrismSlider>(basic({ value: 20, min: 0, max: 100, step: 10 }));
    const control = part<HTMLElement>(el, 'control');
    const rect = track(el).getBoundingClientRect();
    const targetX = rect.left + rect.width * 0.8;
    const cy = rect.top + rect.height / 2;

    const rec = recordEvents();
    dispatchPointer(control, 'pointerdown', targetX, cy);
    dispatchPointer(control, 'pointerup', targetX, cy);
    await settle();

    const changes = own(rec, el, EV.change);
    expect(changes.length).toBe(1);
    expect(changes[0]!.detail).toMatchObject({ value: 80, previousValue: 20, reason: 'track' });
    expect(el.value).toBe(20);
    expect(thumb(el).getAttribute('aria-valuenow')).toBe('20');
    rec.stop();
  });

  it('AC-SLIDER-05 range slider renders role=group, two focusable thumbs with localized EN/IT labels, dynamic min/max bounds, and prevents crossing', async () => {
    const el = await fixture<PrismSlider>(basic({ range: true, value: [20, 80], min: 0, max: 100, step: 10, label: 'Price' }));
    const control = part<HTMLElement>(el, 'control');
    expect(control.getAttribute('role')).toBe('group');

    const minThumb = thumb(el, 0);
    const maxThumb = thumb(el, 1);
    expect(minThumb.getAttribute('aria-label')).toBe('Price, minimum');
    expect(maxThumb.getAttribute('aria-label')).toBe('Price, maximum');
    expect(minThumb.getAttribute('aria-valuemin')).toBe('0');
    expect(minThumb.getAttribute('aria-valuemax')).toBe('80');
    expect(minThumb.getAttribute('aria-valuenow')).toBe('20');
    expect(maxThumb.getAttribute('aria-valuemin')).toBe('20');
    expect(maxThumb.getAttribute('aria-valuemax')).toBe('100');
    expect(maxThumb.getAttribute('aria-valuenow')).toBe('80');

    // Both thumbs are in Tab order.
    const { before } = addSentinels(el);
    before.focus();
    await tab();
    expect(deepActiveElement()).toBe(minThumb);
    await tab();
    expect(deepActiveElement()).toBe(maxThumb);

    // Lower thumb End clamps to upper thumb (80), never crosses.
    const rec = recordEvents();
    minThumb.focus();
    await press('End');
    await settle();
    expect(own(rec, el, EV.change)[0]!.detail).toMatchObject({ value: [80, 80], previousValue: [20, 80], reason: 'keyboard' });

    // Upper thumb Home clamps to lower thumb (20), never crosses.
    maxThumb.focus();
    await press('Home');
    await settle();
    expect(own(rec, el, EV.change)[1]!.detail).toMatchObject({ value: [20, 20], previousValue: [20, 80], reason: 'keyboard' });
    rec.stop();

    // Italian localization.
    const itEl = await fixture<PrismSlider>(basic({ range: true, value: [10, 50], label: 'Prezzo' }), { lang: 'it' });
    expect(thumb(itEl, 0).getAttribute('aria-label')).toBe('Prezzo, minimo');
    expect(thumb(itEl, 1).getAttribute('aria-label')).toBe('Prezzo, massimo');

    await expectNoA11yViolations(el);
  });

  it('AC-SLIDER-06 RTL reverses ArrowLeft/ArrowRight and pointer drag direction', async () => {
    const el = await fixture<PrismSlider>(basic({ value: 50, min: 0, max: 100, step: 10 }), { dir: 'rtl' });
    thumb(el).focus();
    const rec = recordEvents();
    await press('ArrowLeft');
    await settle();
    expect(own(rec, el, EV.change)[0]!.detail).toMatchObject({ value: 60, previousValue: 50, reason: 'keyboard' });

    await press('ArrowRight');
    await settle();
    expect(own(rec, el, EV.change)[1]!.detail).toMatchObject({ value: 40, previousValue: 50, reason: 'keyboard' });

    // Pointer drag toward the left edge increases value in RTL.
    const rect = track(el).getBoundingClientRect();
    const startX = rect.right - rect.width * 0.5;
    const targetX = rect.right - rect.width * 0.8;
    const cy = rect.top + rect.height / 2;
    dispatchPointer(thumb(el), 'pointerdown', startX, cy);
    dispatchPointer(thumb(el), 'pointermove', targetX, cy);
    dispatchPointer(thumb(el), 'pointerup', targetX, cy);
    await settle();
    expect(own(rec, el, EV.change)[2]!.detail).toMatchObject({ value: 80, previousValue: 50, reason: 'drag' });
    rec.stop();
  });

  it('AC-SLIDER-07 vertical orientation sets aria-orientation=vertical and maps bottom-to-top drag', async () => {
    const el = await fixture<PrismSlider>(basic({ value: 30, min: 0, max: 100, step: 10, orientation: 'vertical' }));
    expect(thumb(el).getAttribute('aria-orientation')).toBe('vertical');

    const rect = track(el).getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const startY = rect.bottom - rect.height * 0.3;
    const targetY = rect.bottom - rect.height * 0.7;

    const rec = recordEvents();
    dispatchPointer(thumb(el), 'pointerdown', cx, startY);
    dispatchPointer(thumb(el), 'pointermove', cx, targetY);
    dispatchPointer(thumb(el), 'pointerup', cx, targetY);
    await settle();
    expect(own(rec, el, EV.change)[0]!.detail).toMatchObject({ value: 70, previousValue: 30, reason: 'drag' });
    rec.stop();
  });

  it('AC-SLIDER-08 marks render ticks and labels, expose mark label as aria-valuetext, and propose mark value on click', async () => {
    const marks: PrismSliderMark[] = [
      { value: 0, label: 'Low' },
      { value: 50, label: 'Medium' },
      { value: 100, label: 'High' },
    ];
    const el = await fixture<PrismSlider>(basic({ value: 50, marks }));
    expect(thumb(el).getAttribute('aria-valuetext')).toBe('Medium');
    const renderedMarks = parts<HTMLElement>(el, 'mark');
    expect(renderedMarks.length).toBe(3);

    const rec = recordEvents();
    const markRect = renderedMarks[2]!.getBoundingClientRect();
    dispatchPointer(renderedMarks[2]!, 'pointerdown', markRect.left, markRect.top);
    dispatchPointer(part<HTMLElement>(el, 'control'), 'pointerup', markRect.left, markRect.top);
    await settle();
    expect(own(rec, el, EV.change)[0]!.detail).toMatchObject({ value: 100, previousValue: 50, reason: 'track' });
    expect(nativeSequence(rec.log, el)).toEqual([EV.input, 'input', EV.change, 'change']);
    rec.stop();

    await expectNoA11yViolations(el);
  });

  it('AC-SLIDER-09 form submission (single and range), form.reset(), and formStateRestoreCallback', async () => {
    // Single mode
    const single = await formFixture<PrismSlider>(basic({ name: 'vol', value: 65, defaultValue: 25 }));
    expect(entries(single.form)).toContainEqual(['vol', '65']);

    const rec = recordEvents();
    single.form.reset();
    await settle();
    expect(own(rec, single.el, EV.change).length).toBe(1);
    expect(own(rec, single.el, EV.change)[0]!.detail).toMatchObject({ value: 25, previousValue: 65, reason: 'reset' });
    expect(nativeSequence(rec.log, single.el)).toEqual([EV.change]);
    expect(single.el.value).toBe(65);
    rec.stop();

    // Restore callback
    const rec2 = recordEvents();
    single.el.formStateRestoreCallback('40', 'restore');
    await settle();
    expect(own(rec2, single.el, EV.change)[0]!.detail).toMatchObject({ value: 40, previousValue: 65, reason: 'restore' });
    expect(nativeSequence(rec2.log, single.el)).toEqual([EV.change]);
    rec2.stop();

    cleanupFixtures();

    // Range mode submits two entries under the same name
    const rangeForm = await formFixture<PrismSlider>(
      basic({ name: 'price', range: true, value: [20, 80], defaultValue: [10, 90] }),
    );
    const fd = new FormData(rangeForm.form);
    expect(fd.getAll('price')).toEqual(['20', '80']);

    const rec3 = recordEvents();
    rangeForm.form.reset();
    await settle();
    expect(own(rec3, rangeForm.el, EV.change)[0]!.detail).toMatchObject({
      value: [10, 90],
      previousValue: [20, 80],
      reason: 'reset',
    });
    expect(nativeSequence(rec3.log, rangeForm.el)).toEqual([EV.change]);
    rec3.stop();

    const rec4 = recordEvents();
    rangeForm.el.formStateRestoreCallback('30,70', 'restore');
    await settle();
    expect(own(rec4, rangeForm.el, EV.change)[0]!.detail).toMatchObject({
      value: [30, 70],
      previousValue: [20, 80],
      reason: 'restore',
    });
    rec4.stop();
  });

  it('AC-SLIDER-10 invalid, disabled, and readonly states behave correctly and pass axe', async () => {
    const el = await fixture<PrismSlider>(
      basic({ value: 10, invalid: true, errorText: 'Must be at least 20', helpText: 'Adjust volume' }),
    );
    expect(thumb(el).getAttribute('aria-invalid')).toBe('true');
    const describedBy = thumb(el).getAttribute('aria-describedby') ?? '';
    expect(describedBy).toContain(part(el, 'error-text').id);
    expect(describedBy).toContain(part(el, 'help-text').id);
    await expectNoA11yViolations(el);

    // Disabled: not focusable, emits nothing.
    await setProps(el, { disabled: true, invalid: false });
    const { before, after } = addSentinels(el);
    before.focus();
    await tab();
    expect(deepActiveElement()).toBe(after);
    expect(thumb(el).getAttribute('aria-disabled')).toBe('true');

    // Readonly: focusable, aria-readonly=true, keyboard emits nothing.
    await setProps(el, { disabled: false, readonly: true });
    expect(thumb(el).getAttribute('aria-readonly')).toBe('true');
    const rec = recordEvents();
    thumb(el).focus();
    await press('ArrowRight');
    await settle();
    expect(own(rec, el, EV.change).length).toBe(0);
    rec.stop();
  });

  it('AC-SLIDER-11 range thumbs each meet >= 44x44 touch target on coarse pointer', async (ctx) => {
    requireChromium(ctx);
    await useMobile();
    expect(isCoarse()).toBe(true);
    const el = await fixture<PrismSlider>(basic({ range: true, value: [20, 80] }));
    await settle();
    expectTargetAtLeast(thumb(el, 0), 44, 'range min thumb');
    expectTargetAtLeast(thumb(el, 1), 44, 'range max thumb');
  });
});
