/**
 * The colour maths behind adaptiveTone. Pure, so every decision is unit tested
 * and mutated. Internal: only the GlassTone type is public.
 *
 * Glass is see-through, so the colour text sits on is the glass fill painted
 * over whatever is behind it. adaptiveTone estimates what is behind from the
 * page's own backgrounds, and this module turns that estimate into a tone: the
 * backdrop is light (dark text) or dark (light text).
 */

/**
 * How a glass surface picks its text colour. `auto` follows the backdrop,
 * `light` and `dark` force the tone for a backdrop of that kind, and `theme`
 * keeps the theme's text colours.
 */
export type GlassTone = 'auto' | 'light' | 'dark' | 'theme';

/** The tone of the backdrop behind a glass surface. */
export type BackdropTone = 'light' | 'dark';

/** An sRGB colour with channels 0 to 255. */
export type Rgb = readonly [number, number, number];

/** An sRGB colour with channels 0 to 255 and an alpha of 0 to 1. */
export interface Rgba {
	readonly rgb: Rgb;
	readonly alpha: number;
}

/** WCAG 2.2 AA for text. */
export const TEXT_CONTRAST = 4.5;

/** WCAG 2.2 AA for glyphs and other non-text parts. */
export const GLYPH_CONTRAST = 3;

/**
 * When neither tone reaches TEXT_CONTRAST, the other tone must beat the current
 * one by this factor before the surface switches, so a backdrop near the middle
 * does not make it flicker.
 */
export const SWITCH_MARGIN = 1.25;

/** The text colour of each tone. Black and white, the widest contrast there is. */
export const TONE_FOREGROUND: Readonly<Record<BackdropTone, Rgb>> = {
	light: [0, 0, 0],
	dark: [255, 255, 255]
};

/**
 * How much of the primary colour secondary text keeps, as a percentage, from
 * the dimmest. 60 matches iOS secondary labels. adaptiveTone picks the first
 * that still holds TEXT_CONTRAST.
 */
export const SECONDARY_STEPS = [60, 80, 100] as const;

export type SecondaryStep = (typeof SECONDARY_STEPS)[number];

/** Where a hinted backdrop is treated as this solid colour. */
export const HINT_COLOUR: Readonly<Record<BackdropTone, Rgb>> = {
	light: [255, 255, 255],
	dark: [0, 0, 0]
};

const TRANSPARENT: Rgba = { rgb: [0, 0, 0], alpha: 0 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function channel(text: string, scale: number): number | null {
	const value = text.endsWith('%') ? (Number(text.slice(0, -1)) / 100) * scale : Number(text);
	return Number.isFinite(value) ? value : null;
}

/**
 * Reads a computed CSS colour: `rgb()`, `rgba()`, `color(srgb ...)` or
 * `transparent`, the forms browsers compute sRGB colours to. Anything else,
 * such as `oklch()`, returns null, so the caller can treat it as unknown.
 */
export function parseCssColor(value: string): Rgba | null {
	const text = value.trim().toLowerCase();
	if (text === 'transparent') return TRANSPARENT;
	const rgb = /^rgba?\(([^)]*)\)$/.exec(text);
	const srgb = /^color\(srgb ([^)]*)\)$/.exec(text);
	const body = rgb?.[1] ?? srgb?.[1];
	if (body === undefined) return null;
	const parts = body.trim().split(/[\s,/]+/);
	if (parts.length !== 3 && parts.length !== 4) return null;
	const scale = rgb ? 255 : 1;
	// Colour channels are 0 to 255 in rgb() and 0 to 1 in color(); alpha is 0 to 1.
	const values = parts.map((part, i) => channel(part, i < 3 ? scale : 1));
	if (values.some((v) => v === null)) return null;
	const [r, g, b, alpha = 1] = values as number[];
	const toByte = (c: number) => clamp((c * 255) / scale, 0, 255);
	return { rgb: [toByte(r!), toByte(g!), toByte(b!)], alpha: clamp(alpha, 0, 1) };
}

