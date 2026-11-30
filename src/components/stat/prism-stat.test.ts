import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import './define.js';
import type { PrismStat } from './prism-stat.js';
import { fixture, settle, expectNoA11yViolations } from '../../../test/helpers/index.js';

describe('prism-stat', () => {
  it('AC-STAT-01 renders label, formatted numeric value honouring lang, and description', async () => {
    const wrap = await fixture(html`
      <div lang="en-US">
        <prism-stat
          label="Monthly revenue"
          .value=${12450.5}
          .formatOptions=${{ style: 'currency', currency: 'USD' }}
          description="Compared to previous 30 days"
        ></prism-stat>
      </div>
    `);
    const el = wrap.querySelector<PrismStat>('prism-stat')!;
    await settle(el);
    expect(el.shadowRoot!.querySelector('[part=label]')?.textContent?.trim()).toBe('Monthly revenue');
    expect(el.shadowRoot!.querySelector('[part=value]')?.textContent).toBe('$12,450.50');
    expect(el.shadowRoot!.querySelector('[part=description]')?.textContent?.trim()).toBe(
      'Compared to previous 30 days',
    );
    await expectNoA11yViolations(wrap);
  });

  it('AC-STAT-02 formats numbers according to Italian locale and localizes trend text', async () => {
    const wrap = await fixture(html`
      <div lang="it-IT">
        <prism-stat label="Ordini" .value=${12450} delta="+5,4%" trend="up"></prism-stat>
      </div>
    `);
    const el = wrap.querySelector<PrismStat>('prism-stat')!;
    await settle(el);
    const valText = el.shadowRoot!.querySelector('[part=value]')?.textContent ?? '';
    expect(valText).toMatch(/12\.450/);
    expect(el.shadowRoot!.querySelector('[part=delta] .sr-only')?.textContent).toBe('In aumento');
  });

  it('AC-STAT-03 conveys trend with icon and visually hidden text, never colour alone', async () => {
    const el = await fixture<PrismStat>(
      html`<prism-stat label="Active users" value="1,284" delta="+12%" trend="up"></prism-stat>`,
    );
    const delta = el.shadowRoot!.querySelector('[part=delta]')!;
    expect(delta.getAttribute('data-sentiment')).toBe('positive');
    expect(delta.querySelector('[part=trend-icon]')).toBeTruthy();
    expect(delta.querySelector('.sr-only')?.textContent).toBe('Up');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-STAT-04 invert-trend flips positive/negative sentiment for up and down trends', async () => {
    const el = await fixture<PrismStat>(
      html`<prism-stat label="Error rate" value="0.4%" delta="-0.2%" trend="down" invert-trend></prism-stat>`,
    );
    const delta = el.shadowRoot!.querySelector('[part=delta]')!;
    expect(delta.getAttribute('data-sentiment')).toBe('positive');
    expect(delta.querySelector('.sr-only')?.textContent).toBe('Down');

    el.trend = 'up';
    await settle(el);
    expect(delta.getAttribute('data-sentiment')).toBe('negative');
  });

  it('AC-STAT-05 flat trend uses neutral sentiment and accessible text', async () => {
    const el = await fixture<PrismStat>(
      html`<prism-stat label="Uptime" value="99.9%" delta="0%" trend="flat"></prism-stat>`,
    );
    const delta = el.shadowRoot!.querySelector('[part=delta]')!;
    expect(delta.getAttribute('data-sentiment')).toBe('neutral');
    expect(delta.querySelector('[part=trend-icon]')).toBeTruthy();
    expect(delta.querySelector('.sr-only')?.textContent).toBe('No change');
  });
});
