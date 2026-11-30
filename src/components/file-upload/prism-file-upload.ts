import { html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PrismElement } from '../../core/prism-element.js';
import { FormAssociatedMixin, type PrismValidationResult } from '../../core/mixins/form-associated.js';
import { FocusableMixin } from '../../core/mixins/focusable.js';
import { HasSlotController } from '../../core/controllers/has-slot-controller.js';
import { IdController } from '../../core/controllers/id-controller.js';
import { ValidationController } from '../../core/controllers/validation-controller.js';
import { LocalizeController } from '../../core/i18n/localize-controller.js';
import { formatString } from '../../core/i18n/i18n.js';
import { AriaMirror } from '../../core/a11y/aria-mirror.js';
import { PrismAnnouncer } from '../../core/a11y/announcer.js';
import '../icon/define.js';
import styles from './prism-file-upload.css?inline';

export type PrismFileUploadStatus = 'pending' | 'uploading' | 'done' | 'failed';

export interface PrismFileState {
  status: PrismFileUploadStatus;
  /** Upload progress percentage (0–100). Omit for indeterminate progress while uploading. */
  progress?: number;
  /** Optional status or error message displayed for this file. */
  message?: string;
}

export type PrismFileRejectionReason = 'type' | 'size' | 'count';

export interface PrismFileRejection {
  file: File;
  reason: PrismFileRejectionReason;
}

export type PrismFileUploadChangeReason = 'pick' | 'drop' | 'paste' | 'remove' | 'reset';

export interface PrismFileUploadStrings {
  dropPrompt: string;
  dropPromptSingle: string;
  chooseFiles: string;
  chooseFile: string;
  dropActive: string;
  removeFile: string;
  fileListLabel: string;
  statusPending: string;
  statusUploading: string;
  statusUploadingIndeterminate: string;
  statusDone: string;
  statusFailed: string;
  addedAnnouncement: string;
  removedAnnouncement: string;
  rejectedAnnouncement: string;
  requiredMessage: string;
}

const DEFAULT_STRINGS_EN: PrismFileUploadStrings = {
  dropPrompt: 'Drop files here or choose files',
  dropPromptSingle: 'Drop a file here or choose a file',
  chooseFiles: 'Choose files',
  chooseFile: 'Choose file',
  dropActive: 'Drop files to add',
  removeFile: 'Remove {name}',
  fileListLabel: 'Selected files',
  statusPending: 'Pending',
  statusUploading: 'Uploading {progress}%',
  statusUploadingIndeterminate: 'Uploading…',
  statusDone: 'Uploaded',
  statusFailed: 'Upload failed',
  addedAnnouncement: '{count, plural, one {# file selected} other {# files selected}}',
  removedAnnouncement: 'Removed {name}',
  rejectedAnnouncement: '{count, plural, one {# file rejected} other {# files rejected}}',
  requiredMessage: 'Please select a file',
};

const DEFAULT_STRINGS_IT: PrismFileUploadStrings = {
  dropPrompt: 'Trascina i file qui o scegli file',
  dropPromptSingle: 'Trascina un file qui o scegli un file',
  chooseFiles: 'Scegli file',
  chooseFile: 'Scegli file',
  dropActive: 'Rilascia i file per aggiungerli',
  removeFile: 'Rimuovi {name}',
  fileListLabel: 'File selezionati',
  statusPending: 'In attesa',
  statusUploading: 'Caricamento {progress}%',
  statusUploadingIndeterminate: 'Caricamento…',
  statusDone: 'Caricato',
  statusFailed: 'Caricamento non riuscito',
  addedAnnouncement: '{count, plural, one {# file selezionato} other {# file selezionati}}',
  removedAnnouncement: 'Rimosso {name}',
  rejectedAnnouncement: '{count, plural, one {# file rifiutato} other {# file rifiutati}}',
  requiredMessage: 'Seleziona un file',
};

function matchesAccept(file: File, accept: string): boolean {
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const fileName = file.name.toLowerCase();
  const fileType = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token === '*' || token === '*/*') return true;
    if (token.startsWith('.')) return fileName.endsWith(token);
    if (token.endsWith('/*')) return fileType.startsWith(token.slice(0, -1));
    return fileType === token;
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

