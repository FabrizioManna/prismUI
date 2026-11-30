/**
 * QA acceptance tests — prism-calendar (APG date grid, controlled value & viewMonth, i18n, a11y).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import { html } from 'lit';
import './define';
import type { PrismCalendar } from './prism-calendar';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  $$,
  recordEvents,
  EV,
  consumer,
  baselineSuite,
  press,
  useDesktop,
  expectNotCancelable,
  expectEventContract,
  deepActiveElement,
} from '../../../test/qa/index';

const grid = (el: Element) => part(el, 'grid');
const navPrev = (el: Element) => part(el, 'nav-prev') as HTMLButtonElement;
const navNext = (el: Element) => part(el, 'nav-next') as HTMLButtonElement;
const heading = (el: Element) => part(el, 'heading');
const dayBtn = (el: Element, iso: string) =>
  el.shadowRoot!.querySelector<HTMLButtonElement>(`button.day[data-date="${iso}"]`);

const basic = () =>
  fixture<PrismCalendar>(html`<prism-calendar view-month="2026-11" value="2026-11-15"></prism-calendar>`);

baselineSuite({
  tag: 'prism-calendar',
  id: 'CALENDAR',
  focusable: true,
  render: () => basic(),
  touchTargets: (h) => [navPrev(h), navNext(h), dayBtn(h, '2026-11-15')!],
});

describe('prism-calendar', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-CALENDAR-01 renders APG role=grid with columnheaders, gridcells, aria-selected and roving tabindex', async () => {
    const el = await basic();
    expect(grid(el).getAttribute('role')).toBe('grid');
    expect($$(el, 'th[scope="col"]').length).toBe(7);
    const selectedCell = dayBtn(el, '2026-11-15')!.closest('td');
    expect(selectedCell?.getAttribute('role')).toBe('gridcell');
    expect(selectedCell?.getAttribute('aria-selected')).toBe('true');

    const tabbableDays = $$(el, 'button.day[tabindex="0"]');
    expect(tabbableDays.length).toBe(1);
    expect(tabbableDays[0]!.getAttribute('data-date')).toBe('2026-11-15');
  });

  it('AC-CALENDAR-02 clicking a day emits prism-change (not cancelable) and does not mutate value', async () => {
    const el = await basic();
    const rec = recordEvents();
    dayBtn(el, '2026-11-20')!.click();
    await settle();

    expect(rec.count(EV.change)).toBe(1);
    const ev = rec.last(EV.change)!;
    expect(ev.detail).toEqual({ value: '2026-11-20', previousValue: '2026-11-15', reason: 'click' });
    expectNotCancelable(ev);
    expectEventContract(rec.log);
    expect(el.value, 'controlled component must not mutate value').toBe('2026-11-15');

    await setProps(el, { value: '2026-11-20' });
    expect(dayBtn(el, '2026-11-20')!.closest('td')?.getAttribute('aria-selected')).toBe('true');
    expect(dayBtn(el, '2026-11-15')!.closest('td')?.getAttribute('aria-selected')).toBe('false');
  });

  it('AC-CALENDAR-03 prev/next buttons emit prism-view-change (not cancelable) without mutating viewMonth', async () => {
    const el = await basic();
    const rec = recordEvents();

    navPrev(el).click();
    await settle();
    expect(rec.count(EV.viewChange)).toBe(1);
    expect(rec.last(EV.viewChange)!.detail).toEqual({
      viewMonth: '2026-10',
      previousViewMonth: '2026-11',
      reason: 'prev',
    });
    expectNotCancelable(rec.last(EV.viewChange));
    expect(el.viewMonth).toBe('2026-11');

    navNext(el).click();
    await settle();
    expect(rec.last(EV.viewChange)!.detail).toEqual({
      viewMonth: '2026-12',
      previousViewMonth: '2026-11',
      reason: 'next',
    });
    expectEventContract(rec.log);
  });

  it('AC-CALENDAR-04 keyboard arrows, Home/End, and Enter/Space navigate and select with reason=keyboard', async () => {
    const el = await fixture<PrismCalendar>(
      html`<prism-calendar view-month="2026-11" value="2026-11-15" first-day-of-week="1"></prism-calendar>`,
    );
    const rec = recordEvents();
    dayBtn(el, '2026-11-15')!.focus();

    await press('ArrowRight');
    await settle();
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-16');

    await press('ArrowDown');
    await settle();
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-23');

    await press('ArrowLeft');
    await settle();
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-22');

    await press('ArrowUp');
    await settle();
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-15');

    await press('Home');
    await settle();
    // 2026-11-15 is Sunday; with Monday=1 first day, week starts Monday 2026-11-09
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-09');

    await press('End');
    await settle();
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-15');

    await press('ArrowRight');
    await settle();
    await press('Enter');
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail).toEqual({ value: '2026-11-16', previousValue: '2026-11-15', reason: 'keyboard' });
  });

  it('AC-CALENDAR-05 PageUp, PageDown, Shift+PageUp, Shift+PageDown emit prism-view-change and move focus', async () => {
    const el = await basic();
    consumer(el, EV.viewChange, (target, detail) => {
      target.viewMonth = detail.viewMonth;
    });
    const rec = recordEvents();
    dayBtn(el, '2026-11-15')!.focus();

    await press('PageDown');
    await settle();
    expect(el.viewMonth).toBe('2026-12');
    expect(rec.last(EV.viewChange)!.detail.reason).toBe('keyboard');
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-12-15');

    await press('PageUp');
    await settle();
    expect(el.viewMonth).toBe('2026-11');
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-15');

    await userEvent.keyboard('{Shift>}{PageUp}{/Shift}');
    await settle();
    expect(el.viewMonth).toBe('2025-11');
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2025-11-15');

    await userEvent.keyboard('{Shift>}{PageDown}{/Shift}');
    await settle();
    expect(el.viewMonth).toBe('2026-11');
    expect(deepActiveElement()?.getAttribute('data-date')).toBe('2026-11-15');
  });

  it('AC-CALENDAR-06 min, max, and isDateDisabled disable days and prevent selection', async () => {
    const el = await fixture<PrismCalendar>(
      html`<prism-calendar
        view-month="2026-11"
        min="2026-11-10"
        max="2026-11-20"
        .isDateDisabled=${(iso: string) => iso === '2026-11-13'}
      ></prism-calendar>`,
    );
    const rec = recordEvents();

    expect(dayBtn(el, '2026-11-09')!.getAttribute('aria-disabled')).toBe('true');
    expect(dayBtn(el, '2026-11-21')!.getAttribute('aria-disabled')).toBe('true');
    expect(dayBtn(el, '2026-11-13')!.getAttribute('aria-disabled')).toBe('true');
    expect(dayBtn(el, '2026-11-15')!.getAttribute('aria-disabled')).toBeNull();

    dayBtn(el, '2026-11-09')!.click();
    dayBtn(el, '2026-11-13')!.click();
    await settle();
    expect(rec.count(EV.change)).toBe(0);

    dayBtn(el, '2026-11-15')!.click();
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail.value).toBe('2026-11-15');
  });

  it('AC-CALENDAR-07 honours lang for month heading, weekday headers, and first-day-of-week', async () => {
    const el = await fixture<PrismCalendar>(
      html`<prism-calendar lang="it" view-month="2026-11"></prism-calendar>`,
    );
    expect(heading(el).textContent?.toLowerCase()).toContain('novembre');
    const headersIt = $$(el, 'th[scope="col"]').map((th) => th.getAttribute('abbr')?.toLowerCase());
    expect(headersIt[0]).toContain('luned');

    el.setAttribute('lang', 'en-US');
    await settle();
    expect(heading(el).textContent?.toLowerCase()).toContain('november');
    const headersEn = $$(el, 'th[scope="col"]').map((th) => th.getAttribute('abbr')?.toLowerCase());
    expect(headersEn[0]).toContain('sunday');
  });
});
