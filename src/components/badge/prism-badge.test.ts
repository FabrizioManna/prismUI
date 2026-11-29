/**
 * QA tests — prism-badge (ux-spec v0.5 §6.2, architecture §6.19). Events: src/core/events.ts @02a9fc6.
 * Controlled: the remove button emits prism-remove (NOT cancelable); the badge never removes itself.
 * STATUS: not executable until src/components/badge/define.ts exists.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  part,
  recordEvents,
  EV,
  axInfo,
  requireChromium,
  baselineSuite,
  addSentinels,
  tab,
  press,
  deepActiveElement,
  useDesktop,
  useMobile,
  isCoarse,
  expectTargetAtLeast,
  expectNotCancelable,
  expectEventContract,
} from '../../../test/qa/index';

const removable = () => html`<prism-badge removable variant="primary" value="roma">Roma</prism-badge>`;

baselineSuite({
  tag: 'prism-badge',
  id: 'BADGE',
  focusable: true, // the remove button is the focus stop
  render: () => fixture(removable(), { lang: 'it' }),
  touchTargets: (h) => [part(h, 'remove-button')],
});

describe('prism-badge', () => {
  afterEach(async () => {
    cleanupFixtures();
    vi.restoreAllMocks();
    await useDesktop();
  });

  it('AC-BADGE-01 a plain badge is not focusable; with removable only the inner button is, named "Rimuovi {etichetta}"', async (ctx) => {
    const wrap = await fixture(html`<div><prism-badge>Nuovo</prism-badge></div>`);
    const { before, after } = addSentinels(wrap);
    before.focus();
    await tab();
    expect(document.activeElement, 'plain badge: no tab stop').toBe(after);
    cleanupFixtures();
    const b = await fixture(removable(), { lang: 'it' });
    const s = addSentinels(b);
    s.before.focus();
    await tab();
    expect(deepActiveElement()).toBe(part(b, 'remove-button'));
    await tab();
    expect(document.activeElement, 'only one stop').toBe(s.after);
    requireChromium(ctx);
    expect((await axInfo(part(b, 'remove-button'))).name).toBe('Rimuovi Roma');
  });

  it('AC-BADGE-02 click, Enter and Space on the remove button emit prism-remove (not cancelable) and the badge stays', async () => {
    const b = await fixture(removable());
    const rec = recordEvents();
    await userEvent.click(part(b, 'remove-button'));
    part(b, 'remove-button').focus();
    await press('Enter');
    await press('Space');
    await settle();
    expect(rec.count(EV.remove)).toBe(3);
    expect(rec.last(EV.remove)!.detail ?? {}).toMatchObject({ value: 'roma' });
    rec.of(EV.remove).forEach(expectNotCancelable);
    expect(b.isConnected, 'the badge does not remove itself').toBe(true);
    expectEventContract(rec.log);
  });

  it('AC-BADGE-03 a dot badge without label warns in dev; with label the text is available to screen readers', async (ctx) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await fixture(html`<prism-badge dot variant="danger"></prism-badge>`);
    expect(warn).toHaveBeenCalled();
    cleanupFixtures();
    const d = await fixture(html`<prism-badge dot variant="danger" label="3 notifiche non lette"></prism-badge>`);
    expect(d.shadowRoot!.textContent).toContain('3 notifiche non lette');
    requireChromium(ctx);
    const texts = (await axInfo(part(d, 'base'))).name + ' ' + (d.shadowRoot!.textContent ?? '');
    expect(texts).toContain('3 notifiche non lette');
  });

  it('AC-BADGE-04 with pointer: coarse the remove button is >= 44x44 without enlarging the badge', async (ctx) => {
    requireChromium(ctx);
    const b0 = await fixture(removable());
    const h0 = part(b0, 'base').getBoundingClientRect().height;
    cleanupFixtures();
    await useMobile();
    expect(isCoarse()).toBe(true);
    const b = await fixture(removable());
    expectTargetAtLeast(part(b, 'remove-button'), 44, 'remove-button');
    expect(part(b, 'base').getBoundingClientRect().height, 'badge not enlarged').toBeLessThanOrEqual(h0 + 1);
  });

  it('BADGE-DEFAULTS variant defaults to neutral; disabled removable emits nothing', async () => {
    const b = await fixture<HTMLElement & { variant: string }>(html`<prism-badge>X</prism-badge>`);
    expect(b.variant).toBe('neutral');
    cleanupFixtures();
    const d = await fixture(html`<prism-badge removable disabled>Roma</prism-badge>`);
    const rec = recordEvents();
    await userEvent.click(part(d, 'remove-button'), { force: true });
    await settle();
    expect(rec.count(EV.remove)).toBe(0);
  });
});
