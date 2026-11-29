import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismTooltip } from './prism-tooltip.js';
import { PrismTooltipController } from './tooltip-controller.js';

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

  it('AC-TOOLTIP-02 focus emits prism-open-request {focus}; visible only when the owner sets open', async () => {
    const { el, popup } = await mount(
      '<prism-tooltip content="Hint"><button slot="trigger">T</button></prism-tooltip>',
    );
    const reasons: string[] = [];
    el.addEventListener('prism-open-request', (e) => reasons.push((e as CustomEvent).detail.reason));
    let opened = 0;
    el.addEventListener('prism-open', () => opened++);
    el.querySelector('button')!.focus();
    await el.updateComplete;
    expect(reasons).toEqual(['focus']);
    expect(el.open).toBe(false);
    expect(popup.matches(':popover-open')).toBe(false);
    el.open = true;
    await el.updateComplete;
    expect(popup.matches(':popover-open')).toBe(true);
    expect(opened).toBe(1);
  });

  it('AC-TOOLTIP-04 Esc emits a cancelable close request without moving focus or reaching a parent', async () => {
    const { host, el } = await mount(
      '<prism-tooltip content="Hint" open><button slot="trigger">T</button></prism-tooltip>',
    );
    let parentSaw = false;
    host.addEventListener('keydown', () => (parentSaw = true));
    const trigger = el.querySelector('button')!;
    trigger.focus();
    await el.updateComplete;
    let ev: CustomEvent | undefined;
    el.addEventListener('prism-close-request', (e) => {
      if ((e as CustomEvent).detail.reason === 'escape') ev = e as CustomEvent;
    });
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(ev?.cancelable).toBe(true);
    expect(el.open).toBe(true); // controlled: unchanged without an owner
    expect(document.activeElement).toBe(trigger);
    expect(parentSaw).toBe(false);
  });

  it('AC-TOOLTIP-03 hover requests after show-delay; moving onto the tooltip emits no close request', async () => {
    const { el, popup } = await mount(
      '<prism-tooltip content="Hint" show-delay="50" hide-delay="50"><button slot="trigger">T</button></prism-tooltip>',
    );
    if (!matchMedia('(hover: hover)').matches) return;
    new PrismTooltipController(el);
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

  it('AC-TOOLTIP-05 toggletip: own button with aria-expanded = open; a click only requests', async () => {
    const { el } = await mount('<prism-tooltip interaction="toggle" content="Details"></prism-tooltip>');
    const btn = el.shadowRoot!.querySelector<HTMLButtonElement>('[part~="trigger"]')!;
    const reasons: string[] = [];
    el.addEventListener('prism-open-request', (e) => reasons.push((e as CustomEvent).detail.reason));
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBeTruthy();
    await userEvent.click(btn);
    await el.updateComplete;
    expect(reasons).toEqual(['tap']);
    expect(el.open).toBe(false);
    el.open = true;
    await el.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  it('PrismTooltipController applies requests unless preventDefault() was called', async () => {
    const { el } = await mount('<prism-tooltip content="Hint"><button slot="trigger">T</button></prism-tooltip>');
    const ctrl = new PrismTooltipController(el);
    const veto = (e: Event) => e.preventDefault();
    el.addEventListener('prism-open-request', veto);
    el.querySelector('button')!.focus();
    await el.updateComplete;
    expect(el.open).toBe(false);
    el.querySelector('button')!.blur();
    el.removeEventListener('prism-open-request', veto);
    el.querySelector('button')!.focus();
    await el.updateComplete;
    await el.updateComplete;
    expect(el.open).toBe(true);
    el.querySelector('button')!.blur();
    await el.updateComplete;
    await el.updateComplete;
    expect(el.open).toBe(false);
    ctrl.disconnect();
  });
});