const UPLOAD_ICON = html`<svg
  class="dropzone-icon"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
  <polyline points="17 8 12 3 7 8"></polyline>
  <line x1="12" x2="12" y1="3" y2="15"></line>
</svg>`;

const FILE_ICON = html`<svg
  class="file-icon"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path>
  <path d="M14 2v4a2 2 0 0 0 2 2h4"></path>
</svg>`;

/**
 * Controlled, form-associated file upload field. Uploads nothing itself: displays the `files` and per-file
 * `fileStates` owned by the application, validates additions against `accept`, `max-size`, and `max-files`,
 * and emits `prism-change` / `prism-remove` requests.
 *
 * @summary Accessible glass file upload field.
 * @slot - Custom drop zone prompt content.
 * @slot label - Field label (instead of `label`).
 * @slot icon - Custom drop zone icon.
 * @slot help-text - Help text (instead of `help-text`).
 * @fires prism-change - Proposed file list (`{ files, previousFiles, added, removed, rejected, reason }`).
 * @fires prism-remove - Single file removal requested (`{ file }`).
 * @fires prism-invalid - Validation failed on submit or reportValidity.
 * @csspart form-control - Outer wrapper.
 * @csspart label - Field label.
 * @csspart required-indicator - Required asterisk.
 * @csspart dropzone - Drag-and-drop container (absent when `no-dropzone` is set).
 * @csspart prompt - Drop zone prompt text wrapper.
 * @csspart trigger - Button that opens the native file picker.
 * @csspart file-list - List of selected files.
 * @csspart file-item - Single file row.
 * @csspart file-name - File name text.
 * @csspart file-size - Formatted file size text.
 * @csspart file-status - Per-file status text/icon.
 * @csspart progress - Self-contained per-file progress bar track.
 * @csspart progress-fill - Self-contained per-file progress bar fill.
 * @csspart remove-button - Button to request removing a single file.
 * @csspart help-text - Help text.
 * @csspart error-text - Error text.
 * @csspart error-icon - Error icon.
 * @cssprop --prism-file-upload-bg - Drop zone background.
 * @cssprop --prism-file-upload-border-color - Drop zone border colour.
 * @cssprop --prism-file-upload-border-color-hover - Drop zone hover border colour.
 * @cssprop --prism-file-upload-border-color-drag - Drop zone active drag border colour.
 * @cssprop --prism-file-upload-radius - Border radius.
 * @cssprop --prism-file-upload-padding - Drop zone padding.
 * @cssprop --prism-file-upload-gap - Spacing between elements.
 */
export class PrismFileUpload extends FocusableMixin(FormAssociatedMixin(PrismElement)) {
  static override tagName = 'prism-file-upload';
  static override styles = [PrismElement.styles, unsafeCSS(styles)];

  /** Field label. */
  @property() label = '';
  /** Controlled list of selected files, owned by the consumer. */
  @property({ attribute: false }) files: File[] = [];
  /** Controlled per-file upload states, owned by the consumer. */
  @property({ attribute: false }) fileStates: Map<File, PrismFileState> = new Map();
  /** Comma-separated accepted MIME types, wildcards (`image/*`), or extensions (`.pdf`). */
  @property() accept = '';
  /** Allow selecting multiple files. */
  @property({ type: Boolean, reflect: true }) multiple = false;
  /** Maximum number of files allowed (`0` = unlimited). */
  @property({ type: Number, attribute: 'max-files' }) maxFiles = 0;
  /** Maximum size per file in bytes (`0` = unlimited). */
  @property({ type: Number, attribute: 'max-size' }) maxSize = 0;
  /** Media capture hint forwarded to the native file input (`user` | `environment`). */
  @property() capture = '';
  /** Render a compact trigger button without the drag-and-drop zone. */
  @property({ type: Boolean, reflect: true, attribute: 'no-dropzone' }) noDropzone = false;
  @property({ attribute: 'help-text' }) helpText = '';
  @property({ attribute: 'error-text' }) errorText = '';
  /** Localized drop zone and status string overrides. */
  @property({ attribute: false }) strings: Partial<PrismFileUploadStrings> = {};

  readonly validation = new ValidationController(this, () => this.internals);
  private readonly slots = new HasSlotController(this, ['label', 'help-text', 'icon', '[default]']);
  private readonly ids = new IdController(this);
  private readonly localize = new LocalizeController(this);
  private readonly mirror = new AriaMirror(this, () => this.internals);

