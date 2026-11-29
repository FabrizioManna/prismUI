import { describe, it, expect, afterEach } from 'vitest';
import { page } from 'vitest/browser';
import './define.js';
import '../button/define.js';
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
  afterEach(async () => {
    document.body.replaceChildren();
    await page.viewport(1024, 768);
  });

  for (const [w, h] of [
    [390, 844],
    [1280, 900],
  ] as const)
    it(`footer buttons stay inside the panel, with its padding, at ${w}px (demo bug: "Elimina" overflowed)`, async () => {
      await page.viewport(w, h);
      const el = document.createElement('prism-modal') as PrismModal;
      el.innerHTML = `<span slot="heading">Eliminare il file?</span>L'azione non si può annullare.
        <prism-button slot="footer" variant="secondary">Annulla</prism-button>
        <prism-button slot="footer" variant="danger">Elimina definitivamente il file</prism-button>`;
      document.body.append(el);
      el.open = true;
      await el.updateComplete;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const d = dialog.getBoundingClientRect();
      const border = parseFloat(getComputedStyle(dialog).borderInlineStartWidth) || 0;
      const footer = el.shadowRoot!.querySelector<HTMLElement>('[part="footer"]')!;
      const pad = parseFloat(getComputedStyle(footer).paddingInlineEnd);
      expect(pad, 'footer padding').toBeGreaterThan(0);
      for (const b of el.querySelectorAll('[slot="footer"]')) {
        const r = b.getBoundingClientRect();
        expect(r.width).toBeGreaterThan(0);
        expect(r.left, `${b.textContent} left`).toBeGreaterThanOrEqual(d.left + border + pad - 0.5);
        expect(r.right, `${b.textContent} right`).toBeLessThanOrEqual(d.right - border - pad + 0.5);
      }
    });

  it('an empty footer takes no space', async () => {
    const { el } = await mount();
    el.open = true;
    await el.updateComplete;
    const footer = el.shadowRoot!.querySelector<HTMLElement>('[part="footer"]')!;
    expect(footer.getBoundingClientRect().height).toBe(0);
  });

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