const linear = (c: number) => {
	const s = c / 255;
	return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance, 0 for black to 1 for white. */
export function relativeLuminance([r, g, b]: Rgb): number {
	return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio between two opaque colours, 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
	const la = relativeLuminance(a);
	const lb = relativeLuminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Paints a colour with alpha over an opaque one, as the browser does, in sRGB. */
export function paintOver(top: Rgba, bottom: Rgb): Rgb {
	const a = top.alpha;
	return [
		a * top.rgb[0] + (1 - a) * bottom[0],
		a * top.rgb[1] + (1 - a) * bottom[1],
		a * top.rgb[2] + (1 - a) * bottom[2]
	];
}

/**
 * Flattens a surface's own layers, listed bottom first (the element, then its
 * ::before, then its ::after), into one fill.
 */
export function flattenFill(layers: readonly Rgba[]): Rgba {
	let fill = TRANSPARENT;
	for (const top of layers) {
		const alpha = top.alpha + fill.alpha * (1 - top.alpha);
		if (alpha === 0) continue;
		const mix = (i: 0 | 1 | 2) =>
			(top.rgb[i] * top.alpha + fill.rgb[i] * fill.alpha * (1 - top.alpha)) / alpha;
		fill = { rgb: [mix(0), mix(1), mix(2)], alpha };
	}
	return fill;
}

/**
 * One layer of the page behind a point, front first:
 * - a list of colours: a background colour, or a gradient as its stops. Any
 *   one stop may be the one behind the point.
 * - `light` or `dark`: an author's `data-glass-backdrop`, taken as solid.
 * - null: an image, video or canvas with no hint. Its pixels are not read.
 */
export type BackdropLayer = readonly Rgba[] | BackdropTone | null;

interface Coverage {
	/** Colour so far, premultiplied by coverage. */
	readonly sum: Rgb;
	/** How much of the point the layers so far cover. */
	readonly cover: number;
}

/** Most backdrop candidates one point yields, so gradients cannot blow up the work. */
export const MAX_CANDIDATES = 16;

function under(partial: Coverage, colour: Rgba): Coverage {
	const weight = (1 - partial.cover) * colour.alpha;
	return {
		sum: [
			partial.sum[0] + weight * colour.rgb[0],
			partial.sum[1] + weight * colour.rgb[1],
			partial.sum[2] + weight * colour.rgb[2]
		],
		cover: partial.cover + weight
	};
}

const OPAQUE = 0.999;

/**
 * The opaque colours that may be behind one point, from its layers front
 * first, over the canvas colour. A gradient gives one candidate per stop.
 * Returns null when an unknown layer shows through, so the point is skipped.
 */
export function backdropCandidates(layers: readonly BackdropLayer[], canvas: Rgb): Rgb[] | null {
	let partials: Coverage[] = [{ sum: [0, 0, 0], cover: 0 }];
	for (const layer of layers) {
		if (layer === null) return null;
		const colours = typeof layer === 'string' ? [{ rgb: HINT_COLOUR[layer], alpha: 1 }] : layer;
		const next: Coverage[] = [];
		for (const partial of partials) {
			for (const colour of colours) next.push(under(partial, colour));
		}
		partials = next.slice(0, MAX_CANDIDATES);
		if (partials.every((p) => p.cover >= OPAQUE)) break;
	}
	return partials.map((p) => [
		p.sum[0] + (1 - p.cover) * canvas[0],
		p.sum[1] + (1 - p.cover) * canvas[1],
		p.sum[2] + (1 - p.cover) * canvas[2]
	]);
}

/**
 * The lowest contrast a tone's text reaches over the given surfaces, with the
 * text at `percent` of its colour over each surface, as secondary text is.
 * Infinity for no surfaces.
 */
export function toneContrast(tone: BackdropTone, surfaces: readonly Rgb[], percent = 100): number {
	const text: Rgba = { rgb: TONE_FOREGROUND[tone], alpha: percent / 100 };
	let lowest = Infinity;
	for (const surface of surfaces) {
		lowest = Math.min(lowest, contrastRatio(paintOver(text, surface), surface));
	}
	return lowest;
}

/**
 * Picks the tone for the surfaces the glass may show, given the tone it has
 * now. With none, returns null so the theme colours stay. A tone is kept while
 * its text holds TEXT_CONTRAST over every surface, which is the hysteresis: it
 * switches only when the text would fail, and only to a tone that does better.
 * Black or white always holds 4.5:1 over one opaque colour, so over a plain
 * backdrop the result always passes.
 */
export function chooseTone(
	surfaces: readonly Rgb[],
	current: BackdropTone | null
): BackdropTone | null {
	if (surfaces.length === 0) return null;
	const light = toneContrast('light', surfaces);
	const dark = toneContrast('dark', surfaces);
	const best: BackdropTone = light >= dark ? 'light' : 'dark';
	if (current === null) return best;
	const kept = current === 'light' ? light : dark;
	const other = current === 'light' ? dark : light;
	if (kept >= TEXT_CONTRAST) return current;
	if (other >= TEXT_CONTRAST || other > kept * SWITCH_MARGIN) return best;
	return current;
}

/**
 * The dimmest secondary step whose text still holds TEXT_CONTRAST over every
 * surface. Falls back to 100, the primary colour, when none does.
 */
export function secondaryStep(tone: BackdropTone, surfaces: readonly Rgb[]): SecondaryStep {
	for (const step of SECONDARY_STEPS) {
		if (toneContrast(tone, surfaces, step) >= TEXT_CONTRAST) return step;
	}
	return 100;
}

/** Where on a surface adaptiveTone looks, as fractions of its width and height. */
export const SAMPLE_COLUMNS = [0.15, 0.5, 0.85] as const;

/** Surfaces taller than this are sampled on two rows. */
export const TWO_ROW_HEIGHT = 56;

export interface Box {
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

/**
 * The points to sample on a surface, in viewport coordinates. Three across,
 * on one row, or two for a tall surface. Points outside the viewport are
 * dropped, because nothing can be hit there.
 */
export function samplePoints(box: Box, viewportWidth: number, viewportHeight: number): Array<[number, number]> {
	if (box.width <= 0 || box.height <= 0) return [];
	const rows = box.height > TWO_ROW_HEIGHT ? [0.25, 0.75] : [0.5];
	const points: Array<[number, number]> = [];
	for (const row of rows) {
		for (const column of SAMPLE_COLUMNS) {
			const x = box.left + box.width * column;
			const y = box.top + box.height * row;
			if (x >= 0 && y >= 0 && x < viewportWidth && y < viewportHeight) points.push([x, y]);
		}
	}
	return points;
}

/** Reads a `data-glass-backdrop` value. Anything but light or dark is no hint. */
export function readBackdropHint(value: string | null): BackdropTone | null {
	return value === 'light' || value === 'dark' ? value : null;
}

/** Reads a tone prop. An unknown value falls back to `auto`. */
export function resolveGlassTone(value: unknown): GlassTone {
	return value === 'light' || value === 'dark' || value === 'theme' ? value : 'auto';
}

/** Image sources inside a background-image that adaptiveTone cannot read. */
const UNREADABLE_IMAGE = /url\(|image-set\(|element\(|cross-fade\(|paint\(|-webkit-/;

/** Colour functions a computed gradient may hold that parseCssColor does not read. */
const UNREADABLE_COLOUR = /\b(?:ok)?(?:lab|lch)\(|color\((?!srgb )|hsla?\(|hwb\(/;

const GRADIENT_COLOUR = /rgba?\([^)]*\)|color\(srgb [^)]*\)|\btransparent\b/g;

/**
 * Reads the stops of a computed background-image made only of gradients.
 * Returns null for an image, or for colours it cannot read, so the caller
 * treats the layer as unknown. `none` gives an empty list.
 */
export function gradientColours(backgroundImage: string): Rgba[] | null {
	const text = backgroundImage.trim().toLowerCase();
	if (text === '' || text === 'none') return [];
	if (UNREADABLE_IMAGE.test(text) || UNREADABLE_COLOUR.test(text)) return null;
	const found = text.match(GRADIENT_COLOUR);
	if (!found) return null;
	const colours = found.map(parseCssColor);
	if (colours.some((c) => c === null)) return null;
	return colours as Rgba[];
}