  /** Ephemeral drag-over state. */
  @state() private isDragging = false;
  private dragDepth = 0;
  private pendingRemoveFocusIndex: number | null = null;

  private get inputEl(): HTMLInputElement | null {
    return this.renderRoot?.querySelector<HTMLInputElement>('input[type="file"]') ?? null;
  }

  private get triggerEl(): HTMLButtonElement | null {
    return this.renderRoot?.querySelector<HTMLButtonElement>('[data-focus-target]') ?? null;
  }

  private str(key: keyof PrismFileUploadStrings, values?: Record<string, string | number>): string {
    const lang = this.localize.lang.toLowerCase();
    const defaults = lang.startsWith('it') ? DEFAULT_STRINGS_IT : DEFAULT_STRINGS_EN;
    const template = this.strings[key] ?? defaults[key];
    return formatString(template, values, this.localize.lang);
  }

  protected override formValue(): FormData | null {
    if (!this.name || this.files.length === 0) return null;
    const fd = new FormData();
    for (const file of this.files) fd.append(this.name, file);
    return fd;
  }

  protected override validate(): PrismValidationResult {
    const anchor = this.triggerEl ?? undefined;
    if (this.required && this.files.length === 0) {
      return { flags: { valueMissing: true }, message: this.str('requiredMessage'), anchor };
    }
    return { flags: {}, message: '', anchor };
  }

