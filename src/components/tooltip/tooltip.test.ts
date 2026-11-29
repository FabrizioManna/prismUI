import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismTooltip } from './prism-tooltip.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mount(markup: string) {
  const host = document.createElement('div');
  host.innerHTML = markup;
  document.body.append(host);
  const el = host.querySelector('prism-tooltip') as PrismTooltip;
  await el.updateComplete;
  await el.updateComplete;
  return { host, el, popup: el.shadowRoot!.querySelector<HTMLElement>('[part~="tooltip"]')! };
}

describe('prism-tooltip (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('AC-TOOLTIP-01 the trigger is described by a copy of the text in its own tree', async () => {
    const { el } = await mount(
      '<prism-tooltip content="Saves the draft"><button slot="trigger">Save</button></prism-tooltip>',
    );
    const trigger = el.querySelector('button')!;
    const id = trigger.getAttribute('aria-describedby')!;
    expect(id).toBeTruthy();
    expect(document.getElementById(id)?.textContent).toBe('Saves the draft');
    expect(el.shadowRoot!.querySelector('[role="tooltip"]')).not.toBeNull();
  });

  it('AC-TOOLTIP-02 focus emits prism-open-request {focus} and applies it unless canceled; prism-open follows', async () => {
    const { el, popup } = await mount(
      '<prism-tooltip content="Hint"><button slot="trigger">T</button></prism-tooltip>',
    );
    const log: string[] = [];
    for (const t of ['prism-open-request', 'prism-open'])
      el.addEventListener(t, (e) => log.push(`${t}:${(e as CustomEvent).detail.reason}`));
    const cancel = (e: Event) => e.preventDefault();
    el.addEventListener('prism-open-request', cancel);
    el.querySelector('button')!.focus();
    await el.updateComplete;
    expect(el.open).toBe(false);
    el.querySelector('button')!.blur();
    el.removeEventListener('prism-open-request', cancel);
    el.querySelector('button')!.focus();
    await el.updateComplete;
    expect(el.open).toBe(true);
    expect(popup.matches(':popover-open')).toBe(true);
    expect(log).toEqual(['prism-open-request:focus', 'prism-open-request:focus', 'prism-open:focus']);
  });

  it('AC-TOOLTIP-04 Esc closes without moving focus and does not reach a parent listener', async () => {
    const { host, el } = await mount('<prism-tooltip content="Hint"><button slot="trigger">T</button></prism-tooltip>');
    let parentSaw = false;
    host.addEventListener('keydown', () => (parentSaw = true));
    const trigger = el.querySelector('button')!;
    trigger.focus();
    await el.updateComplete;
    let reason = '';
    el.addEventListener('prism-close-request', (e) => (reason = (e as CustomEvent).detail.reason));
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(reason).toBe('escape');
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(parentSaw).toBe(false);
  });

  it('AC-TOOLTIP-03 hover opens after show-delay; moving onto the tooltip does not close it', async () => {
    const { el, popup } = await mount(
      '<prism-tooltip content="Hint" show-delay="50" hide-delay="50"><button slot="trigger">T</button></prism-tooltip>',
    );
    if (!matchMedia('(hover: hover)').matches) return;
    const closes: string[] = [];
    el.addEventListener('prism-close-request', (e) => closes.push((e as CustomEvent).detail.reason));
    await userEvent.hover(el.querySelector('button')!);
    await wait(120);
    await el.updateComplete;
    expect(el.open).toBe(true);
    await userEvent.hover(popup);
    await wait(120);
    expect(closes).toEqual([]);
    expect(el.open).toBe(true);
  });

  it('AC-TOOLTIP-05 toggletip: own button with aria-expanded = open, a click toggles it', async () => {
    const { el } = await mount('<prism-tooltip interaction="toggle" content="Details"></prism-tooltip>');
    const btn = el.shadowRoot!.querySelector<HTMLButtonElement>('[part~="trigger"]')!;
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBeTruthy();
    await userEvent.click(btn);
    await el.updateComplete;
    expect(el.open).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(btn);
    await el.updateComplete;
    expect(el.open).toBe(false);
  });
});
