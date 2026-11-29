import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../../components/datatable/define.js';
import type { PrismColumn, PrismDatatable, PrismSort } from '../../components/datatable/prism-datatable.js';

type Order = { id: string; customer: string; city: string; total: number; status: string; date: string };
const CITIES = ['Roma', 'Milano', 'Napoli', 'Torino', 'Bologna'];
const STATUS = ['Paid', 'Pending', 'Refunded'];
const DATA: Order[] = Array.from({ length: 87 }, (_, i) => ({
  id: `ord-${i + 1}`,
  customer: `Customer ${String(i + 1).padStart(2, '0')}`,
  city: CITIES[i % CITIES.length]!,
  total: Math.round(((i * 37) % 500) + 20),
  status: STATUS[i % STATUS.length]!,
  date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
}));

const COLUMNS: PrismColumn<Order>[] = [
  { key: 'customer', header: 'Customer', sortable: true, primary: true, filter: 'text' },
  {
    key: 'city',
    header: 'City',
    sortable: true,
    filter: 'select',
    filterOptions: CITIES.map((c) => ({ value: c, label: c })),
    priority: 2,
  },
  { key: 'total', header: 'Total (€)', sortable: true, align: 'end', filter: 'range' },
  {
    key: 'status',
    header: 'Status',
    filter: 'select',
    filterOptions: STATUS.map((s) => ({ value: s, label: s })),
    priority: 3,
  },
  { key: 'date', header: 'Date', sortable: true, filter: 'date', priority: 3 },
];

type Query = { sort: PrismSort[]; filters: Record<string, unknown>; search: string; page: number; pageSize: number };

/** The owner's logic (app or server), never inside the component. */
function applyQuery(q: Query) {
  let rows = DATA.filter((r) => {
    if (q.search && !Object.values(r).some((v) => String(v).toLowerCase().includes(q.search.toLowerCase())))
      return false;
    for (const [k, v] of Object.entries(q.filters)) {
      const cell = r[k as keyof Order];
      if (v && typeof v === 'object') {
        const { min, max } = v as { min?: number; max?: number };
        if (min !== undefined && Number(cell) < min) return false;
        if (max !== undefined && Number(cell) > max) return false;
      } else if (k === 'customer' && !String(cell).toLowerCase().includes(String(v).toLowerCase())) return false;
      else if (k !== 'customer' && String(cell) !== String(v)) return false;
    }
    return true;
  });
  for (const s of [...q.sort].reverse())
    rows = [...rows].sort((a, b) => {
      const x = a[s.column as keyof Order];
      const y = b[s.column as keyof Order];
      const c = typeof x === 'number' ? x - (y as number) : String(x).localeCompare(String(y));
      return s.direction === 'descending' ? -c : c;
    });
  const start = (q.page - 1) * q.pageSize;
  return { rows: rows.slice(start, start + q.pageSize), total: rows.length };
}

/** Wires every request of a table to `applyQuery` (optionally through a fake server with latency). */
function bind(el: PrismDatatable<Order>, latency = 0) {
  let controller: AbortController | undefined;
  const load = (q: Query) => {
    Object.assign(el, { sort: q.sort, filters: q.filters, search: q.search, page: q.page, pageSize: q.pageSize });
    controller?.abort();
    const c = (controller = new AbortController());
    const done = () => {
      if (c.signal.aborted) return;
      const { rows, total } = applyQuery(q);
      Object.assign(el, { rows, totalRows: total, loading: false });
    };
    if (!latency) return done();
    el.loading = true;
    setTimeout(done, latency);
  };
  const onQuery = (e: Event) => load((e as CustomEvent<{ query: Query }>).detail.query);
  for (const name of ['prism-sort-change', 'prism-filter-change', 'prism-page-change', 'prism-page-size-change'])
    el.addEventListener(name, onQuery);
  el.addEventListener('prism-selection-change', (e) => {
    const d = (e as CustomEvent<{ selected: string[]; allPagesSelected: boolean }>).detail;
    el.selected = d.selected;
    el.allPagesSelected = d.allPagesSelected;
  });
  el.addEventListener('prism-open-request', () => (el.filtersOpen = true));
  el.addEventListener('prism-close-request', () => (el.filtersOpen = false));
  load({ sort: [], filters: {}, search: '', page: 1, pageSize: 10 });
}

/**
 * Controlled, presentational data table: it shows exactly the `rows` it receives and every interaction is a
 * request with the proposed query (`detail.query`). Here the story is the owner: it sorts, filters and pages in
 * memory (or through a fake server with latency) and sets the properties back.
 */
const meta: Meta = {
  title: 'Components/Datatable',
  component: 'prism-datatable',
  tags: ['autodocs'],
  args: { density: 'comfortable', striped: false, responsive: 'auto' },
  argTypes: {
    density: { control: 'select', options: ['compact', 'comfortable', 'spacious'] },
    responsive: { control: 'select', options: ['scroll', 'cards', 'priority', 'auto'] },
    striped: { control: 'boolean' },
  },
  render: (a) =>
    html`<prism-datatable
      caption="Orders"
      selection="multiple"
      global-search
      sticky-header
      density=${a['density']}
      responsive=${a['responsive']}
      ?striped=${a['striped']}
      page-sizes="10,25,50"
      .columns=${COLUMNS}
    ></prism-datatable>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDatatable<Order>>('prism-datatable')!;
    if (!el.rows.length) bind(el);
    await el.updateComplete;
    await expect(el.shadowRoot!.querySelector('caption')!.textContent!.trim()).toBe('Orders');
  },
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};

export const FakeServer: Story = {
  render: () =>
    html`<prism-datatable caption="Orders (server, 600 ms)" global-search .columns=${COLUMNS}></prism-datatable>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDatatable<Order>>('prism-datatable')!;
    bind(el, 600);
    await expect(el.loading).toBe(true);
  },
};

export const Cards: Story = {
  render: () =>
    html`<div style="max-inline-size: 360px">
      <prism-datatable caption="Orders" responsive="cards" selection="multiple" .columns=${COLUMNS}></prism-datatable>
    </div>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDatatable<Order>>('prism-datatable')!;
    bind(el);
    await el.updateComplete;
    await expect(el.shadowRoot!.querySelector('[part="card-list"]')).not.toBeNull();
  },
};

export const GridEditing: Story = {
  render: () =>
    html`<prism-datatable
      caption="Editable orders"
      interaction="grid"
      .columns=${COLUMNS.map((c) => ({ ...c, editable: c.key === 'customer' }))}
      @prism-cell-change=${(e: CustomEvent<{ rowKey: string; columnKey: string; value: string }>) => {
        const el = e.currentTarget as PrismDatatable<Order>;
        el.rows = el.rows.map((r) => (r.id === e.detail.rowKey ? { ...r, [e.detail.columnKey]: e.detail.value } : r));
      }}
    ></prism-datatable>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<PrismDatatable<Order>>('prism-datatable')!;
    bind(el);
    await el.updateComplete;
    await expect(el.shadowRoot!.querySelector('table')!.getAttribute('role')).toBe('grid');
  },
};

export const States: Story = {
  render: () =>
    html`<div style="display: grid; gap: 1rem">
      <prism-datatable caption="Loading" loading .columns=${COLUMNS}></prism-datatable>
      <prism-datatable caption="Empty" .columns=${COLUMNS}></prism-datatable>
      <prism-datatable caption="No results" .columns=${COLUMNS} .filters=${{ city: 'Roma' }}></prism-datatable>
      <prism-datatable caption="Error" error-text="The server did not answer." .columns=${COLUMNS}></prism-datatable>
    </div>`,
  play: async () => {},
};
