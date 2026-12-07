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

/**
 * The light the glass adds over its flat fill: the rim glow inside every edge
 * and the sheen across it. The model paints the glass as one flat fill, but
 * measured in Chrome 156 over mid greys the real surface under text was up to
 * 5% of the way to white lighter. A secondary step the flat model put at 4.5
 * painted at 4.25, and one at 4.88 painted at 4.48.
 */
export const GLASS_GLOW: Rgba = { rgb: [255, 255, 255], alpha: 0.05 };

/**
 * The shade the glass can take on instead, away from its rim: near the bottom
 * of a tall surface over a white page, Chrome 156 painted it at 182 where the
 * flat model gave 187, and secondary text there measured 4.46:1.
 */
export const GLASS_SHADE: Rgba = { rgb: [0, 0, 0], alpha: 0.03 };

/**
 * The surfaces as modelled, the same with the glass glow laid over them, and
 * the same with the glass shade laid over them. The secondary and accent steps
 * hold over all three, so the painted text keeps 4.5:1 whether the real glass
 * paints a little lighter or a little darker than the flat model. Primary
 * text, black or white, has room to spare.
 */
export function paintedRange(surfaces: readonly Rgb[]): Rgb[] {
	return [
		...surfaces,
		...surfaces.map((surface) => paintOver(GLASS_GLOW, surface)),
		...surfaces.map((surface) => paintOver(GLASS_SHADE, surface))
	];
}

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

/**
 * The colours a hinted backdrop may be. A hint says light or dark, not how
 * light: a dark photo has lighter patches, so a dark hint is anything from
 * black to a dark grey, and a light hint anything from white to a light grey.
 * The tone and its steps must hold over both ends.
 */
