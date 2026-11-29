import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismRadioGroup } from './prism-radio-group.js';

async function mount(attrs = 'value="b"', wrap = (s: string) => s) {
  const host = document.createElement('div');
  host.innerHTML = wrap(`<prism-radio-group label="Plan" name="plan" ${attrs}>
    <prism-radio value="a" label="A"></prism-radio>
    <prism-radio value="b" label="B"></prism-radio>
    <prism-radio value="c" label="C" disabled></prism-radio>
    <prism-radio value="d" label="D"></prism-radio>
  </prism-radio-group>`);
  document.body.append(host);
  const el = host.querySelector('prism-radio-group') as PrismRadioGroup;
  await el.updateComplete;
  await Promise.all(el.radios.map((r) => r.updateComplete));
  return el;
}
const radio = (el: PrismRadioGroup, v: string) => el.querySelector<HTMLElement>(`prism-radio[value="${v}"]`)!;
const settle = async (el: PrismRadioGroup) => {
  await el.updateComplete;
  await Promise.all(el.radios.map((r) => r.updateComplete));
};
function record(el: HTMLElement) {
  const log: string[] = [];
  const details: CustomEvent[] = [];
  el.addEventListener('prism-change', (e) => {
    log.push('prism-change');
    details.push(e as CustomEvent);
  });
  el.addEventListener('input', () => log.push('input'));
  el.addEventListener('change', () => log.push('change'));
  return { log, details };
}

describe('prism-radio-group (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('roles, name, aria-checked and exactly one tab stop from value', async () => {
    const el = await mount();
    const internals = (el as unknown as { internals: ElementInternals }).internals;
    expect(internals.role).toBe('radiogroup');
    expect(internals.ariaLabel).toBe('Plan');
    expect(radio(el, 'b').getAttribute('aria-checked')).toBe('true');
    expect(radio(el, 'a').getAttribute('aria-checked')).toBe('false');
    expect(el.radios.filter((r) => r.tabIndex === 0)).toEqual([radio(el, 'b')]);
    el.value = '';
    await settle(el);
    expect(el.radios.filter((r) => r.tabIndex === 0)).toEqual([radio(el, 'a')]);
  });

  it('ArrowDown moves focus, skips disabled, wraps, and only requests the value', async () => {
    const el = await mount();
    const { log, details } = record(el);
    radio(el, 'b').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(radio(el, 'd'));
    expect(details[0]!.detail).toMatchObject({ value: 'd', previousValue: 'b', reason: 'keyboard' });
    expect(details[0]!.cancelable).toBe(false);
    expect(log).toEqual(['prism-change', 'input', 'change']);
    expect(el.value).toBe('b');
    expect(radio(el, 'd').getAttribute('aria-checked')).toBe('false');
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(radio(el, 'a'));
  });

  it('RTL: ArrowRight goes to the previous radio', async () => {
    const el = await mount('value="b"', (s) => `<div dir="rtl">${s}</div>`);
    radio(el, 'b').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(radio(el, 'a'));
  });

  it('click and Space request; readonly arrows only move focus', async () => {
    const el = await mount();
    const { details } = record(el);
    await userEvent.click(radio(el, 'a'));
    expect(details.map((e) => e.detail.reason)).toEqual(['click']);
    radio(el, 'd').focus();
    await userEvent.keyboard(' ');
    expect(details.map((e) => e.detail.value)).toEqual(['a', 'd']);
    el.readonly = true;
    await settle(el);
    radio(el, 'b').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(radio(el, 'd'));
    expect(details).toHaveLength(2);
  });

  it('form: required, FormData and reset with reason reset', async () => {
    const el = await mount('required default-value="a"', (s) => `<form>${s}</form>`);
    const form = el.closest('form')!;
    expect(form.checkValidity()).toBe(false);
    el.value = 'd';
    await settle(el);
    expect(form.checkValidity()).toBe(true);
    expect(new FormData(form).get('plan')).toBe('d');
    const { log, details } = record(el);
    form.reset();
    expect(details[0]!.detail).toMatchObject({ value: 'a', reason: 'reset' });
    expect(log).toEqual(['prism-change']);
  });
});
