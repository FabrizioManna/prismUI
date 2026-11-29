import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { userEvent, page as vpage } from 'vitest/browser';
import './define.js';
import type { PrismToast } from './prism-toast.js';
import type { PrismToastRegion, PrismToastItem } from './prism-toast-region.js';

async function region(toasts: PrismToastItem[], attrs = '') {
  const host = document.createElement('div');
  host.innerHTML = `<prism-toast-region ${attrs}></prism-toast-region>`;
  document.body.append(host);
  const el = host.querySelector('prism-toast-region') as PrismToastRegion;
  el.toasts = toasts;
  await settle(el);
  return el;
}
async function settle(el: PrismToastRegion) {
  await el.updateComplete;
  await Promise.all(toastEls(el).map((t) => t.updateComplete));
}
const toastEls = (el: PrismToastRegion) => Array.from(el.shadowRoot!.querySelectorAll<PrismToast>('prism-toast'));
function record(el: HTMLElement, name: string) {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
}
const items = (n: number): PrismToastItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, message: `Message ${i + 1}` }));

describe('prism-toast-region (dev tests)', () => {
  beforeEach(async () => {
    await vpage.viewport(1024, 768);
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('live regions exist before the first toast; new toasts go to polite / assertive without emitting requests', async () => {
    const el = await region([]);
    const polite = el.shadowRoot!.querySelector('[part="live-polite"]')!;
    const assertive = el.shadowRoot!.querySelector('[part="live-assertive"]')!;
    expect(polite.getAttribute('role')).toBe('status');
    expect(assertive.getAttribute('role')).toBe('alert');
    const dismiss = record(el, 'prism-toast-dismiss');
    const before = document.activeElement;
    el.toasts = [
      { id: 'a', variant: 'success', message: 'Saved' },
      { id: 'b', variant: 'danger', message: 'Failed' },
    ];
    await settle(el);
    expect(polite.textContent).toContain('Saved');
    expect(assertive.textContent).toContain('Failed');
    expect(dismiss).toHaveLength(0);
    expect(document.activeElement).toBe(before);
  });

  it('timeout only emits prism-toast-dismiss; the toast stays until the owner removes it; danger never times out', async () => {
    vi.useFakeTimers();
    const el = await region([
      { id: 'i', message: 'Short' },
      { id: 'd', variant: 'danger', message: 'Bad' },
    ]);
    const dismiss = record(el, 'prism-toast-dismiss');
    vi.advanceTimersByTime(5999);
    expect(dismiss).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(dismiss.map((e) => e.detail)).toEqual([{ id: 'i', reason: 'timeout' }]);
    expect(dismiss[0]!.cancelable).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(dismiss).toHaveLength(1);
    expect(toastEls(el)).toHaveLength(2);
  });

  it('an action never times out and emits prism-action only', async () => {
    vi.useFakeTimers();
    const el = await region([{ id: 'x', message: 'Deleted', actionLabel: 'Undo', duration: 3000 }]);
    const dismiss = record(el, 'prism-toast-dismiss');
    const actions = record(el, 'prism-action');
    vi.advanceTimersByTime(30000);
    toastEls(el)[0]!.shadowRoot!.querySelector<HTMLElement>('[part="action"]')!.click();
    expect(actions.map((e) => e.detail)).toEqual([{ id: 'x' }]);
    expect(dismiss).toHaveLength(0);
  });

  it('hover pauses the timer and resumes with at least 2 s left', async () => {
    vi.useFakeTimers();
    const el = await region([{ id: 'h', message: 'Hi' }]);
    const dismiss = record(el, 'prism-toast-dismiss');
    const t = toastEls(el)[0]!;
    vi.advanceTimersByTime(5500);
    t.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(20000);
    expect(dismiss).toHaveLength(0);
    t.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(1999);
    expect(dismiss).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveLength(1);
  });

  it('duration-scale multiplies, no-auto-dismiss disables the timeout', async () => {
    vi.useFakeTimers();
    const el = await region([{ id: 's', message: 'Hi' }], 'duration-scale="10"');
    const dismiss = record(el, 'prism-toast-dismiss');
    vi.advanceTimersByTime(59999);
    expect(dismiss).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveLength(1);
    const el2 = await region([{ id: 'n', message: 'Hi' }], 'no-auto-dismiss');
    const d2 = record(el2, 'prism-toast-dismiss');
    vi.advanceTimersByTime(120000);
    expect(d2).toHaveLength(0);
  });

  it('close button, Esc and F6; focus returns when the owner removes the last toast', async () => {
    const btn = document.createElement('button');
    btn.textContent = 'Trigger';
    document.body.append(btn);
    const el = await region([{ id: 'c', message: 'Hi', duration: 0 }]);
    const dismiss = record(el, 'prism-toast-dismiss');
    const t = toastEls(el)[0]!;
    const close = t.shadowRoot!.querySelector<HTMLElement>('[part="close-button"]')!;
    expect(close.getAttribute('aria-label')).toBe('Dismiss notification');
    await userEvent.click(close);
    btn.focus();
    await userEvent.keyboard('{F6}');
    expect(t.shadowRoot!.activeElement).toBe(t.shadowRoot!.querySelector('[part="base"]'));
    await userEvent.keyboard('{Escape}');
    expect(dismiss.map((e) => e.detail.reason)).toEqual(['close-button', 'escape']);
    el.toasts = [];
    await settle(el);
    expect(document.activeElement).toBe(btn);
  });

  it('max-visible: 1 below sm and 3 from sm by default; queued items get no events until shown', async () => {
    const el = await region(items(5));
    expect(toastEls(el)).toHaveLength(3);
    const opened = record(el, 'prism-open');
    const closed = record(el, 'prism-close');
    el.toasts = el.toasts.slice(1);
    await settle(el);
    expect(opened.map((e) => e.detail)).toEqual([{ id: 't4' }]);
    expect(closed.map((e) => e.detail)).toEqual([{ id: 't1' }]);
    await vpage.viewport(360, 640);
    // The media query change event arrives asynchronously after the resize.
    await expect.poll(() => toastEls(el).length).toBe(1);
    expect(el.hasAttribute('data-compact')).toBe(true);
    el.maxVisible = 2;
    await settle(el);
    expect(toastEls(el)).toHaveLength(2);
    expect(el.toasts).toHaveLength(4);
  });
});
