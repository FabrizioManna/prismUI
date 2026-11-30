/**
 * Contrast suite for prism-progress: every tone's filled indicator meets WCAG 2.2 AA non-text contrast (>= 3:1)
 * against its track in both light and dark themes (worst-case page backdrops).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { html } from 'lit';
import './define.js';
import { fixture, cleanupFixtures, part } from '../../../test/qa/index.js';
import { measureNonText, measureText, fmt, token } from '../../../test/qa/contrast.js';
import { setTheme } from '../../core/theme.js';

const TONES = ['primary', 'neutral', 'info', 'success', 'warning', 'danger'] as const;
const THEMES = ['light', 'dark'] as const;

const worstBackdrops = () => [token('--prism-color-bg-end')].filter(Boolean);

for (const theme of THEMES) {
  describe(`prism-progress contrast · ${theme}`, () => {
    afterEach(() => {
      cleanupFixtures();
      setTheme('light');
    });

    for (const tone of TONES) {
      it(`AC-PROGRESS-06 [${theme}] tone=${tone}: fill >= 3:1 against track (WCAG 1.4.11)`, async () => {
        setTheme(theme);
        const el = await fixture(html`<prism-progress label="Upload" value="60" tone=${tone}></prism-progress>`);
        const fill = part(el, 'fill');
        const m = measureNonText(fill, getComputedStyle(fill).backgroundColor, {
          backdrops: worstBackdrops(),
          label: `fill ${tone}`,
        });
        expect(m.ratio, fmt(m)).toBeGreaterThanOrEqual(3);
      });
    }

    it(`AC-PROGRESS-07 [${theme}] label and value text >= 4.5:1`, async () => {
      setTheme(theme);
      const el = await fixture(html`<prism-progress label="Upload" value="60" show-value></prism-progress>`);
      const labelM = measureText(part(el, 'label'), { backdrops: worstBackdrops(), label: 'label' });
      const valueM = measureText(part(el, 'value'), { backdrops: worstBackdrops(), label: 'value' });
      expect(labelM.ratio, fmt(labelM)).toBeGreaterThanOrEqual(labelM.min);
      expect(valueM.ratio, fmt(valueM)).toBeGreaterThanOrEqual(valueM.min);
    });
  });
}
