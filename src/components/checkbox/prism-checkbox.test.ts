/**
 * QA tests — prism-checkbox + prism-checkbox-group (ux-spec v0.5 §2.4, architecture §6.4/§5.8, a11y-checklist §2.4).
 * Events: src/core/events.ts @02a9fc6. Controlled: a click/Space proposes `checked` via prism-change (NOT cancelable),
 * followed synchronously by native input → change; `checked`/`indeterminate`/group `value` change only via property.
 * STATUS: not executable until src/components/checkbox/define.ts exists.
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
  controlledHost,
  axInfo,
  requireChromium,
  baselineSuite,
  formFixture,
  entries,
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
  nativeSequence,
} from '../../../test/qa/index';

type CheckboxEl = HTMLElement & { checked: boolean; indeterminate: boolean; value: string; disabled: boolean };
type GroupEl = HTMLElement & { value: string[] };
const native = (el: Element) => $<HTMLInputElement>(el, 'input[type="checkbox"]');
const basic = () => html`<prism-checkbox name="newsletter" value="si">Iscriviti alla newsletter</prism-checkbox>`;

baselineSuite({
  tag: 'prism-checkbox',
  id: 'CHECKBOX',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => [part(h, 'base')],
});

baselineSuite({
  tag: 'prism-checkbox-group',
  id: 'CHECKBOX',
  focusable: true,
  render: () =>
    fixture(
      html`<prism-checkbox-group label="Interessi" name="interessi" select-all>
        <prism-checkbox value="sport">Sport</prism-checkbox> <prism-checkbox value="musica">Musica</prism-checkbox>
      </prism-checkbox-group>`,
      { lang: 'it' },
    ),
  touchTargets: (h) => Array.from(h.querySelectorAll('prism-checkbox')).map((c) => part(c, 'base')),
});

describe('prism-checkbox', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-CHECKBOX-01 Space emits prism-change {checked: true} (not cancelable) then native input → change synchronously; during dispatch `checked` reads true; afterwards it stays unchecked; Enter does nothing', async () => {
    const el = await fixture<CheckboxEl>(basic());
    const seen: Array<[string, boolean]> = [];
    for (const t of [EV.change, 'input', 'change'])
      el.addEventListener(t, (e) => {
        if (e.target === el) seen.push([t, el.checked]);
      });
    native(el).focus();
    const rec = recordEvents();
    await press('Space');
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail).toMatchObject({ checked: true, indeterminate: false, value: 'si' });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'input', 'change']);
    expect(seen, 'getter returns the proposed value during dispatch').toEqual([
      [EV.change, true],
      ['input', true],
      ['change', true],
    ]);
    expect(
      rec.of('change').filter((r) => r.target !== el).length,
      'inner native change stopped at the shadow boundary',
    ).toBe(0);
    expect(el.checked, 'no consumer: stays unchecked').toBe(false);
    expect(native(el).checked, 'inner native realigned to the property').toBe(false);
    expectEventContract(rec.log);
    rec.clear();
    await press('Enter');
    await settle();
    expect(rec.count(EV.change) + rec.count('input') + rec.count('change'), 'Enter does nothing').toBe(0);
    await setProps(el, { checked: true });
    expect(native(el).checked).toBe(true);
    expect(rec.count(EV.change) + rec.count('input') + rec.count('change'), 'property change fires no events').toBe(0);
  });

  it('AC-CHECKBOX-02 clicking the label emits prism-change; with a consumer the box becomes checked', async () => {
    const el = await fixture<CheckboxEl>(basic());
    const rec = recordEvents();
    // the base <label> (hit-area pseudo-element) sits above the text span: Playwright reports it as
    // "intercepting", but it is the span's own ancestor, so a forced click lands on the same label (real tap).
    await userEvent.click(part(el, 'label'), { force: true });
    await settle();
    expect(rec.count(EV.change)).toBe(1);
    expect(rec.last(EV.change)!.detail.checked).toBe(true);
    expect(el.checked).toBe(false);
    const off = controlledHost(el);
    await userEvent.click(part(el, 'label'), { force: true });
    await settle();
    expect(el.checked).toBe(true);
    expect(native(el).checked).toBe(true);
    off();
  });

  it('AC-CHECKBOX-03 indeterminate → mixed; click proposes {checked: true, indeterminate: false}; mixed stays until the consumer clears it', async (ctx) => {
    const el = await fixture<CheckboxEl>(html`<prism-checkbox indeterminate>Tutti</prism-checkbox>`);
    expect(native(el).indeterminate).toBe(true);
    const rec = recordEvents();
    await userEvent.click(part(el, 'base'));
    await settle();
    expect(rec.last(EV.change)!.detail).toMatchObject({ checked: true, indeterminate: false });
    expect(el.indeterminate).toBe(true);
    expect(native(el).indeterminate, 'native realigned: still mixed').toBe(true);
    expect(native(el).checked, 'native realigned: not checked').toBe(false);
    await setProps(el, { indeterminate: false, checked: true });
    expect(native(el).indeterminate).toBe(false);
    expect(native(el).checked).toBe(true);
    await setProps(el, { indeterminate: true, checked: false });
    requireChromium(ctx);
    expect((await axInfo(native(el))).props.checked, 'accessible state "mixed"').toBe('mixed');
  });

  it('AC-CHECKBOX-04 accessible name is the slotted text, or `label`', async (ctx) => {
    requireChromium(ctx);
    const a = await fixture(basic());
    expect((await axInfo(native(a))).name).toBe('Iscriviti alla newsletter');
    expect((await axInfo(native(a))).role).toBe('checkbox');
    cleanupFixtures();
    const b = await fixture(html`<prism-checkbox label="Accetto i termini"></prism-checkbox>`);
    expect((await axInfo(native(b))).name).toBe('Accetto i termini');
  });

  it('AC-CHECKBOX-05 hit area >= 24x24 with pointer: fine and >= 44x44 with pointer: coarse, in every size', async (ctx) => {
    for (const size of ['sm', 'md', 'lg']) {
      const el = await fixture(html`<prism-checkbox size=${size}>Ok</prism-checkbox>`);
      expectTargetAtLeast(part(el, 'base'), 24, `fine size=${size}`);
      cleanupFixtures();
    }
    requireChromium(ctx);
    await useMobile();
    expect(isCoarse()).toBe(true);
    for (const size of ['sm', 'md', 'lg']) {
      const el = await fixture(html`<prism-checkbox size=${size}>Ok</prism-checkbox>`);
      expectTargetAtLeast(part(el, 'base'), 44, `coarse size=${size}`);
      cleanupFixtures();
    }
  });

  it('AC-CHECKBOX-06 checked → name=value in FormData, unchecked → absent; form.reset() emits prism-change {checked: default-checked, reason: reset} without natives and without changing `checked`', async () => {
    const { form, el } = await formFixture<CheckboxEl>(
      html`<prism-checkbox name="privacy" value="ok" checked>Privacy</prism-checkbox>`,
    );
    expect(entries(form)).toContainEqual(['privacy', 'ok']);
    await setProps(el, { checked: false });
    expect(entries(form).find(([k]) => k === 'privacy')).toBeUndefined();
    await setProps(el, { checked: true });
    const rec = recordEvents();
    form.reset();
    await settle();
    expect(rec.last(EV.change)?.detail).toMatchObject({ checked: false, reason: 'reset' });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el), 'reset never fires native input/change').toEqual([EV.change]);
    expect(el.checked, 'reset does not change the property').toBe(true);
    expect(entries(form)).toContainEqual(['privacy', 'ok']);
  });

  it('AC-CHECKBOX-06b click without consumer: FormData keeps the previous value (a11y-checklist §1.5.11)', async () => {
    const { form, el } = await formFixture<CheckboxEl>(
      html`<prism-checkbox name="privacy" value="ok">Privacy</prism-checkbox>`,
    );
    await userEvent.click(part(el, 'base'));
    await settle();
    expect(entries(form).find(([k]) => k === 'privacy')).toBeUndefined();
  });

  it('AC-CHECKBOX-07 inside <fieldset disabled> the checkbox is disabled: not focusable, no events', async () => {
    const wrap = await fixture(
      html`<form>
        <fieldset disabled><prism-checkbox name="x">Disabilitato</prism-checkbox></fieldset>
      </form>`,
    );
    const el = wrap.querySelector('prism-checkbox')!;
    await settle();
    expect(el.matches(':disabled') || native(el).disabled).toBe(true);
    const { before, after } = addSentinels(wrap);
    before.focus();
    await tab();
    expect(document.activeElement).toBe(after);
    const rec = recordEvents();
    await userEvent.click(part(el, 'base'), { force: true });
    await settle();
    expect(rec.count(EV.change)).toBe(0);
  });

  it('AC-CHECKBOX-CTRL a v-model style consumer (native change → checked) closes the controlled loop', async () => {
    const el = await fixture<CheckboxEl>(basic());
    el.addEventListener('change', (e) => {
      if (e.target === el) el.checked = (e.target as CheckboxEl).checked;
    });
    await userEvent.click(part(el, 'base'));
    await settle();
    expect(el.checked).toBe(true);
    await userEvent.click(part(el, 'base'));
    await settle();
    expect(el.checked).toBe(false);
  });

  it('KEYBOARD every checkbox is a Tab stop', async () => {
    const wrap = await fixture(html`<div><prism-checkbox>A</prism-checkbox><prism-checkbox>B</prism-checkbox></div>`);
    const [a, b] = Array.from(wrap.querySelectorAll('prism-checkbox'));
    const { before } = addSentinels(wrap);
    before.focus();
    await tab();
    expect(deepActiveElement()).toBe(native(a!));
    await tab();
    expect(deepActiveElement()).toBe(native(b!));
  });
});

describe('prism-checkbox-group', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  const group = (attrs = '') =>
    html`<prism-checkbox-group
      label="Interessi"
      name="interessi"
      ?required=${attrs.includes('required')}
      ?select-all=${attrs.includes('all')}
    >
      <prism-checkbox value="sport">Sport</prism-checkbox> <prism-checkbox value="musica">Musica</prism-checkbox>
      <prism-checkbox value="viaggi" disabled>Viaggi</prism-checkbox>
    </prism-checkbox-group>`;

  it('GROUP clicking a child emits ONE group prism-change {value, previousValue} (not cancelable) + natives from the group; value unchanged without consumer', async () => {
    const g = await fixture<GroupEl>(group());
    const sport = g.querySelector('prism-checkbox')!;
    const rec = recordEvents();
    await userEvent.click(part(sport, 'base'));
    await settle();
    const groupChanges = rec.of(EV.change).filter((r) => r.target === g);
    expect(groupChanges.length).toBe(1);
    expect(groupChanges[0]!.detail).toMatchObject({ value: ['sport'], previousValue: [] });
    expectNotCancelable(groupChanges[0]);
    expect(nativeSequence(rec.log, g)).toEqual([EV.change, 'input', 'change']);
    expect(g.value).toEqual([]);
    expectEventContract(rec.log);
    const off = controlledHost(g);
    await userEvent.click(part(sport, 'base'));
    await settle();
    expect(g.value).toEqual(['sport']);
    off();
  });

  it('GROUP FormData: the group submits one entry per value; children with a group name send nothing of their own', async () => {
    const { form } = await formFixture(group());
    const g = form.querySelector<GroupEl>('prism-checkbox-group')!;
    await setProps(g, { value: ['sport', 'musica'] });
    expect(entries(form).filter(([k]) => k === 'interessi')).toEqual([
      ['interessi', 'sport'],
      ['interessi', 'musica'],
    ]);
    expect(entries(form).filter(([k]) => k !== 'interessi')).toEqual([]);
  });

  it('AC-CHECKBOX-08 required group without values → form invalid, error linked to the group; "Seleziona tutto" proposes all enabled values', async (ctx) => {
    const { form } = await formFixture(
      html`<prism-checkbox-group
          label="Interessi"
          name="interessi"
          required
          select-all
          error-text="Scegli almeno un interesse"
          invalid
        >
          <prism-checkbox value="sport">Sport</prism-checkbox> <prism-checkbox value="musica">Musica</prism-checkbox>
          <prism-checkbox value="viaggi" disabled>Viaggi</prism-checkbox>
        </prism-checkbox-group>`,
    );
    const g = form.querySelector<GroupEl>('prism-checkbox-group')!;
    expect(form.checkValidity()).toBe(false);
    const fieldset = g.shadowRoot!.querySelector('fieldset, [role="group"]')!;
    expect(fieldset, 'group must be <fieldset> or role=group').not.toBeNull();
    const ids = (fieldset.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    const desc = ids.map((id) => g.shadowRoot!.getElementById(id)?.textContent ?? '').join(' ');
    expect(desc, 'error linked to the group').toContain('Scegli almeno un interesse');
    const rec = recordEvents();
    const all = g.shadowRoot!.querySelector('prism-checkbox, [part~="select-all"]')!;
    expect(all, 'select-all control').not.toBeNull();
    await userEvent.click(all.shadowRoot ? part(all, 'base') : all);
    await settle();
    const ch = rec.of(EV.change).filter((r) => r.target === g);
    expect(ch.length).toBe(1);
    expect([...ch[0]!.detail.value].sort()).toEqual(['musica', 'sport']);
    expect(g.value, 'select-all does not change the value by itself').toEqual([]);
    await setProps(g, { value: ['sport', 'musica'], invalid: false });
    expect(form.checkValidity(), 'required satisfied once value is non-empty').toBe(true);
    requireChromium(ctx);
    expect((await axInfo(fieldset)).name).toBe('Interessi');
  });

  it('GROUP select-all is "mixed" when only some values are selected (derived from `value`)', async () => {
    const g = await fixture<GroupEl>(group('all'), { lang: 'it' });
    await setProps(g, { value: ['sport'] });
    const all = g.shadowRoot!.querySelector('prism-checkbox')!;
    expect(all, 'select-all checkbox in the group shadow root').not.toBeNull();
    expect(native(all).indeterminate).toBe(true);
    expect(all.textContent + (all.getAttribute('label') ?? '')).toMatch(/Seleziona tutto/);
  });

  it('GROUP setting value via property emits no events and checks the children', async () => {
    const g = await fixture<GroupEl>(group());
    const rec = recordEvents();
    await setProps(g, { value: ['musica'] });
    expect(rec.count(EV.change) + rec.count('input') + rec.count('change')).toBe(0);
    const [sport, musica] = Array.from(g.querySelectorAll<CheckboxEl>('prism-checkbox'));
    expect(native(sport!).checked).toBe(false);
    expect(native(musica!).checked).toBe(true);
  });
});