  protected override resetToDefault(): void {
    this.validation.reset();
    const previousFiles = [...this.files];
    this.emitChange('files', [], {
      reason: 'reset',
      native: false,
      detail: {
        files: [],
        previousFiles,
        added: [],
        removed: previousFiles,
        rejected: [],
      },
    });
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('files') && this.pendingRemoveFocusIndex !== null) {
      const idx = this.pendingRemoveFocusIndex;
      this.pendingRemoveFocusIndex = null;
      const buttons = this.renderRoot?.querySelectorAll<HTMLButtonElement>('.remove-button');
      if (buttons && buttons.length > 0) {
        const nextBtn = buttons[Math.min(idx, buttons.length - 1)];
        nextBtn?.focus();
      } else {
        this.triggerEl?.focus();
      }
    }
  }

  private openPicker(): void {
    if (this.isDisabled || this.readonly) return;
    this.inputEl?.click();
  }

  private readonly onTriggerClick = (): void => {
    this.openPicker();
  };

  private readonly onNativeChange = (event: Event): void => {
    event.stopPropagation();
    const input = event.target as HTMLInputElement;
    const incoming = Array.from(input.files ?? []);
    // Reset native input so selecting the same file again triggers change and state stays controlled.
    input.value = '';
    if (incoming.length > 0) this.proposeIncoming(incoming, 'pick');
  };

  private readonly onDragEnter = (event: DragEvent): void => {
    if (this.isDisabled || this.readonly) return;
    event.preventDefault();
    this.dragDepth += 1;
    this.isDragging = true;
  };

  private readonly onDragOver = (event: DragEvent): void => {
    if (this.isDisabled || this.readonly) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  private readonly onDragLeave = (event: DragEvent): void => {
    if (this.isDisabled || this.readonly) return;
    event.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.isDragging = false;
  };

  private readonly onDrop = (event: DragEvent): void => {
    if (this.isDisabled || this.readonly) return;
    event.preventDefault();
    this.dragDepth = 0;
    this.isDragging = false;
    const incoming = Array.from(event.dataTransfer?.files ?? []);
    if (incoming.length > 0) this.proposeIncoming(incoming, 'drop');
  };

  private readonly onPaste = (event: ClipboardEvent): void => {
    if (this.isDisabled || this.readonly) return;
    const incoming = Array.from(event.clipboardData?.files ?? []);
    if (incoming.length === 0) return;
    event.preventDefault();
    this.proposeIncoming(incoming, 'paste');
  };

  private proposeIncoming(incoming: File[], reason: 'pick' | 'drop' | 'paste'): void {
    const previousFiles = [...this.files];
    const validCandidates: File[] = [];
    const rejected: PrismFileRejection[] = [];

    for (const file of incoming) {
      if (this.accept && !matchesAccept(file, this.accept)) {
        rejected.push({ file, reason: 'type' });
        continue;
      }
      if (this.maxSize > 0 && file.size > this.maxSize) {
        rejected.push({ file, reason: 'size' });
        continue;
      }
      validCandidates.push(file);
    }

    let added: File[] = [];
    let removed: File[] = [];
    let proposed: File[] = previousFiles;

    if (!this.multiple) {
      if (validCandidates.length > 0) {
        const first = validCandidates[0];
        if (first) {
          added = [first];
          removed = previousFiles;
          proposed = [first];
        }
        for (let i = 1; i < validCandidates.length; i += 1) {
          const extra = validCandidates[i];
          if (extra) rejected.push({ file: extra, reason: 'count' });
        }
      }
    } else {
      const limit = this.maxFiles > 0 ? Math.max(0, this.maxFiles - previousFiles.length) : Infinity;
      for (const file of validCandidates) {
        if (added.length < limit) {
          added.push(file);
        } else {
          rejected.push({ file, reason: 'count' });
        }
      }
      proposed = added.length > 0 ? [...previousFiles, ...added] : previousFiles;
    }

    if (added.length === 0 && rejected.length === 0) return;

    this.validation.markTouched();
    this.emitChange('files', proposed, {
      reason,
      detail: {
        files: proposed,
        previousFiles,
        added,
        removed,
        rejected,
      },
    });

    const parts: string[] = [];
    if (added.length > 0) parts.push(this.str('addedAnnouncement', { count: added.length }));
    if (rejected.length > 0) parts.push(this.str('rejectedAnnouncement', { count: rejected.length }));
    if (parts.length > 0) {
      PrismAnnouncer.announce(parts.join('. '), {
        politeness: rejected.length > 0 && added.length === 0 ? 'assertive' : 'polite',
      });
    }
  }

  private requestRemove(file: File, index: number): void {
    if (this.isDisabled || this.readonly) return;
    const previousFiles = [...this.files];
    const proposed = previousFiles.filter((f) => f !== file);
    this.pendingRemoveFocusIndex = index;
    this.validation.markTouched();
    this.emit('prism-remove', { file });
    this.emitChange('files', proposed, {
      reason: 'remove',
      detail: {
        files: proposed,
        previousFiles,
        added: [],
        removed: [file],
        rejected: [],
      },
    });
    PrismAnnouncer.announce(this.str('removedAnnouncement', { name: file.name }));
  }

  private renderFileStatus(state: PrismFileState | undefined): TemplateResult | typeof nothing {
    if (!state) return nothing;
    if (state.status === 'done') {
      return html`<span part="file-status" class="file-status status-done">
        <prism-icon name="prism:circle-check"></prism-icon> <span>${state.message ?? this.str('statusDone')}</span>
      </span>`;
    }
    if (state.status === 'failed') {
      return html`<span part="file-status" class="file-status status-failed">
        <prism-icon name="prism:alert"></prism-icon> <span>${state.message ?? this.str('statusFailed')}</span>
      </span>`;
    }
    if (state.status === 'uploading') {
      const label =
        state.message ??
        (typeof state.progress === 'number'
          ? this.str('statusUploading', { progress: Math.round(Math.min(100, Math.max(0, state.progress))) })
          : this.str('statusUploadingIndeterminate'));
      return html`<span part="file-status" class="file-status status-uploading">${label}</span>`;
    }
    if (state.message) {
      return html`<span part="file-status" class="file-status status-pending">${state.message}</span>`;
    }
    return nothing;
  }

  private renderFileProgress(file: File, state: PrismFileState | undefined): TemplateResult | typeof nothing {
    if (!state || state.status !== 'uploading') return nothing;
    const hasProgress = typeof state.progress === 'number' && Number.isFinite(state.progress);
    const value = hasProgress ? Math.min(100, Math.max(0, state.progress as number)) : undefined;
    return html`<div
      part="progress"
      class="progress"
      role="progressbar"
      aria-label=${file.name}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow=${ifDefined(value !== undefined ? String(Math.round(value)) : undefined)}
      ?data-indeterminate=${value === undefined}
    >
      <div
        part="progress-fill"
        class="progress-fill prism-progress-fill"
        style=${value !== undefined ? `inline-size: ${value}%` : ''}
      ></div>
    </div>`;
  }

  private renderFileItem(file: File, index: number): TemplateResult {
    const fileState = this.fileStates?.get(file);
    const status = fileState?.status ?? 'pending';
    return html`<li part="file-item" class="file-item prism-glass" data-status=${status}>
      <div class="file-row">
        ${FILE_ICON}
        <div class="file-meta">
          <div class="file-header">
            <span part="file-name" class="file-name">${file.name}</span>
            <span part="file-size" class="file-size">${formatFileSize(file.size)}</span>
          </div>
          ${this.renderFileStatus(fileState)}
        </div>
        <button
          type="button"
          part="remove-button"
          class="remove-button prism-focusable"
          ?disabled=${this.isDisabled || this.readonly}
          aria-label=${this.str('removeFile', { name: file.name })}
          @click=${() => this.requestRemove(file, index)}
        >
          <prism-icon name="prism:x"></prism-icon>
        </button>
      </div>
      ${this.renderFileProgress(file, fileState)}
    </li>`;
  }

  override render(): TemplateResult {
    const hasLabel = !!this.label || this.slots.test('label');
    const hasHelp = !!this.helpText || this.slots.test('help-text');
    const showError = this.validation.showError && !!this.errorText;
    const promptText = this.isDragging
      ? this.str('dropActive')
      : this.multiple
        ? this.str('dropPrompt')
        : this.str('dropPromptSingle');
    const triggerText = this.multiple ? this.str('chooseFiles') : this.str('chooseFile');
    const describedBy = [
      !this.noDropzone && this.ids.id('prompt'),
      hasHelp && this.ids.id('help'),
      showError && this.ids.id('error'),
    ]
      .filter(Boolean)
      .join(' ');

    const triggerButton = html`<button
      type="button"
      part="trigger"
      class="trigger prism-button prism-control prism-focusable"
      id=${this.ids.id('trigger')}
      data-focus-target
      ?disabled=${this.isDisabled}
      aria-label=${ifDefined(!hasLabel && this.mirror.hostLabel ? this.mirror.hostLabel : undefined)}
      aria-describedby=${ifDefined(describedBy || undefined)}
      aria-invalid=${this.validation.showError ? 'true' : 'false'}
      @click=${this.onTriggerClick}
    >
      ${triggerText}
    </button>`;

    return html`<div part="form-control" class="form-control" @paste=${this.onPaste}>
      <label part="label" class="label" id=${this.ids.id('label')} for=${this.ids.id('trigger')} ?hidden=${!hasLabel}>
        <slot name="label">${this.label}</slot>
        ${this.required ? html`<span part="required-indicator" class="required" aria-hidden="true">*</span>` : nothing}
      </label>
      <input
        class="native-input"
        type="file"
        hidden
        accept=${ifDefined(this.accept || undefined)}
        ?multiple=${this.multiple}
        capture=${ifDefined(this.capture || undefined)}
        ?disabled=${this.isDisabled}
        @change=${this.onNativeChange}
      />
      ${
        this.noDropzone
          ? html`<div class="compact-row" ?data-invalid=${this.validation.showError}>${triggerButton}</div>`
          : html`<div
              part="dropzone"
              class="dropzone prism-field prism-glass"
              ?data-dragging=${this.isDragging}
              ?data-invalid=${this.validation.showError}
              ?data-disabled=${this.isDisabled}
              @dragenter=${this.onDragEnter}
              @dragover=${this.onDragOver}
              @dragleave=${this.onDragLeave}
              @drop=${this.onDrop}
            >
              <span class="icon-wrap" aria-hidden="true"> <slot name="icon">${UPLOAD_ICON}</slot> </span>
              <div part="prompt" class="prompt" id=${this.ids.id('prompt')}><slot>${promptText}</slot></div>
              ${triggerButton}
            </div>`
      }
      ${
        this.files.length > 0
          ? html`<ul part="file-list" class="file-list" aria-label=${this.str('fileListLabel')}>
              ${this.files.map((file, idx) => this.renderFileItem(file, idx))}
            </ul>`
          : nothing
      }
      <div class="messages">
        <div part="error-text" class="error" id=${this.ids.id('error')} ?hidden=${!showError}>
          <prism-icon name="prism:alert" part="error-icon"></prism-icon><span>${this.errorText}</span>
        </div>
        <div part="help-text" class="help" id=${this.ids.id('help')} ?hidden=${!hasHelp}>
          <slot name="help-text">${this.helpText}</slot>
        </div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'prism-file-upload': PrismFileUpload;
  }
}
