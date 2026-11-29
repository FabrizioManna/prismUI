import { describe, it, expect, afterEach } from 'vitest';
import './define.js';
import type { PrismModal } from './prism-modal.js';

const mount = async () => {
  const opener = document.createElement('button');
  opener.textContent = 'Open';
  document.body.append(opener);
  const el = document.createElement('prism-modal') as PrismModal;
  el.heading = 'Edit';
  el.innerHTML = '<input aria-label="Name" />';
  document.body.append(el);
  await el.updateComplete;
  return { opener, el, dialog: el.shadowRoot!.querySelector('dialog')! };
};

describe('prism-modal (dev tests)', () => {
  afterEach(() => document.body.replaceChildren());

  it('forced close: one non-cancelable request, focus restored at once, prism-close when the owner aligns `open`', async () => {
    const { opener, el, dialog } = await mount();
    opener.focus();
    el.open = true;
    await el.updateComplete;
    const requests: CustomEvent[] = [];
    const closes: Event[] = [];
    el.addEventListener('prism-close-request', (e) => requests.push(e as CustomEvent));
    el.addEventListener('prism-close', (e) => closes.push(e));
    dialog.dispatchEvent(new Event('cancel', { cancelable: false }));
    dialog.close();
    await new Promise((r) => setTimeout(r, 0));
    expect(requests.length).toBe(1);
    expect(requests[0]!.detail).toMatchObject({ reason: 'escape', forced: true });
    expect(requests[0]!.cancelable).toBe(false);
    expect(document.activeElement).toBe(opener);
    el.open = false;
    await el.updateComplete;
    expect(closes.length).toBe(1);
    expect(dialog.open).toBe(false);
  });

  it('requestClose() defaults to reason "api" and never changes `open`', async () => {
    const { el } = await mount();
    el.open = true;
    await el.updateComplete;
    let reason = '';
    el.addEventListener('prism-close-request', (e) => (reason = (e as CustomEvent).detail.reason));
    el.requestClose();
    await el.updateComplete;
    expect(reason).toBe('api');
    expect(el.open).toBe(true);
  });
});
