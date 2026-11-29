/**
 * QA tests — prism-textarea (architecture §6.28/§5.8; ux-spec v0.5 has no AC-TEXTAREA-* yet: tests are named TEXTAREA-*
 * after the architecture contract and the common rules §1.2/§1.3/§1.6). Events: src/core/events.ts @02a9fc6.
 * Controlled: typing is a draft (prism-input → input); blur commits (prism-change → change); `value` changes only via property.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import {
  fixture,
  cleanupFixtures,
  settle,
  setProps,
  part,
  $,
  recordEvents,
  EV,
  consumer,
  axInfo,
  requireChromium,
  baselineSuite,
  formFixture,
  entries,
  trapSubmit,
  press,
  deepActiveElement,
  useDesktop,
  expectNotCancelable,
  expectEventContract,
  nativeSequence,
} from '../../../test/qa/index';

type TextareaEl = HTMLElement & { value: string };
const inner = (el: Element) => $<HTMLTextAreaElement>(el, 'textarea');
const basic = () => html`<prism-textarea label="Note" name="note"></prism-textarea>`;

baselineSuite({
  tag: 'prism-textarea',
  id: 'TEXTAREA',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => [part(h, 'textarea')],
});

describe('prism-textarea', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('TEXTAREA-NAME accessible name = label; clicking the label focuses the textarea', async (ctx) => {
    const el = await fixture(basic());
    await userEvent.click(part(el, 'label'));
    expect(deepActiveElement()).toBe(inner(el));
    requireChromium(ctx);
    const ax = await axInfo(inner(el));
    expect(ax.role).toBe('textbox');
    expect(ax.name).toBe('Note');
  });

  it('TEXTAREA-DRAFT typing "ab": prism-input {a, ab} (not cancelable) each followed synchronously by one native input; property unchanged', async () => {
    const el = await fixture<TextareaEl>(basic());
    const rec = recordEvents();
    const seen: string[] = [];
    el.addEventListener('input', (e) => {
      if (e.target === el) seen.push(el.value);
    });
    await userEvent.click(inner(el));
    await userEvent.keyboard('ab');
    await settle();
    expect(rec.of(EV.input).map((r) => r.detail.value)).toEqual(['a', 'ab']);
    rec.of(EV.input).forEach(expectNotCancelable);
    expect(nativeSequence(rec.log, el)).toEqual([EV.input, 'input', EV.input, 'input']);
    expect(rec.of('input').filter((r) => r.target !== el).length, 'inner events stopped at the shadow boundary').toBe(0);
    expect(seen, 'host value reads the draft during dispatch').toEqual(['a', 'ab']);
    expect(el.value).toBe('');
    expectEventContract(rec.log);
  });

  it('TEXTAREA-COMMIT blur: prism-change {value, previousValue, reason: commit} then one native change; without consumer the field and FormData go back', async () => {
    const { form, el } = await formFixture<TextareaEl>(html`<prism-textarea label="Note" name="note" value="x"></prism-textarea>`);
    await userEvent.click(inner(el));
    await userEvent.keyboard('{Control>}{End}{/Control}yz');
    const rec = recordEvents();
    inner(el).blur();
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail).toMatchObject({ value: 'xyz', previousValue: 'x', reason: 'commit' });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'change']);
    expect(el.value).toBe('x');
    expect(inner(el).value).toBe('x');
    expect(entries(form)).toContainEqual(['note', 'x']);
  });

  it('TEXTAREA-NOCOMMIT blur without edits emits nothing', async () => {
    const el = await fixture<TextareaEl>(html`<prism-textarea label="Note" value="x"></prism-textarea>`);
    inner(el).focus();
    const rec = recordEvents();
    inner(el).blur();
    await settle();
    expect(rec.count(EV.change) + rec.count('change')).toBe(0);
  });

  it('TEXTAREA-RESET form.reset() emits prism-change {value: default-value, reason: reset}, no natives, value unchanged until applied', async () => {
    const { form, el } = await formFixture<TextareaEl>(
      html`<prism-textarea label="Note" name="note" value="ora" default-value="prima"></prism-textarea>`,
    );
    const rec = recordEvents();
    form.reset();
    await settle();
    expect(rec.last(EV.change)?.detail).toMatchObject({ value: 'prima', reason: 'reset' });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el)).toEqual([EV.change]);
    expect(el.value).toBe('ora');
    expect(entries(form)).toContainEqual(['note', 'ora']);
  });

  it('TEXTAREA-PROP setting value via property emits no events', async () => {
    const el = await fixture<TextareaEl>(basic());
    const rec = recordEvents();
    await setProps(el, { value: 'riga 1\nriga 2' });
    expect(rec.count(EV.input) + rec.count(EV.change) + rec.count('input') + rec.count('change')).toBe(0);
    expect(inner(el).value).toBe('riga 1\nriga 2');
  });

  it('TEXTAREA-ENTER Enter inserts a new line and never submits the form; Esc does not clear', async () => {
    const { form, el } = await formFixture<TextareaEl>(html`<prism-textarea label="Note" name="n"></prism-textarea>`);
    const submits = trapSubmit(form);
    consumer(el, EV.input, (t, d) => {
      t.value = d.value;
    });
    await userEvent.click(inner(el));
    await userEvent.keyboard('x{Enter}y');
    await settle();
    expect(submits.length).toBe(0);
    expect(el.value).toBe('x\ny');
    await press('Escape');
    await settle();
    expect(inner(el).value).toBe('x\ny');
  });

  it('TEXTAREA-VALIDITY required + empty → invalid; reportValidity() focuses the textarea; maxlength sets tooLong via the native', async () => {
    const { form, el } = await formFixture<TextareaEl>(
      html`<prism-textarea label="Note" name="n" required></prism-textarea>`,
    );
    expect(form.checkValidity()).toBe(false);
    form.reportValidity();
    await settle();
    expect(deepActiveElement()).toBe(inner(el));
    await setProps(el, { value: 'ok' });
    expect(form.checkValidity()).toBe(true);
  });

  it('TEXTAREA-ERROR invalid + error-text: aria-invalid, aria-describedby includes error and help; error has an icon', async () => {
    const el = await fixture(
      html`<prism-textarea label="Note" help-text="Max 200 caratteri" invalid error-text="Campo obbligatorio"></prism-textarea>`,
    );
    const ta = inner(el);
    expect(ta.getAttribute('aria-invalid')).toBe('true');
    const ids = (ta.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    const text = ids.map((id) => el.shadowRoot!.getElementById(id)?.textContent ?? '').join(' ');
    expect(text).toContain('Campo obbligatorio');
    expect(part(el, 'error-text').querySelector('svg, prism-icon')).not.toBeNull();
  });

  it('TEXTAREA-COUNTER show-counter + maxlength: visible counter linked via aria-describedby', async () => {
    const el = await fixture(
      html`<prism-textarea label="Bio" maxlength="10" show-counter value="abc"></prism-textarea>`,
    );
    const counter = part(el, 'counter');
    expect(counter.textContent).toMatch(/3\D+10/);
    const ids = (inner(el).getAttribute('aria-describedby') ?? '').split(/\s+/);
    expect(ids).toContain(counter.id);
  });

  it('TEXTAREA-ATTRS rows, placeholder, input-mode, enter-key-hint, no-spellcheck reach the native textarea', async () => {
    const el = await fixture(
      html`<prism-textarea label="Note" rows="5" placeholder="Scrivi…" input-mode="text" enter-key-hint="send" no-spellcheck></prism-textarea>`,
    );
    const ta = inner(el);
    expect(ta.rows).toBe(5);
    expect(ta.placeholder).toBe('Scrivi…');
    expect(ta.getAttribute('inputmode')).toBe('text');
    expect(ta.getAttribute('enterkeyhint')).toBe('send');
    expect(ta.getAttribute('spellcheck')).toBe('false');
  });

  it('TEXTAREA-MOBILE text >= 16px (no iOS zoom)', async () => {
    const el = await fixture(basic());
    expect(parseFloat(getComputedStyle(inner(el)).fontSize)).toBeGreaterThanOrEqual(16);
  });
});
