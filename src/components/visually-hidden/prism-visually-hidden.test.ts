import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import './define.js';
import type { PrismVisuallyHidden } from './prism-visually-hidden.js';
import { fixture, settle, expectNoA11yViolations } from '../../../test/helpers/index.js';

describe('prism-visually-hidden', () => {
  it('AC-VH-01 hides content visually while keeping it in the DOM for assistive technology', async () => {
    const el = await fixture<PrismVisuallyHidden>(
      html`<prism-visually-hidden>Screen reader only text</prism-visually-hidden>`,
    );
    const cs = getComputedStyle(el);
    expect(cs.position).toBe('absolute');
    expect(cs.width).toBe('1px');
    expect(cs.height).toBe('1px');
    expect(el.textContent).toBe('Screen reader only text');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-VH-02 focusable mode stays hidden until a descendant receives focus, then becomes visible', async () => {
    const el = await fixture<PrismVisuallyHidden>(
      html`<prism-visually-hidden focusable><a href="#main">Skip to main content</a></prism-visually-hidden>`,
    );
    const link = el.querySelector('a')!;
    expect(getComputedStyle(el).position).toBe('absolute');
    expect(getComputedStyle(el).width).toBe('1px');

    link.focus();
    await settle(el);
    expect(getComputedStyle(el).position).toBe('static');
    expect(parseFloat(getComputedStyle(el).width)).toBeGreaterThan(10);

    link.blur();
    await settle(el);
    expect(getComputedStyle(el).position).toBe('absolute');
    await expectNoA11yViolations(el.parentElement!);
  });
});
