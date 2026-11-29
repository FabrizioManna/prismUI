/**
 * Contrast helpers (owner: QA) — WCAG 1.4.3 / 1.4.11, ux-spec "caso peggiore" (script) for AC-BADGE-05, AC-CARD-06, …
 *
 * Two independent checks:
 *  1. axe `color-contrast` only (violation = fail; "incomplete" is reported, never a pass);
 *  2. a direct WCAG ratio from computed colours: every background layer of the composed ancestor chain
 *     (shadow hosts and slots included) is painted source-over on a canvas, starting from a solid backdrop
 *     (the page background, plus any extra worst-case backdrops), then the text colour is painted on top.
 *     The canvas converts any CSS colour syntax (oklch, color(), hex, rgb) to sRGB, so tokens need no parsing.
 * Not modelled (reported in `approx`): background-image/gradients, backdrop-filter blur, mix-blend-mode, filters.
 */
import axe from 'axe-core';

export type RGBA = [number, number, number, number];

const canvas = document.createElement('canvas');
canvas.width = canvas.height = 1;
const ctx2d = canvas.getContext('2d', { willReadFrequently: true })!;

/** Any CSS colour → sRGB 0–255 + alpha 0–1 (via canvas). */
export function toRGBA(color: string): RGBA {
  ctx2d.clearRect(0, 0, 1, 1);
  ctx2d.globalAlpha = 1;
  ctx2d.fillStyle = '#000';
  ctx2d.fillStyle = color;
  ctx2d.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx2d.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / 255];
}

/** Paints colours bottom → top (source-over) and returns the resulting opaque colour. */
export function composite(layers: Array<{ color: string; opacity?: number }>): RGBA {
  ctx2d.clearRect(0, 0, 1, 1);
  for (const l of layers) {
    ctx2d.globalAlpha = l.opacity ?? 1;
    ctx2d.fillStyle = '#000';
    ctx2d.fillStyle = l.color;
    ctx2d.fillRect(0, 0, 1, 1);
  }
  ctx2d.globalAlpha = 1;
  const [r, g, b, a] = ctx2d.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / 255];
}

const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = ([r, g, b]: RGBA) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrastRatio(a: RGBA, b: RGBA): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}
export const hex = ([r, g, b]: RGBA) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

