import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/pagination/define.js';
import type { PrismPagination } from '../../components/pagination/prism-pagination.js';

const applyPage = (e: CustomEvent<{ page: number }>) => ((e.currentTarget as PrismPagination).page = e.detail.page);
const applySize = (e: CustomEvent<{ pageSize: number; page: 1 }>) => {
  const el = e.currentTarget as PrismPagination;
  el.pageSize = e.detail.pageSize;
  el.page = e.detail.page;
};

/**
 * Controlled pagination: controls emit `prism-page-change { page, previousPage }`, the rows-per-page selector
 * `prism-page-size-change { pageSize, previousPageSize, page: 1 }`; the owner sets `page` / `page-size` (here
 * inline). Below `sm` it becomes "‹ Page 3 of 12 ›".
 */
const meta: Meta = {
  title: 'Components/Pagination',
  component: 'prism-pagination',
  tags: ['autodocs'],
  args: { variant: 'full', siblingCount: 1, showFirstLast: false },
  argTypes: {
    variant: { control: 'select', options: ['full', 'simple'] },
    siblingCount: { control: { type: 'number', min: 0, max: 3 } },
    showFirstLast: { control: 'boolean' },
  },
  render: (a) =>
    html`<prism-pagination
      page="5"
      total-items="240"
      page-size="20"
      variant=${a['variant']}
      sibling-count=${a['siblingCount']}
      ?show-first-last=${a['showFirstLast']}
      @prism-page-change=${applyPage}
    ></prism-pagination>`,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismPagination>('prism-pagination')!;
    await expect(el.shadowRoot!.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('5');
  },
};

/** Rows per page and "Go to page": a size change asks for page 1; an out-of-range jump emits `prism-invalid`. */
export const WithControls: Story = {
  render: () =>
    html`<prism-pagination
      page="3"
      total-items="240"
      page-size="20"
      page-sizes="10,20,50"
      show-jump
      show-summary
      @prism-page-change=${applyPage}
      @prism-page-size-change=${applySize}
    ></prism-pagination>`,
};

/** Real links from `href-template`; the owner acts as an SPA router and cancels `prism-navigate`. */
export const Links: Story = {
  render: () =>
    html`<prism-pagination
      page="2"
      page-count="8"
      href-template="#page={page}"
      @prism-page-change=${applyPage}
      @prism-navigate=${(e: Event) => e.preventDefault()}
    ></prism-pagination>`,
};
