import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import './define.js';
import type { PrismProgress } from './prism-progress.js';
import { fixture, settle, expectNoA11yViolations } from '../../../test/helpers/index.js';

const track = (el: Element) => el.shadowRoot!.querySelector('[part=track]')!;

describe('prism-progress', () => {
  it('AC-PROGRESS-01 renders determinate progressbar with ARIA value attributes and visible label', async () => {
    const el = await fixture<PrismProgress>(
      html`<prism-progress label="Uploading files" value="45" min="0" max="100" show-value></prism-progress>`,
    );
    const t = track(el);
    expect(t.getAttribute('role')).toBe('progressbar');
    expect(t.getAttribute('aria-valuemin')).toBe('0');
    expect(t.getAttribute('aria-valuemax')).toBe('100');
    expect(t.getAttribute('aria-valuenow')).toBe('45');
    expect(t.hasAttribute('aria-labelledby')).toBe(true);
    expect(el.shadowRoot!.querySelector('[part=value]')?.textContent).toBe('45%');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-PROGRESS-02 clamps out-of-range values and supports custom min/max and value-text', async () => {
    const el = await fixture<PrismProgress>(
      html`<prism-progress label="Wizard" value="12" min="1" max="5" value-text="Step 5 of 5"></prism-progress>`,
    );
    const t = track(el);
    expect(t.getAttribute('aria-valuemin')).toBe('1');
    expect(t.getAttribute('aria-valuemax')).toBe('5');
    expect(t.getAttribute('aria-valuenow')).toBe('5');
    expect(t.getAttribute('aria-valuetext')).toBe('Step 5 of 5');
  });

  it('AC-PROGRESS-03 indeterminate mode omits aria-valuenow and uses localized fallback label', async () => {
    const wrap = await fixture(html`<div lang="it"><prism-progress indeterminate></prism-progress></div>`);
    const el = wrap.querySelector<PrismProgress>('prism-progress')!;
    await settle(el);
    const t = track(el);
    expect(t.getAttribute('role')).toBe('progressbar');
    expect(t.hasAttribute('aria-valuenow')).toBe(false);
    expect(t.getAttribute('aria-label')).toContain('Caricamento');
    await expectNoA11yViolations(wrap);
  });

  it('AC-PROGRESS-04 supports circular variant with accessible progressbar semantics', async () => {
    const el = await fixture<PrismProgress>(
      html`<prism-progress variant="circular" label="Storage used" value="72" show-value></prism-progress>`,
    );
    const t = track(el);
    expect(t.getAttribute('role')).toBe('progressbar');
    expect(t.getAttribute('aria-valuenow')).toBe('72');
    expect(el.shadowRoot!.querySelector('[part=fill]')?.tagName.toLowerCase()).toBe('circle');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-PROGRESS-05 label-hidden hides label visually while preserving aria-label', async () => {
    const el = await fixture<PrismProgress>(
      html`<prism-progress label="Syncing" label-hidden value="30"></prism-progress>`,
    );
    expect(el.shadowRoot!.querySelector('[part=label]')).toBeNull();
    expect(track(el).getAttribute('aria-label')).toBe('Syncing');
    await expectNoA11yViolations(el.parentElement!);
  });
});