/** Composed-tree parent (slot → host → …). */
function composedParent(el: Element): Element | null {
  if (el.assignedSlot) return el.assignedSlot;
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

export interface LayerInfo {
  chain: Array<{ color: string; opacity: number }>;
  approx: string[];
}

/** Background layers from `<html>` down to `el` (inclusive), with element opacity applied. */
export function backgroundLayers(el: Element): LayerInfo {
  const chain: Array<{ color: string; opacity: number }> = [];
  const approx: string[] = [];
  const els: Element[] = [];
  for (let n: Element | null = el; n; n = composedParent(n)) els.push(n);
  let opacity = 1;
  const ops = els.map((e) => parseFloat(getComputedStyle(e).opacity || '1'));
  for (let i = els.length - 1; i >= 0; i--) {
    const e = els[i]!;
    const cs = getComputedStyle(e);
    opacity *= ops[i]!;
    if (cs.backgroundImage && cs.backgroundImage !== 'none') approx.push(`${e.localName}: background-image`);
    const bf = (cs as any).backdropFilter ?? (cs as any).webkitBackdropFilter;
    if (bf && bf !== 'none') approx.push(`${e.localName}: backdrop-filter ${bf}`);
    if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') approx.push(`${e.localName}: mix-blend-mode`);
    if (cs.backgroundColor && toRGBA(cs.backgroundColor)[3] > 0) chain.push({ color: cs.backgroundColor, opacity });
  }
  return { chain, approx };
}

export function isLargeText(el: Element): boolean {
  const cs = getComputedStyle(el);
  const px = parseFloat(cs.fontSize);
  const w = parseInt(cs.fontWeight, 10) || 400;
  return px >= 24 || (px >= 18.66 && w >= 700);
}

export interface ContrastMeasure {
  label: string;
  fg: string;
  bg: string;
  backdrop: string;
  ratio: number;
  min: number;
  large: boolean;
  approx: string[];
}

/**
 * Text contrast of `el` (its computed `color`) against its effective background, on every backdrop
 * (default: the page background `<html>`; pass extra worst-case backdrops such as `--prism-color-bg-end`).
 * Returns the worst measure.
 */
export function measureText(el: Element, opts: { backdrops?: string[]; min?: number; label?: string } = {}): ContrastMeasure {
  const { chain, approx } = backgroundLayers(el);
  const pageBg = getComputedStyle(document.documentElement).backgroundColor;
  const backdrops = [pageBg, ...(opts.backdrops ?? [])];
  const large = isLargeText(el);
  const min = opts.min ?? (large ? 3 : 4.5);
  const textColor = getComputedStyle(el).color;
  const textOpacity = chain.length ? chain[chain.length - 1]!.opacity : 1;
  let worst: ContrastMeasure | null = null;
  for (const b of backdrops) {
    const bg = composite([{ color: '#fff' }, { color: b }, ...chain]);
    const fg = composite([{ color: hex(bg) }, { color: textColor, opacity: textOpacity }]);
    const ratio = contrastRatio(fg, bg);
    const m = { label: opts.label ?? el.localName, fg: hex(fg), bg: hex(bg), backdrop: hex(toRGBA(b)), ratio, min, large, approx };
    if (!worst || ratio < worst.ratio) worst = m;
  }
  return worst!;
}

/** Non-text contrast (WCAG 1.4.11, >= 3:1): a colour painted on `el` (e.g. border, dot) against what is behind `el`. */
export function measureNonText(
  el: Element,
  color: string,
  opts: { backdrops?: string[]; min?: number; label?: string } = {},
): ContrastMeasure {
  const parent = composedParent(el) ?? document.documentElement;
  const { chain, approx } = backgroundLayers(parent);
  const pageBg = getComputedStyle(document.documentElement).backgroundColor;
  let worst: ContrastMeasure | null = null;
  for (const b of [pageBg, ...(opts.backdrops ?? [])]) {
    const bg = composite([{ color: '#fff' }, { color: b }, ...chain]);
    const fg = composite([{ color: hex(bg) }, { color }]);
    const ratio = contrastRatio(fg, bg);
    const m = { label: opts.label ?? el.localName, fg: hex(fg), bg: hex(bg), backdrop: hex(toRGBA(b)), ratio, min: opts.min ?? 3, large: false, approx };
    if (!worst || ratio < worst.ratio) worst = m;
  }
  return worst!;
}

export const fmt = (m: ContrastMeasure) =>
  `${m.label}: ${m.fg} on ${m.bg} (backdrop ${m.backdrop}) = ${m.ratio.toFixed(2)}:1, min ${m.min}:1${m.approx.length ? ` [approx: ${m.approx.join('; ')}]` : ''}`;

export interface AxeContrastResult {
  violations: string[];
  incomplete: string[];
  passes: number;
}

/** axe-core with ONLY the color-contrast rule, scoped to `context`. */
export async function axeColorContrast(context: Element): Promise<AxeContrastResult> {
  const res = await axe.run(context, {
    runOnly: { type: 'rule', values: ['color-contrast'] },
    resultTypes: ['violations', 'incomplete', 'passes'],
  });
  const nodes = (list: typeof res.violations) =>
    list.flatMap((r) => r.nodes.map((n) => `${JSON.stringify(n.target)}: ${n.failureSummary ?? (n.any[0]?.message ?? '')}`.replace(/\s+/g, ' ')));
  return {
    violations: nodes(res.violations),
    incomplete: nodes(res.incomplete),
    passes: res.passes.reduce((s, r) => s + r.nodes.length, 0),
  };
}

/** Value of a custom property resolved on `<html>` (e.g. a worst-case backdrop token). */
export function token(name: string, root: Element = document.documentElement): string {
  return getComputedStyle(root).getPropertyValue(name).trim();
}
