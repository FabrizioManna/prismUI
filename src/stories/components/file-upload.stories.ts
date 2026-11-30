import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/file-upload/define.js';
import type { PrismFileState, PrismFileUpload } from '../../components/file-upload/prism-file-upload.js';

/**
 * Controlled, form-associated glass file upload field. Uploads nothing itself: the application owns `files`
 * and `fileStates`, listens to `prism-change` / `prism-remove`, and drives any upload workflow externally.
 */
const meta: Meta = {
  title: 'Components/File Upload',
  component: 'prism-file-upload',
  tags: ['autodocs'],
  args: {
    label: 'Attachments',
    accept: '',
    multiple: true,
    maxFiles: 5,
    maxSize: 5 * 1024 * 1024,
    noDropzone: false,
    disabled: false,
    required: false,
    invalid: false,
    helpText: 'Up to 5 files, 5 MB each.',
    errorText: '',
  },
  render: (a) =>
    html`<prism-file-upload
      label=${a['label']}
      accept=${a['accept']}
      ?multiple=${a['multiple']}
      max-files=${a['maxFiles']}
      max-size=${a['maxSize']}
      ?no-dropzone=${a['noDropzone']}
      ?disabled=${a['disabled']}
      ?required=${a['required']}
      ?invalid=${a['invalid']}
      help-text=${a['helpText']}
      error-text=${a['errorText']}
      @prism-change=${(e: CustomEvent<{ files: File[] }>) => {
        (e.currentTarget as PrismFileUpload).files = e.detail.files;
      }}
    ></prism-file-upload>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismFileUpload>('prism-file-upload')!;
    await expect(el.shadowRoot!.querySelector('[part="dropzone"]')).not.toBeNull();
    await expect(el.shadowRoot!.querySelector('[part="trigger"]')).not.toBeNull();
  },
};

/** Compact button-only variant without a drag-and-drop zone. */
export const NoDropzone: Story = {
  args: { label: 'Resume', multiple: false, noDropzone: true, accept: '.pdf,.docx', helpText: 'PDF or DOCX' },
};

/** Displays per-file upload states (`pending`, `uploading`, `done`, `failed`) owned by the application. */
export const UploadStates: Story = {
  render: () => {
    const f1 = new File(['x'.repeat(2400)], 'architecture-spec.pdf', { type: 'application/pdf' });
    const f2 = new File(['x'.repeat(85000)], 'hero-banner.png', { type: 'image/png' });
    const f3 = new File(['x'.repeat(12000)], 'release-notes.md', { type: 'text/markdown' });
    const f4 = new File(['x'.repeat(51200)], 'archive.zip', { type: 'application/zip' });
    const fileStates = new Map<File, PrismFileState>([
      [f1, { status: 'done' }],
      [f2, { status: 'uploading', progress: 64 }],
      [f3, { status: 'uploading' }],
      [f4, { status: 'failed', message: 'Server returned 413 Payload Too Large' }],
    ]);
    return html`<prism-file-upload
      label="Project files"
      multiple
      .files=${[f1, f2, f3, f4]}
      .fileStates=${fileStates}
      @prism-change=${(e: CustomEvent<{ files: File[] }>) => {
        (e.currentTarget as PrismFileUpload).files = e.detail.files;
      }}
    ></prism-file-upload>`;
  },
};

/** Invalid state with error message. */
export const Invalid: Story = {
  args: {
    label: 'Identity document',
    required: true,
    invalid: true,
    errorText: 'Please attach a valid PDF or image.',
    accept: 'image/*,.pdf',
  },
};