export const HINT_COLOURS: Readonly<Record<BackdropTone, readonly Rgb[]>> = {
	light: [
		[255, 255, 255],
		[170, 170, 170]
	],
	dark: [
		[0, 0, 0],
		[68, 68, 68]
	]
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
		const colours = typeof layer === 'string' ? HINT_COLOURS[layer].map((rgb) => ({ rgb, alpha: 1 })) : layer;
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
	current: BackdropTone | null,
	capsules: Partial<Record<BackdropTone, readonly Rgb[]>> = {}
): BackdropTone | null {
	if (surfaces.length === 0) return null;
	// Labels on a capsule the surface draws for a tone, such as the Alert's
	// buttons, must hold on it too.
	const light = toneContrast('light', [...surfaces, ...(capsules.light ?? [])]);
	const dark = toneContrast('dark', [...surfaces, ...(capsules.dark ?? [])]);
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
 * surface, as modelled and with the glass glow or shade. Falls back to 100, the primary
 * colour, when none does.
 */
export function secondaryStep(tone: BackdropTone, surfaces: readonly Rgb[]): SecondaryStep {
	const lit = paintedRange(surfaces);
	for (const step of SECONDARY_STEPS) {
		if (toneContrast(tone, lit, step) >= TEXT_CONTRAST) return step;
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
 * The points to sample on a surface, in viewport coordinates: three across, on
 * one row, or two for a tall surface, over the part of the surface inside the
 * viewport, because nothing can be hit outside it. A sheet slid down to a low
 * detent is sampled on the strip of it that shows. None when no part shows.
 */
export function samplePoints(box: Box, viewportWidth: number, viewportHeight: number): Array<[number, number]> {
	const left = Math.max(box.left, 0);
	const top = Math.max(box.top, 0);
	const width = Math.min(box.left + box.width, viewportWidth) - left;
	const height = Math.min(box.top + box.height, viewportHeight) - top;
	if (width <= 0 || height <= 0) return [];
	const rows = height > TWO_ROW_HEIGHT ? [0.25, 0.75] : [0.5];
	const points: Array<[number, number]> = [];
	for (const row of rows) {
		for (const column of SAMPLE_COLUMNS) points.push([left + width * column, top + height * row]);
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

/** A colour inside a computed gradient: any colour function, or a keyword. */
const COLOUR = String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|\b(?:transparent|currentcolor)\b`;
const GRADIENT_COLOUR = new RegExp(COLOUR, 'g');
/** A colour at the start of a gradient stop. */
const STOP_COLOUR = new RegExp(`^(?:${COLOUR})`);

/** Reads one CSS colour, or returns null. */
export type ColourReader = (value: string) => Rgba | null;

/**
 * Reads the stops of a computed background-image made only of gradients.
 * Returns null for an image, or for colours `read` cannot read, so the caller
 * treats the layer as unknown. `none` gives an empty list.
 */
export function gradientColours(backgroundImage: string, read: ColourReader = parseCssColor): Rgba[] | null {
	const text = backgroundImage.trim().toLowerCase();
	if (text === '' || text === 'none') return [];
	if (UNREADABLE_IMAGE.test(text)) return null;
	const found = text.match(GRADIENT_COLOUR);
	if (!found) return null;
	const colours = found.map(read);
	if (colours.some((c) => c === null)) return null;
	return colours as Rgba[];
}

/** Splits at commas outside brackets. */
function topLevel(text: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (c === '(') depth++;
		else if (c === ')') depth--;
		else if (c === ',' && depth === 0) {
			parts.push(text.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(text.slice(start).trim());
	return parts;
}

/** A stop of a linear gradient, at a length in px or a fraction of the line. */
export interface GradientStop {
	readonly colour: Rgba;
	readonly at: { readonly px: number } | { readonly fraction: number } | null;
}

/** One linear gradient, as its direction and its stops. */
export interface LinearGradient {
	/** CSS angle in degrees, 0 toward the top and 90 toward the right, or a side or corner. */
	readonly direction: number | { readonly x: number; readonly y: number };
	readonly stops: readonly GradientStop[];
	readonly repeating: boolean;
}

const SIDES: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, 1], bottom: [0, -1] };

function readAngle(text: string): number | null {
	const m = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec(text);
	if (!m) return null;
	const value = Number(m[1]);
	const unit = m[2]!;
	if (unit === 'turn') return value * 360;
	if (unit === 'rad') return (value * 180) / Math.PI;
	if (unit === 'grad') return value * 0.9;
	return value;
}

function readPosition(text: string): GradientStop['at'] | undefined {
	const m = /^(-?[\d.]+)(px|%)$/.exec(text);
	if (!m) return undefined;
	return m[2] === '%' ? { fraction: Number(m[1]) / 100 } : { px: Number(m[1]) };
}

/**
 * Reads a computed background-image that is one linear gradient. Returns
 * null for anything else, such as several layers, a radial gradient or a
 * position given with calc().
 */
export function parseLinearGradient(backgroundImage: string, read: ColourReader = parseCssColor): LinearGradient | null {
	const text = backgroundImage.trim().toLowerCase();
	const m = /^(repeating-)?linear-gradient\((.*)\)$/.exec(text);
	if (!m || topLevel(text).length !== 1) return null;
	const args = topLevel(m[2]!);
	let direction: LinearGradient['direction'] = 180;
	const first = args[0]!;
	const angle = readAngle(first);
	if (angle !== null) {
		direction = angle;
		args.shift();
	} else if (first.startsWith('to ')) {
		const words = first.slice(3).trim().split(/\s+/);
		let x = 0;
		let y = 0;
		for (const word of words) {
			const side = SIDES[word];
			if (!side) return null;
			x += side[0];
			y += side[1];
		}
		direction = { x, y };
		args.shift();
	}
	const stops: GradientStop[] = [];
	for (const arg of args) {
		const found = STOP_COLOUR.exec(arg);
		if (!found) return null;
		const colourText = found[0];
		const colour = read(colourText);
		if (!colour) return null;
		const rest = arg.slice(colourText.length).trim();
		const positions = rest === '' ? [] : rest.split(/\s+/);
		if (positions.length > 2) return null;
		if (positions.length === 0) {
			stops.push({ colour, at: null });
			continue;
		}
		for (const position of positions) {
			const at = readPosition(position);
			if (at === undefined) return null;
			stops.push({ colour, at });
		}
	}
	if (stops.length < 2) return null;
	return { direction, stops, repeating: !!m[1] };
}

/** The gradient line's angle in degrees for a box, resolving a side or corner. */
function angleFor(direction: LinearGradient['direction'], width: number, height: number): number {
	if (typeof direction === 'number') return direction;
	// A corner's line is at right angles to the diagonal between the other two corners.
	return (Math.atan2(direction.x * height, direction.y * width) * 180) / Math.PI;
}

/** Stop positions as fractions of the gradient line, filled in as CSS does. */
function stopFractions(stops: readonly GradientStop[], length: number): number[] {
	const raw = stops.map((s) => (s.at === null ? null : 'px' in s.at ? s.at.px / length : s.at.fraction));
	if (raw[0] === null) raw[0] = 0;
	if (raw[raw.length - 1] === null) raw[raw.length - 1] = 1;
	// A stop before an earlier one moves up to it.
	let highest = -Infinity;
	for (let i = 0; i < raw.length; i++) {
		if (raw[i] !== null) {
			highest = Math.max(highest, raw[i]!);
			raw[i] = highest;
		}
	}
	// Unpositioned stops spread evenly between their positioned neighbours.
	for (let i = 0; i < raw.length; i++) {
		let j = i;
		while (raw[j] === null) j++;
		const from = raw[i - 1]!;
		const to = raw[j]!;
		for (let k = i; k < j; k++) raw[k] = from + ((to - from) * (k - i + 1)) / (j - i + 1);
	}
	return raw as number[];
}

function mixPremultiplied(a: Rgba, b: Rgba, t: number): Rgba {
	const alpha = a.alpha + (b.alpha - a.alpha) * t;
	if (alpha === 0) return TRANSPARENT;
	const channel = (i: 0 | 1 | 2) =>
		(a.rgb[i] * a.alpha + (b.rgb[i] * b.alpha - a.rgb[i] * a.alpha) * t) / alpha;
	return { rgb: [channel(0), channel(1), channel(2)], alpha };
}

/**
 * The colour of a linear gradient at a point, with the gradient painted over
 * `box`. Colours mix premultiplied, as browsers paint them.
 */
export function linearGradientAt(gradient: LinearGradient, box: Box, x: number, y: number): Rgba {
	const radians = (angleFor(gradient.direction, box.width, box.height) * Math.PI) / 180;
	const sin = Math.sin(radians);
	const cos = Math.cos(radians);
	const length = Math.abs(box.width * sin) + Math.abs(box.height * cos);
	const dx = x - (box.left + box.width / 2);
	const dy = y - (box.top + box.height / 2);
	let t = length === 0 ? 0 : (dx * sin - dy * cos) / length + 0.5;
	const at = stopFractions(gradient.stops, length);
	const colours = gradient.stops.map((s) => s.colour);
	const start = at[0]!;
	const period = at[at.length - 1]! - start;
	if (gradient.repeating && period > 0) t = start + ((((t - start) % period) + period) % period);
	if (t <= at[0]!) return colours[0]!;
	for (let i = 1; i < at.length; i++) {
		if (t <= at[i]!) {
			// t is past the previous stop, so the span is never zero here.
			return mixPremultiplied(colours[i - 1]!, colours[i]!, (t - at[i - 1]!) / (at[i]! - at[i - 1]!));
		}
	}
	return colours[colours.length - 1]!;
}

/**
 * The CSS saturate() filter on sRGB values, with each channel clipped, using
 * the matrix in the Filter Effects spec. Chromium applies the glass
 * backdrop-filter to the fill and the page under it together. Saturating clips
 * channels, which changes how light a colour is: orange gets lighter and green
 * darker. Firefox and WebKit show the page without it.
 */
export function saturate(rgb: Rgb, amount: number): Rgb {
	const [r, g, b] = rgb;
	const s = amount;
	const clip = (v: number) => Math.min(255, Math.max(0, v));
	return [
		clip((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
		clip((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
		clip((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b)
	];
}

/** The saturation a computed backdrop-filter applies, 1 for none. Several multiply. */
export function readSaturation(backdropFilter: string): number {
	let amount = 1;
	for (const m of backdropFilter.matchAll(/saturate\(\s*([\d.]+)(%?)\s*\)/g)) {
		amount *= Number(m[1]) / (m[2] ? 100 : 1);
	}
	return amount;
}

/**
 * The blur radius a computed backdrop-filter applies, in px, 0 for none.
 * Several blurs make one whose radius is the root of their squares summed,
 * as Gaussian blurs combine.
 */
export function readBlur(backdropFilter: string): number {
	let squares = 0;
	for (const m of backdropFilter.matchAll(/blur\(\s*([\d.]+)px\s*\)/g)) squares += Number(m[1]) ** 2;
	return Math.sqrt(squares);
}

/** How many points across the blur a blurred gradient is read at. */
export const BLUR_SAMPLES = 96;

/** How many standard deviations each side of the point the blur is read to. */
export const BLUR_REACH = 3;

/**
 * A linear gradient at a point as glass with a backdrop blur of `radius` px
 * paints it. `blur(r)` is a Gaussian with a standard deviation of r, so the
 * gradient is read at evenly spaced points from 3r before the point to 3r
 * after it, weighted by that Gaussian. A linear gradient only changes along
 * its own line, so the points lie on that line. Fine stripes under the glass,
 * narrower than the blur, paint as their mix, not as the stripe under the
 * point. Past the element's box the gradient is read on, not the content
 * beside it. With no blur, the gradient at the point.
 */
export function blurredGradientAt(gradient: LinearGradient, box: Box, x: number, y: number, radius: number): Rgba {
	if (!(radius > 0)) return linearGradientAt(gradient, box, x, y);
	const radians = (angleFor(gradient.direction, box.width, box.height) * Math.PI) / 180;
	const along = [Math.sin(radians), -Math.cos(radians)];
	const sum = [0, 0, 0];
	let alpha = 0;
	let weights = 0;
	for (let k = 0; k < BLUR_SAMPLES; k++) {
		const reach = (2 * (k + 0.5)) / BLUR_SAMPLES - 1;
		const offset = reach * BLUR_REACH * radius;
		const weight = Math.exp(-((reach * BLUR_REACH) ** 2) / 2);
		const at = linearGradientAt(gradient, box, x + offset * along[0]!, y + offset * along[1]!);
		for (let c = 0; c < 3; c++) sum[c]! += at.rgb[c]! * at.alpha * weight;
		alpha += at.alpha * weight;
		weights += weight;
	}
	if (alpha === 0) return { rgb: [0, 0, 0], alpha: 0 };
	return { rgb: sum.map((total) => total / alpha) as unknown as Rgb, alpha: alpha / weights };
}

/**
 * The glass with a veil of the tone's background colour over it, `percent`
 * of the way: black under the dark tone's white text, white under the light
 * tone's black text.
 */
export function veilSurfaces(tone: BackdropTone, surfaces: readonly Rgb[], percent: number): Rgb[] {
	const veil: Rgba = { rgb: tone === 'dark' ? [0, 0, 0] : [255, 255, 255], alpha: percent / 100 };
	return surfaces.map((surface) => paintOver(veil, surface));
}

/** How far a veil over the glass deepens at a time, in percent. */
export const VEIL_STEP = 5;

/** The most a veil may cover the glass, in percent, so it stays glass. */
export const MAX_VEIL = 40;

/**
 * How much a veil of the tone's background colour (black under white text,
 * white under black) must cover the glass, in percent, for the tone's labels
 * to hold TEXT_CONTRAST on the glass and on the `capsule` the surface draws
 * under its labels over the glass. 0 where they already hold. Null where no
 * veil up to MAX_VEIL is enough. The capsule stays as it is over the veiled
 * glass, so a lighter capsule stays lighter.
 */
export function toneVeil(tone: BackdropTone, surfaces: readonly Rgb[], capsule: Rgba | null): number | null {
	for (let percent = 0; percent <= MAX_VEIL; percent += VEIL_STEP) {
		const veiled = veilSurfaces(tone, surfaces, percent);
		const all = capsule ? [...veiled, ...veiled.map((surface) => paintOver(capsule, surface))] : veiled;
		if (toneContrast(tone, all) >= TEXT_CONTRAST) return percent;
	}
	return null;
}

/** How far danger text steps down from its theme strength at a time, in percent. */
export const DANGER_STEP = 5;

/**
 * How much danger colour danger text keeps, in percent, mixed with the tone
 * colour: the theme's strength `most` where it holds TEXT_CONTRAST over every
 * surface, else the most below it, in DANGER_STEP steps, that does. 0, the
 * tone colour alone, where none does.
 */
export function dangerMix(tone: BackdropTone, danger: Rgb, surfaces: readonly Rgb[], most: number): number {
	const lit = paintedRange(surfaces);
	for (let percent = Math.min(100, most); percent > 0; percent -= DANGER_STEP) {
		const colour = accentMix(tone, danger, percent);
		if (lit.every((s) => contrastRatio(colour, s) >= TEXT_CONTRAST)) return percent;
	}
	return 0;
}

/**
 * How far the red of danger text must stand above its green and blue to read
 * as red. A share must clear it, not meet it, so the colour a browser mixes,
 * rounded, still does.
 */
export const RED_MARGIN = 60;

/**
 * The least share of the danger colour, in DANGER_STEP steps, at which danger
 * text mixed with the tone colour reads as red: its red more than RED_MARGIN
 * above its green and blue. Null where no share does, for a danger colour
 * that is not red.
 */
export function redShare(tone: BackdropTone, danger: Rgb): number | null {
	for (let percent = DANGER_STEP; percent <= 100; percent += DANGER_STEP) {
		const [r, g, b] = accentMix(tone, danger, percent);
		if (r - Math.max(g, b) > RED_MARGIN) return percent;
	}
	return null;
}

/** A tone and how much the glass is veiled toward its background, in percent. */
export interface ToneVeil {
	tone: BackdropTone;
	veil: number;
}

/**
 * For a surface whose danger text sits on the glass, such as a Menu: the tone
 * and veil under which the labels hold TEXT_CONTRAST (as toneVeil) and the
 * danger text keeps the red it needs. That is the least of the tone's theme
 * strength and its redShare: as red as the theme makes it, and recognisably
 * red where the theme's red is. `start` is the tone and veil chosen for the
 * labels alone, kept where it already does. Otherwise the least veil, in
 * VEIL_STEP steps up to MAX_VEIL, on either tone, `start`'s tone on a tie.
 * Null where none does. `capsules` is the tint under the labels for each tone.
 */
export function dangerVeil(
	surfaces: readonly Rgb[],
	capsules: Partial<Record<BackdropTone, Rgba>>,
	danger: Rgb,
	strengths: Record<BackdropTone, number>,
	start: ToneVeil
): ToneVeil | null {
	const holds = (tone: BackdropTone, veil: number) => {
		const glass = veilSurfaces(tone, surfaces, veil);
		const capsule = capsules[tone];
		if (toneVeil(tone, glass, capsule ?? null) !== 0) return false;
		const under = capsule ? glass.map((surface) => paintOver(capsule, surface)) : glass;
		const needed = Math.min(strengths[tone], redShare(tone, danger) ?? strengths[tone]);
		return dangerMix(tone, danger, under, strengths[tone]) >= needed;
	};
	if (holds(start.tone, start.veil)) return start;
	const other: BackdropTone = start.tone === 'light' ? 'dark' : 'light';
	for (let veil = 0; veil <= MAX_VEIL; veil += VEIL_STEP) {
		for (const tone of [start.tone, other]) if (holds(tone, veil)) return { tone, veil };
	}
	return null;
}

/**
 * How much of the accent colour accent text on glass keeps, as a percentage,
 * from the most. The rest is the tone colour. adaptiveTone picks the first
 * that holds TEXT_CONTRAST.
 */
export const ACCENT_STEPS = [100, 75, 50, 25, 0] as const;

export type AccentStep = (typeof ACCENT_STEPS)[number];

/** Accent mixed with the tone colour, as `color-mix(in srgb, accent p%, fg)`. */
export function accentMix(tone: BackdropTone, accent: Rgb, percent: number): Rgb {
	const fg = TONE_FOREGROUND[tone];
	const share = percent / 100;
	return [0, 1, 2].map((i) => share * accent[i]! + (1 - share) * fg[i]!) as unknown as Rgb;
}

/**
 * The most accent the text can keep and still hold TEXT_CONTRAST over every
 * surface, as modelled and with the glass glow or shade.
 */
export function accentStep(tone: BackdropTone, accent: Rgb, surfaces: readonly Rgb[]): AccentStep {
	const lit = paintedRange(surfaces);
	for (const step of ACCENT_STEPS) {
		const colour = accentMix(tone, accent, step);
		if (lit.every((s) => contrastRatio(colour, s) >= TEXT_CONTRAST)) return step;
	}
	return 0;
}

