import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import './define.js';
import type { PrismDivider } from './prism-divider.js';
import { fixture, settle, expectNoA11yViolations } from '../../../test/helpers/index.js';

const base = (el: Element) => el.shadowRoot!.querySelector('[part=base]')!;

describe('prism-divider', () => {
  it('AC-DIVIDER-01 renders horizontal role=separator by default', async () => {
    const el = await fixture<PrismDivider>(html`<prism-divider></prism-divider>`);
    expect(base(el).getAttribute('role')).toBe('separator');
    expect(base(el).getAttribute('aria-orientation')).toBe('horizontal');
    expect(el.shadowRoot!.querySelector('[part=label]')).toBeNull();
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-DIVIDER-02 supports vertical orientation', async () => {
    const el = await fixture<PrismDivider>(html`<prism-divider orientation="vertical"></prism-divider>`);
    expect(base(el).getAttribute('role')).toBe('separator');
    expect(base(el).getAttribute('aria-orientation')).toBe('vertical');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-DIVIDER-03 renders optional label from default slot or label property', async () => {
    const el = await fixture<PrismDivider>(html`<prism-divider>OR</prism-divider>`);
    await settle(el);
    expect(el.shadowRoot!.querySelector('[part=label]')).toBeTruthy();
    expect(el.shadowRoot!.querySelectorAll('[part=line]').length).toBe(2);
    await expectNoA11yViolations(el.parentElement!);

    const el2 = await fixture<PrismDivider>(html`<prism-divider label="Section 2"></prism-divider>`);
    expect(el2.shadowRoot!.querySelector('[part=label]')?.textContent?.trim()).toBe('Section 2');
  });

  it('AC-DIVIDER-04 decorative mode sets aria-hidden and removes separator role', async () => {
    const el = await fixture<PrismDivider>(html`<prism-divider decorative></prism-divider>`);
    expect(base(el).getAttribute('aria-hidden')).toBe('true');
    expect(base(el).hasAttribute('role')).toBe(false);
    expect(base(el).hasAttribute('aria-orientation')).toBe(false);
    await expectNoA11yViolations(el.parentElement!);
  });
});
