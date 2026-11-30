/**
 * QA acceptance tests — prism-file-upload.
 * Controlled, form-associated file upload that uploads nothing itself.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import { userEvent } from 'vitest/browser';
import './define';
import type { PrismFileState, PrismFileUpload } from './prism-file-upload';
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
  deepActiveElement,
  useDesktop,
  expectNotCancelable,
  expectEventContract,
  nativeSequence,
  waitForAnnouncement,
} from '../../../test/qa/index';

const makeFile = (name: string, content = 'hello', type = 'text/plain'): File => new File([content], name, { type });

const nativeInput = (el: Element): HTMLInputElement => $<HTMLInputElement>(el, 'input[type="file"]');

const triggerBtn = (el: Element): HTMLButtonElement => part<HTMLButtonElement>(el, 'trigger');

function dispatchPick(el: Element, files: File[]): void {
  const input = nativeInput(el);
  const dt = new DataTransfer();
  for (const f of files) dt.items.add(f);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function dispatchDrop(el: Element, files: File[]): void {
  const dz = part(el, 'dropzone');
  const dt = new DataTransfer();
  for (const f of files) dt.items.add(f);
  dz.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
  dz.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}

function dispatchPaste(el: Element, files: File[]): void {
  const root = part(el, 'form-control');
  const dt = new DataTransfer();
  for (const f of files) dt.items.add(f);
  const ev = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'clipboardData', { value: dt });
  root.dispatchEvent(ev);
}

const basic = () => html`<prism-file-upload label="Attachments" name="attachments" multiple></prism-file-upload>`;

baselineSuite({
  tag: 'prism-file-upload',
  id: 'FILE-UPLOAD',
  focusable: true,
  render: () => fixture(basic(), { lang: 'it' }),
  touchTargets: (h) => [triggerBtn(h)],
});

describe('prism-file-upload', () => {
  afterEach(async () => {
    cleanupFixtures();
    await useDesktop();
  });

  it('AC-FILE-UPLOAD-01 accessible name = label; trigger is a button with aria-describedby', async (ctx) => {
    const el = await fixture<PrismFileUpload>(
      html`<prism-file-upload label="Attachments" help-text="PDF only"></prism-file-upload>`,
    );
    const btn = triggerBtn(el);
    const describedBy = (btn.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(describedBy).toContain(part(el, 'prompt').id);
    expect(describedBy).toContain(part(el, 'help-text').id);
    requireChromium(ctx);
    const ax = await axInfo(btn);
    expect(ax.role).toBe('button');
    expect(ax.name).toBe('Attachments');
  });

  it('AC-FILE-UPLOAD-02 pick: emits prism-change then native input & change; controlled property unchanged without consumer', async () => {
    const el = await fixture<PrismFileUpload>(basic());
    const f1 = makeFile('report.pdf', 'abc', 'application/pdf');
    const rec = recordEvents();
    let seenDuringNative: File[] = [];
    el.addEventListener('change', (e) => {
      if (e.target === el) seenDuringNative = el.files;
    });

    dispatchPick(el, [f1]);
    await settle();

    expect(rec.count(EV.change)).toBe(1);
    const detail = rec.last(EV.change)?.detail;
    expect(detail).toMatchObject({
      files: [f1],
      previousFiles: [],
      added: [f1],
      removed: [],
      rejected: [],
      reason: 'pick',
    });
    expectNotCancelable(rec.last(EV.change));
    expect(nativeSequence(rec.log, el)).toEqual([EV.change, 'input', 'change']);
    expect(seenDuringNative).toEqual([f1]);
    expect(el.files, 'controlled: property not mutated by component').toEqual([]);
    expect(nativeInput(el).value, 'native input cleared').toBe('');
    expectEventContract(rec.log);
  });

  it('AC-FILE-UPLOAD-03 drag-and-drop: sets data-dragging and emits prism-change with reason drop; disabled ignores drop', async () => {
    const el = await fixture<PrismFileUpload>(basic());
    const dz = part(el, 'dropzone');
    const f1 = makeFile('photo.png', 'pngdata', 'image/png');
    const dt = new DataTransfer();
    dt.items.add(f1);

    dz.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await settle();
    expect(dz.hasAttribute('data-dragging')).toBe(true);

    const rec = recordEvents();
    dz.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await settle();

    expect(dz.hasAttribute('data-dragging')).toBe(false);
    expect(rec.last(EV.change)?.detail).toMatchObject({
      files: [f1],
      added: [f1],
      reason: 'drop',
    });

    await setProps(el, { disabled: true });
    rec.clear();
    dispatchDrop(el, [f1]);
    await settle();
    expect(rec.count(EV.change)).toBe(0);
  });

  it('AC-FILE-UPLOAD-04 paste: emits prism-change with reason paste', async () => {
    const el = await fixture<PrismFileUpload>(basic());
    const f1 = makeFile('clip.png', 'img', 'image/png');
    const rec = recordEvents();

    dispatchPaste(el, [f1]);
    await settle();

    expect(rec.last(EV.change)?.detail).toMatchObject({
      files: [f1],
      added: [f1],
      reason: 'paste',
    });
  });

  it('AC-FILE-UPLOAD-05 filtering: rejects invalid type, oversized files, and excess count; rejected never appear in files', async () => {
    const el = await fixture<PrismFileUpload>(
      html`<prism-file-upload
        label="Images"
        accept="image/*,.pdf"
        max-size="10"
        max-files="2"
        multiple
      ></prism-file-upload>`,
    );
    const ok1 = makeFile('a.png', '12345', 'image/png');
    const ok2 = makeFile('b.pdf', '12345', 'application/pdf');
    const badType = makeFile('c.txt', '123', 'text/plain');
    const badSize = makeFile('d.png', '01234567890123456789', 'image/png');
    const overCount = makeFile('e.png', '123', 'image/png');

    const rec = recordEvents();
    dispatchDrop(el, [ok1, badType, badSize, ok2, overCount]);
    await settle();

    const detail = rec.last(EV.change)?.detail;
    expect(detail.files).toEqual([ok1, ok2]);
    expect(detail.added).toEqual([ok1, ok2]);
    expect(detail.rejected).toEqual([
      { file: badType, reason: 'type' },
      { file: badSize, reason: 'size' },
      { file: overCount, reason: 'count' },
    ]);
  });

  it('AC-FILE-UPLOAD-06 single mode replaces current file and rejects extra files with reason count', async () => {
    const el = await fixture<PrismFileUpload>(html`<prism-file-upload label="Avatar"></prism-file-upload>`);
    const existing = makeFile('old.png', '1', 'image/png');
    await setProps(el, { files: [existing] });

    const next = makeFile('new.png', '2', 'image/png');
    const extra = makeFile('extra.png', '3', 'image/png');
    const rec = recordEvents();
    dispatchDrop(el, [next, extra]);
    await settle();

    expect(rec.last(EV.change)?.detail).toMatchObject({
      files: [next],
      previousFiles: [existing],
      added: [next],
      removed: [existing],
      rejected: [{ file: extra, reason: 'count' }],
      reason: 'drop',
    });
  });

  it('AC-FILE-UPLOAD-07 remove button: accessible name includes filename, emits prism-remove then prism-change, restores focus', async () => {
    const f1 = makeFile('one.txt', '1');
    const f2 = makeFile('two.txt', '2');
    const el = await fixture<PrismFileUpload>(basic());
    await setProps(el, { files: [f1, f2] });
    consumer(el, EV.change, (t, d) => {
      t.files = d.files;
    });

    const removeButtons = el.shadowRoot!.querySelectorAll<HTMLButtonElement>('[part="remove-button"]');
    expect(removeButtons.length).toBe(2);
    expect(removeButtons[0]?.getAttribute('aria-label')).toContain('one.txt');

    const rec = recordEvents();
    await userEvent.click(removeButtons[0]!);
    await settle();

    expect(rec.count(EV.remove)).toBe(1);
    expect(rec.last(EV.remove)?.detail).toEqual({ file: f1 });
    expectNotCancelable(rec.last(EV.remove));
    expect(rec.last(EV.change)?.detail).toMatchObject({
      files: [f2],
      previousFiles: [f1, f2],
      added: [],
      removed: [f1],
      reason: 'remove',
    });
    expect(el.files).toEqual([f2]);
    // Order: prism-remove before prism-change
    const removeIdx = rec.log.findIndex((r) => r.type === EV.remove);
    const changeIdx = rec.log.findIndex((r) => r.type === EV.change);
    expect(removeIdx).toBeLessThan(changeIdx);

    // Removing last remaining file returns focus to trigger button
    const lastRemove = el.shadowRoot!.querySelector<HTMLButtonElement>('[part="remove-button"]')!;
    await userEvent.click(lastRemove);
    await settle();
    expect(el.files).toEqual([]);
    expect(deepActiveElement()).toBe(triggerBtn(el));
  });

  it('AC-FILE-UPLOAD-08 fileStates: renders uploading progressbar, done, failed, and custom messages', async () => {
    const f1 = makeFile('a.pdf', '1234', 'application/pdf');
    const f2 = makeFile('b.pdf', '1234', 'application/pdf');
    const f3 = makeFile('c.pdf', '1234', 'application/pdf');
    const f4 = makeFile('d.pdf', '1234', 'application/pdf');
    const states = new Map<File, PrismFileState>([
      [f1, { status: 'uploading', progress: 42 }],
      [f2, { status: 'uploading' }],
      [f3, { status: 'done' }],
      [f4, { status: 'failed', message: 'Network timeout' }],
    ]);
    const el = await fixture<PrismFileUpload>(basic());
    await setProps(el, { files: [f1, f2, f3, f4], fileStates: states });

    const items = el.shadowRoot!.querySelectorAll('[part="file-item"]');
    expect(items.length).toBe(4);

    const determinateBar = items[0]!.querySelector('[role="progressbar"]')!;
    expect(determinateBar.getAttribute('aria-valuenow')).toBe('42');
    expect(determinateBar.hasAttribute('data-indeterminate')).toBe(false);

    const indeterminateBar = items[1]!.querySelector('[role="progressbar"]')!;
    expect(indeterminateBar.hasAttribute('aria-valuenow')).toBe(false);
    expect(indeterminateBar.hasAttribute('data-indeterminate')).toBe(true);

    expect(items[2]!.getAttribute('data-status')).toBe('done');
    expect(items[2]!.textContent).toContain('Uploaded');

    expect(items[3]!.getAttribute('data-status')).toBe('failed');
    expect(items[3]!.textContent).toContain('Network timeout');
  });

  it('AC-FILE-UPLOAD-09 form integration: submits files via FormData, required validity, and form.reset()', async () => {
    const { form, el } = await formFixture<PrismFileUpload>(
      html`<prism-file-upload label="Docs" name="docs" required multiple></prism-file-upload>`,
    );
    expect(form.checkValidity()).toBe(false);
    form.reportValidity();
    await settle();
    expect(deepActiveElement()).toBe(triggerBtn(el));

    const f1 = makeFile('doc1.txt', 'hello');
    const f2 = makeFile('doc2.txt', 'world');
    await setProps(el, { files: [f1, f2] });
    expect(form.checkValidity()).toBe(true);

    const fd = new FormData(form);
    const submitted = fd.getAll('docs');
    expect(submitted.length).toBe(2);
    expect((submitted[0] as File).name).toBe('doc1.txt');
    expect((submitted[1] as File).name).toBe('doc2.txt');

    const rec = recordEvents();
    form.reset();
    await settle();
    expect(rec.last(EV.change)?.detail).toMatchObject({
      files: [],
      previousFiles: [f1, f2],
      removed: [f1, f2],
      reason: 'reset',
    });
    expect(nativeSequence(rec.log, el)).toEqual([EV.change]);
    expect(el.files, 'controlled: reset does not mutate files').toEqual([f1, f2]);
  });

  it('AC-FILE-UPLOAD-10 no-dropzone mode omits dropzone and keeps compact trigger', async () => {
    const el = await fixture<PrismFileUpload>(
      html`<prism-file-upload label="Resume" no-dropzone></prism-file-upload>`,
    );
    expect(el.shadowRoot!.querySelector('[part="dropzone"]')).toBeNull();
    expect(triggerBtn(el)).not.toBeNull();
  });

  it('AC-FILE-UPLOAD-11 i18n Italian defaults and strings override', async () => {
    const el = await fixture<PrismFileUpload>(basic(), { lang: 'it' });
    expect(part(el, 'prompt').textContent).toContain('Trascina i file qui');
    expect(triggerBtn(el).textContent?.trim()).toBe('Scegli file');

    await setProps(el, { strings: { dropPrompt: 'Carica documenti' } });
    expect(part(el, 'prompt').textContent).toContain('Carica documenti');
  });

  it('AC-FILE-UPLOAD-12 live announcements via PrismAnnouncer on add and remove', async () => {
    const el = await fixture<PrismFileUpload>(basic());
    const f1 = makeFile('notes.txt', 'abc');
    dispatchPick(el, [f1]);
    await waitForAnnouncement(/1 file selected/i);

    await setProps(el, { files: [f1] });
    const removeBtn = el.shadowRoot!.querySelector<HTMLButtonElement>('[part="remove-button"]')!;
    await userEvent.click(removeBtn);
    await waitForAnnouncement(/Removed notes\.txt/i);
  });

  it('AC-FILE-UPLOAD-13 setting files via property emits no events; accept, multiple, capture reach native input', async () => {
    const el = await fixture<PrismFileUpload>(
      html`<prism-file-upload label="Photo" accept="image/*" capture="environment" multiple></prism-file-upload>`,
    );
    const input = nativeInput(el);
    expect(input.accept).toBe('image/*');
    expect(input.multiple).toBe(true);
    expect(input.getAttribute('capture')).toBe('environment');

    const rec = recordEvents();
    await setProps(el, { files: [makeFile('a.png', '1', 'image/png')] });
    expect(rec.count(EV.change) + rec.count('input') + rec.count('change')).toBe(0);
  });
});
