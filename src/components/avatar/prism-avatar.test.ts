import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import './define.js';
import type { PrismAvatar } from './prism-avatar.js';
import type { PrismAvatarGroup } from './prism-avatar-group.js';
import { fixture, settle, recordEvents, expectNoA11yViolations } from '../../../test/helpers/index.js';

// 1x1 transparent PNG data URI that loads reliably offline
const VALID_IMG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const INVALID_IMG = 'data:image/png;base64,not-a-valid-image';

describe('prism-avatar', () => {
  it('AC-AVATAR-01 derives initials from name when src and initials are absent', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Ada Lovelace"></prism-avatar>`);
    const base = el.shadowRoot!.querySelector('[part=base]')!;
    expect(base.getAttribute('role')).toBe('img');
    expect(base.getAttribute('aria-label')).toBe('Ada Lovelace');
    expect(el.shadowRoot!.querySelector('[part=initials]')?.textContent).toBe('AL');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-AVATAR-02 uses explicit initials over derived name initials', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Ada Lovelace" initials="adm"></prism-avatar>`);
    expect(el.shadowRoot!.querySelector('[part=initials]')?.textContent).toBe('ADM');
  });

  it('AC-AVATAR-03 falls back to generic icon when src, name, and initials are empty', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar></prism-avatar>`);
    const base = el.shadowRoot!.querySelector('[part=base]')!;
    expect(base.getAttribute('aria-hidden')).toBe('true');
    expect(base.hasAttribute('role')).toBe(false);
    expect(el.shadowRoot!.querySelector('[part=fallback] svg')).toBeTruthy();
  });

  it('AC-AVATAR-04 renders image and emits prism-load with { src }', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Grace Hopper"></prism-avatar>`);
    const events = recordEvents(el, ['prism-load', 'prism-error']);
    el.src = VALID_IMG;
    await settle(el);
    await new Promise((r) => setTimeout(r, 50));
    expect(el.shadowRoot!.querySelector('[part=image]')).toBeTruthy();
    expect(
      events.log.some(
        (entry) => entry.type === 'prism-load' && (entry.event as CustomEvent<{ src: string }>).detail.src === VALID_IMG,
      ),
    ).toBe(true);
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-AVATAR-05 falls back to initials and emits prism-error when image fails', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Alan Turing"></prism-avatar>`);
    const events = recordEvents(el, ['prism-error']);
    el.src = INVALID_IMG;
    await settle(el);
    await new Promise((r) => setTimeout(r, 80));
    await settle(el);
    expect(
      events.log.some(
        (entry) =>
          entry.type === 'prism-error' && (entry.event as CustomEvent<{ src: string }>).detail.src === INVALID_IMG,
      ),
    ).toBe(true);
    expect(el.shadowRoot!.querySelector('[part=image]')).toBeNull();
    expect(el.shadowRoot!.querySelector('[part=initials]')?.textContent).toBe('AT');
  });

  it('AC-AVATAR-06 decorative mode hides avatar from assistive technology', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Ada Lovelace" decorative></prism-avatar>`);
    const base = el.shadowRoot!.querySelector('[part=base]')!;
    expect(base.getAttribute('aria-hidden')).toBe('true');
    expect(base.hasAttribute('role')).toBe(false);
  });

  it('AC-AVATAR-07 supports size variants xs, sm, md, lg, xl', async () => {
    const el = await fixture<PrismAvatar>(html`<prism-avatar name="Ada" size="xl"></prism-avatar>`);
    expect(el.getAttribute('size')).toBe('xl');
    const base = el.shadowRoot!.querySelector<HTMLElement>('[part=base]')!;
    expect(getComputedStyle(base).width).toBe('64px');
  });
});

describe('prism-avatar-group', () => {
  it('AC-AVATAR-08 stacks avatars, applies max overflow +N, and exposes accessible group label', async () => {
    const el = await fixture<PrismAvatarGroup>(html`
      <prism-avatar-group max="2" label="Project contributors">
        <prism-avatar name="Ada Lovelace"></prism-avatar>
        <prism-avatar name="Grace Hopper"></prism-avatar>
        <prism-avatar name="Alan Turing"></prism-avatar>
        <prism-avatar name="Margaret Hamilton"></prism-avatar>
      </prism-avatar-group>
    `);
    await settle(el);
    const base = el.shadowRoot!.querySelector('[part=base]')!;
    expect(base.getAttribute('role')).toBe('group');
    expect(base.getAttribute('aria-label')).toBe('Project contributors');

    const avatars = Array.from(el.querySelectorAll('prism-avatar'));
    expect(avatars[0]!.hidden).toBe(false);
    expect(avatars[1]!.hidden).toBe(false);
    expect(avatars[2]!.hidden).toBe(true);
    expect(avatars[3]!.hidden).toBe(true);

    const overflow = el.shadowRoot!.querySelector('[part=overflow]')!;
    expect(overflow.textContent).toBe('+2');
    expect(overflow.getAttribute('aria-label')).toBe('2 more');
    await expectNoA11yViolations(el.parentElement!);
  });

  it('AC-AVATAR-09 localizes default group and overflow labels for Italian', async () => {
    const wrap = await fixture(html`
      <div lang="it">
        <prism-avatar-group max="1">
          <prism-avatar name="Ada Lovelace"></prism-avatar>
          <prism-avatar name="Grace Hopper"></prism-avatar>
        </prism-avatar-group>
      </div>
    `);
    const group = wrap.querySelector<PrismAvatarGroup>('prism-avatar-group')!;
    await settle(group);
    expect(group.shadowRoot!.querySelector('[part=base]')!.getAttribute('aria-label')).toBe('Gruppo di avatar');
    expect(group.shadowRoot!.querySelector('[part=overflow]')!.getAttribute('aria-label')).toBe('Altri 1');
  });
});
