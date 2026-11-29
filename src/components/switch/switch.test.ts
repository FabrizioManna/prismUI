import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismSwitch } from './prism-switch.js';

async function mount(attrs = '', wrap = (s: string) => s) {
  const host = document.createElement('div');
  host.innerHTML = wrap(`<prism-switch label="Wi-Fi" name="wifi" ${attrs}></prism-switch>`);
  document.body.append(host);
  const el = host.querySelector('prism-switch') as PrismSwitch;
  await el.updateComplete;
  return el;
}
const sw = (el: PrismSwitch) => el.shadowRoot!.querySelector<HTMLButtonElement>('[role="switch"]')!;
function record(el: HTMLElement) {
  const log: string[] = [];
  const details: CustomEvent[] = [];
  el.addEventListener('prism-change', (e) => {
    log.push(`prism-change:${(el as PrismSwitch).checked}`);
    details.push(e as CustomEvent);
  });
  el.addEventListener('input', () => log.push('input'));
  el.addEventListener('change', () => log.push('change'));
  return { log, details };
}

describe('prism-switch (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('role switch, aria-checked from checked, name from the visible label', async () => {
    const el = await mount('checked');
    const b = sw(el);
    expect(b.getAttribute('aria-checked')).toBe('true');
    const label = el.shadowRoot!.getElementById(b.getAttribute('aria-labelledby')!)!;
    expect(label.textContent!.trim()).toBe('Wi-Fi');
  });

  it('Space, Enter and click each emit one prism-change then input and change; state waits for the owner', async () => {
    const el = await mount();
    const { log, details } = record(el);
    sw(el).focus();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{Enter}');
    await userEvent.click(sw(el));
    expect(details.map((e) => e.detail.reason)).toEqual(['keyboard', 'keyboard', 'click']);
    expect(details.every((e) => e.detail.checked === true && !e.cancelable)).toBe(true);
    // During the dispatch the host reads the proposed value.
    expect(log).toEqual(Array(3).fill(['prism-change:true', 'input', 'change']).flat());
    expect(el.checked).toBe(false);
    expect(sw(el).getAttribute('aria-checked')).toBe('false');
    el.checked = true;
    await el.updateComplete;
    expect(sw(el).getAttribute('aria-checked')).toBe('true');
  });

  it('a tap on the label emits prism-change', async () => {
    const el = await mount();
    const { details } = record(el);
    await userEvent.click(el.shadowRoot!.querySelector<HTMLElement>('[part="label"]')!);
    expect(details).toHaveLength(1);
  });

  it('loading: aria-busy and no events', async () => {
    const el = await mount('loading');
    const { details } = record(el);
    expect(sw(el).getAttribute('aria-busy')).toBe('true');
    await userEvent.click(sw(el));
    sw(el).focus();
    await userEvent.keyboard(' ');
    expect(details).toHaveLength(0);
  });

  it('form value, required and reset with reason reset', async () => {
    const el = await mount('required default-checked', (s) => `<form>${s}</form>`);
    const form = el.closest('form')!;
    expect(form.checkValidity()).toBe(false);
    el.checked = true;
    await el.updateComplete;
    expect(new FormData(form).get('wifi')).toBe('on');
    el.checked = false;
    await el.updateComplete;
    const { log, details } = record(el);
    form.reset();
    expect(details[0]!.detail).toMatchObject({ checked: true, reason: 'reset' });
    expect(log).toEqual(['prism-change:true']);
  });

  it('track hit area is at least --prism-target-min (44px on coarse pointers)', async () => {
    const el = await mount();
    const b = sw(el);
    const r = b.getBoundingClientRect();
    const before = getComputedStyle(b, '::before');
    const h = r.height - 2 * parseFloat(before.top);
    const w = r.width - 2 * parseFloat(before.left);
    const min = parseFloat(getComputedStyle(el).getPropertyValue('--prism-target-min'));
    expect(min).toBeGreaterThan(0);
    expect(h).toBeGreaterThanOrEqual(min);
    expect(w).toBeGreaterThanOrEqual(min);
  });
});
