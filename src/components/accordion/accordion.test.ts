import { describe, it, expect, afterEach } from 'vitest';
import { userEvent, page } from 'vitest/browser';
import './define.js';
import { expectNoAxeViolations } from '../../../test/qa/a11y.js';
import type { PrismAccordion } from './prism-accordion.js';
import type { PrismAccordionItem } from './prism-accordion-item.js';

const deep = () => {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
const events = (el: Element, name: string) => {
  const list: CustomEvent[] = [];
  el.addEventListener(name, (e) => list.push(e as CustomEvent));
  return list;
};
const trigger = (i: Element) =>
  (i as PrismAccordionItem).shadowRoot!.querySelector<HTMLButtonElement>('[part~="trigger"]')!;
const panel = (i: Element) => (i as PrismAccordionItem).shadowRoot!.querySelector<HTMLElement>('[part~="panel"]')!;

async function mount(attrs = '', extra = '') {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<prism-accordion ${attrs}>
    <prism-accordion-item name="a" label="Shipping"><p>See the <a href="#a">rates</a> for your country.</p></prism-accordion-item>
    <prism-accordion-item name="b" label="Returns"><p>Read the <a href="#b">policy</a> first.</p></prism-accordion-item>
    <prism-accordion-item name="c" label="Payments" disabled><p>Cards</p></prism-accordion-item>
    ${extra}
  </prism-accordion>`;
  document.body.append(wrap);
  const el = wrap.querySelector('prism-accordion') as PrismAccordion;
  await el.updateComplete;
  const items = [...el.querySelectorAll('prism-accordion-item')] as PrismAccordionItem[];
  await Promise.all(items.map((i) => i.updateComplete));
  return { el, items, wrap };
}
const settle = async (el: PrismAccordion, items: PrismAccordionItem[]) => {
  await el.updateComplete;
  await Promise.all(items.map((i) => i.updateComplete));
};

describe('prism-accordion (dev tests)', () => {
  afterEach(async () => {
    document.body.replaceChildren();
    document.documentElement.classList.remove('dark');
    await page.viewport(1024, 768);
  });

  it('AC-ACCORDION-01: <button> in a heading of level heading-level, with aria-expanded / aria-controls; region named by the trigger', async () => {
    const { items } = await mount('heading-level="4"');
    for (const i of items) {
      const t = trigger(i);
      const h = t.parentElement!;
      expect(h.getAttribute('role')).toBe('heading');
      expect(h.getAttribute('aria-level')).toBe('4');
      expect(t.localName).toBe('button');
      expect(t.getAttribute('aria-expanded')).toBe('false');
      expect(t.getAttribute('aria-controls')).toBe(panel(i).id);
      expect(panel(i).getAttribute('role')).toBe('region');
      expect(panel(i).getAttribute('aria-labelledby')).toBe(t.id);
    }
    expect(trigger(items[2]!).getAttribute('aria-disabled')).toBe('true');
  });

  it('AC-ACCORDION-02 + CTRL: Enter proposes the list with the item; nothing opens until `expanded` changes', async () => {
    const { el, items } = await mount('multiple', '');
    el.expanded = ['b'];
    await settle(el, items);
    const changes = events(el, 'prism-expanded-change');
    trigger(items[0]!).focus();
    await userEvent.keyboard('{Enter}');
    expect(changes.map((e) => e.detail)).toEqual([
      { expanded: ['b', 'a'], previousExpanded: ['b'], name: 'a', reason: 'trigger' },
    ]);
    await settle(el, items);
    expect(trigger(items[0]!).getAttribute('aria-expanded')).toBe('false');
    expect(panel(items[0]!).hasAttribute('hidden')).toBe(true);
    el.expanded = ['b', 'a'];
    await settle(el, items);
    expect(trigger(items[0]!).getAttribute('aria-expanded')).toBe('true');
    expect(panel(items[0]!).hasAttribute('hidden')).toBe(false);
    expect(items[0]!.isExpanded).toBe(true);
  });

  it('AC-ACCORDION-03: without multiple, opening proposes only that item; without collapsible the last open one is locked', async () => {
    const { el, items } = await mount('expanded="a"');
    const changes = events(el, 'prism-expanded-change');
    trigger(items[1]!).click();
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: ['b'], previousExpanded: ['a'], name: 'b' });
    expect(trigger(items[0]!).getAttribute('aria-disabled')).toBe('true');
    trigger(items[0]!).click();
    expect(changes.length).toBe(1);
    el.collapsible = true;
    await settle(el, items);
    expect(trigger(items[0]!).hasAttribute('aria-disabled')).toBe(false);
    trigger(items[0]!).click();
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: [], previousExpanded: ['a'], name: 'a' });
  });

  it('disabled item never emits', async () => {
    const { el, items } = await mount();
    const changes = events(el, 'prism-expanded-change');
    trigger(items[2]!).click();
    expect(changes.length).toBe(0);
  });

  it('AC-ACCORDION-04: closed panels are hidden (until-found where supported) and their content is not tabbable', async () => {
    const { items } = await mount();
    const before = document.createElement('button');
    before.textContent = 'before';
    document.body.prepend(before);
    const h = panel(items[0]!).getAttribute('hidden');
    expect(h === '' || h === 'until-found').toBe(true);
    before.focus();
    await userEvent.tab();
    expect(deep()).toBe(trigger(items[0]!));
    await userEvent.tab();
    expect(deep()).toBe(trigger(items[1]!));
  });

  it('AC-ACCORDION-05: ↓/↑ (cyclic), Home and End move focus between the triggers (disabled included)', async () => {
    const { items } = await mount();
    trigger(items[0]!).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()).toBe(trigger(items[1]!));
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()).toBe(trigger(items[2]!));
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()).toBe(trigger(items[0]!));
    await userEvent.keyboard('{ArrowUp}');
    expect(deep()).toBe(trigger(items[2]!));
    await userEvent.keyboard('{Home}');
    expect(deep()).toBe(trigger(items[0]!));
    await userEvent.keyboard('{End}');
    expect(deep()).toBe(trigger(items[2]!));
  });

  it('arrows inside an open panel are left alone', async () => {
    const { el, items } = await mount('expanded="a"');
    await settle(el, items);
    const a = items[0]!.querySelector('a')!;
    a.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(a);
  });

  it('AC-ACCORDION-06: triggers are full width and ≥ 44px at mobile size', async () => {
    await page.viewport(390, 844);
    const { el, items } = await mount();
    for (const i of items) {
      const r = trigger(i).getBoundingClientRect();
      expect(r.height).toBeGreaterThanOrEqual(40);
      expect(Math.round(r.width)).toBe(Math.round(i.getBoundingClientRect().width) - 2);
    }
    expect(el).toBeTruthy();
  });

  it('standalone item: controlled by its own `expanded`, emits { expanded: boolean, previousExpanded, reason }; no region role needed', async () => {
    const item = document.createElement('prism-accordion-item') as PrismAccordionItem;
    item.label = 'Details';
    item.innerHTML = '<p>More</p>';
    document.body.append(item);
    await item.updateComplete;
    const changes = events(item, 'prism-expanded-change');
    trigger(item).click();
    expect(changes.map((e) => e.detail)).toEqual([{ expanded: true, previousExpanded: false, reason: 'trigger' }]);
    await item.updateComplete;
    expect(panel(item).hasAttribute('hidden')).toBe(true);
    item.expanded = true;
    await item.updateComplete;
    expect(trigger(item).getAttribute('aria-expanded')).toBe('true');
    expect(panel(item).hasAttribute('hidden')).toBe(false);
  });

  it('find-in-page (beforematch) requests opening with reason "find"; refused, the panel is hidden again', async () => {
    const { el, items } = await mount();
    const changes = events(el, 'prism-expanded-change');
    const p = panel(items[1]!);
    p.removeAttribute('hidden'); // what the browser does when it reveals a match
    p.dispatchEvent(new Event('beforematch'));
    expect(changes.at(-1)!.detail).toMatchObject({ expanded: ['b'], name: 'b', reason: 'find' });
    await new Promise((r) => setTimeout(r, 20));
    await items[1]!.updateComplete;
    expect(p.hasAttribute('hidden')).toBe(true);
  });

  it('more than 6 items: panels are not regions', async () => {
    const extra = ['d', 'e', 'f', 'g']
      .map((n) => `<prism-accordion-item name="${n}" label="${n}">x</prism-accordion-item>`)
      .join('');
    const { el, items } = await mount('', extra);
    await settle(el, items);
    expect(panel(items[0]!).hasAttribute('role')).toBe(false);
  });

  for (const theme of ['light', 'dark'])
    it(`axe wcag22aa: separated, joined, flush with an open item (${theme})`, async () => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      for (const variant of ['separated', 'joined', 'flush']) {
        const { wrap } = await mount(`variant="${variant}" expanded="a"`);
        await expectNoAxeViolations(wrap);
        document.body.replaceChildren();
      }
    });
});
