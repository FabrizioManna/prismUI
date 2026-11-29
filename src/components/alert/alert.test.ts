import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import './define.js';
import type { PrismAlert } from './prism-alert.js';

async function mount(markup: string) {
  const host = document.createElement('div');
  host.innerHTML = markup;
  document.body.append(host);
  const el = host.querySelector('prism-alert') as PrismAlert;
  await el.updateComplete;
  await el.updateComplete;
  return el;
}
const q = (el: PrismAlert, sel: string) => el.shadowRoot!.querySelector<HTMLElement>(sel);

describe('prism-alert (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('static by default: no live role, intent icon and localised screen-reader prefix', async () => {
    const el = await mount('<prism-alert variant="danger" heading="Failed"><p>Declined</p></prism-alert>');
    expect(el.getAttribute('role')).toBeNull();
    expect(q(el, '[part="icon"] prism-icon')!.getAttribute('name')).toBe('prism:alert');
    expect(q(el, '.sr-only')!.textContent).toBe('Error:');
    expect(q(el, '[part="heading"]')!.textContent!.trim()).toBe('Failed');
    expect(q(el, '[part="heading"]')!.hasAttribute('role')).toBe(false);
    expect(q(el, '[part="close-button"]')).toBeNull();
  });

  it('heading-level gives role=heading with aria-level', async () => {
    const el = await mount('<prism-alert heading="Note" heading-level="2"><p>x</p></prism-alert>');
    const h = q(el, '[part="heading"]')!;
    expect(h.getAttribute('role')).toBe('heading');
    expect(h.getAttribute('aria-level')).toBe('2');
  });

  it('close button and Esc (focus inside) only emit a cancelable prism-close-request', async () => {
    const el = await mount('<prism-alert dismissible><p>x</p></prism-alert>');
    const reasons: string[] = [];
    el.addEventListener('prism-close-request', (e) => {
      expect(e.cancelable).toBe(true);
      reasons.push((e as CustomEvent).detail.reason);
    });
    const close = q(el, '[part="close-button"]')!;
    expect(close.getAttribute('aria-label')).toBe('Dismiss alert');
    await userEvent.click(close);
    await userEvent.keyboard('{Escape}');
    expect(reasons).toEqual(['close-button', 'escape']);
    expect(el.isConnected && !el.hidden).toBe(true);
  });

  it('live maps to status / alert roles', async () => {
    const el = await mount('<prism-alert live="polite"><p>x</p></prism-alert>');
    const internals = (el as unknown as { internals: ElementInternals }).internals;
    expect(internals.role).toBe('status');
    el.live = 'assertive';
    await el.updateComplete;
    expect(internals.role).toBe('alert');
  });

  it('close-label overrides the localised name; Italian strings', async () => {
    const el = await mount('<div lang="it"><prism-alert dismissible variant="warning"><p>x</p></prism-alert></div>');
    expect(q(el, '[part="close-button"]')!.getAttribute('aria-label')).toBe('Chiudi avviso');
    expect(q(el, '.sr-only')!.textContent).toBe('Attenzione:');
    el.closeLabel = 'Hide';
    await el.updateComplete;
    expect(q(el, '[part="close-button"]')!.getAttribute('aria-label')).toBe('Hide');
  });
});
