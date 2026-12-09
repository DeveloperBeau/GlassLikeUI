import { contrast, hex, type Rgb } from './contrast';

/** A colour with its opacity, channels 0 to 255. */
export interface Rgba {
	rgb: Rgb;
	alpha: number;
}

const NAMED: Record<string, Rgba> = {
	white: { rgb: [255, 255, 255], alpha: 1 },
	black: { rgb: [0, 0, 0], alpha: 1 },
	transparent: { rgb: [0, 0, 0], alpha: 0 }
};

/** Index of the parenthesis that closes the one opened at `open`. */
function closing(text: string, open: number): number {
	let depth = 0;
	for (let i = open; i < text.length; i++) {
		if (text[i] === '(') depth++;
		if (text[i] === ')' && --depth === 0) return i;
	}
	throw new Error(`unbalanced: ${text}`);
}

/** Splits at top level commas, so nested functions stay whole. */
function split(text: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '(') depth++;
		if (text[i] === ')') depth--;
		if (text[i] === ',' && depth === 0) {
			parts.push(text.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(text.slice(start).trim());
	return parts;
}

/** A custom property's text, with its fallback if it has no value. A fallback may be a var() itself. */
function tokenText(expression: string, tokens: Record<string, string>): string {
	const [name, ...fallback] = split(expression.slice(4, closing(expression, 3)));
	const text = (tokens[name!] ?? fallback.join(',')).trim();
	return text.startsWith('var(') ? tokenText(text, tokens) : text;
}

/** Thrown for a var() with no value and no fallback: the property is unset. */
class Unset extends Error {}

/**
 * Works a CSS colour out in sRGB: hex, rgb(a), white, black, transparent,
 * var() with its fallback, and color-mix(in srgb, ...). `tokens` holds the
 * custom properties in scope. A var() with no value and no fallback throws.
 * As in CSS, a custom property whose own value reads such a var() is unset,
 * so a var() of it takes its fallback.
 */
export function colour(expression: string, tokens: Record<string, string> = {}): Rgba {
	const text = expression.trim().replace(/\s+/g, ' ');
	if (text.startsWith('var(')) {
		const [name, ...fallback] = split(text.slice(4, closing(text, 3)));
		const value = tokens[name!];
		if (value !== undefined) {
			try {
				return colour(value, tokens);
			} catch (error) {
				if (!(error instanceof Unset) || !fallback.length) throw error;
				return colour(fallback.join(','), tokens);
			}
		}
		if (!fallback.length) throw new Unset(`no value for ${name}`);
		return colour(fallback.join(','), tokens);
	}
	if (text.startsWith('color-mix(')) {
		const [, first, second] = split(text.slice('color-mix('.length, closing(text, 9)));
		const part = (side: string) => {
			// The share follows the colour after a space outside any brackets. It
			// may itself be a var(), as in a strength set by a theme.
			let depth = 0;
			let gap = -1;
			for (let i = 0; i < side.length; i++) {
				if (side[i] === '(') depth++;
				if (side[i] === ')') depth--;
				if (side[i] === ' ' && depth === 0) gap = i;
			}
			const shareText = gap === -1 ? undefined : side.slice(gap + 1);
			const named = shareText?.startsWith('var(') ? tokenText(shareText, tokens) : shareText;
			const share = named === undefined ? undefined : named.replace('%', '');
			return {
				colour: colour(gap === -1 ? side : side.slice(0, gap), tokens),
				share: share === undefined ? undefined : Number(share) / 100
			};
		};
		const [a, b] = [part(first!), part(second!)];
		const share = a.share ?? 1 - (b.share ?? 0.5);
		// Premultiplied, as color-mix does, so transparent has no colour of its own.
		const alpha = share * a.colour.alpha + (1 - share) * b.colour.alpha;
		const rgb = a.colour.rgb.map((c, i) =>
			alpha === 0
				? 0
				: (share * a.colour.alpha * c + (1 - share) * b.colour.alpha * b.colour.rgb[i]!) / alpha
		) as Rgb;
		return { rgb, alpha };
	}
	if (text in NAMED) return NAMED[text]!;
	const rgba = /^rgba?\((\d+), ?(\d+), ?(\d+)(?:, ?([\d.]+))?\)$/.exec(text);
	if (rgba) {
		return { rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])], alpha: rgba[4] === undefined ? 1 : Number(rgba[4]) };
	}
	return { rgb: hex(text), alpha: 1 };
}

/** `top` laid over the opaque `under`. */
export function over(top: Rgba, under: Rgb): Rgb {
	return under.map((c, i) => top.alpha * top.rgb[i]! + (1 - top.alpha) * c) as Rgb;
}

/** The contrast of `ink` against `fill` laid over each of `backdrops`, worst first. */
export function worstContrast(ink: Rgba, fill: Rgba, backdrops: Rgb[]): number {
	return Math.min(
		...backdrops.map((backdrop) => {
			const behind = over(fill, backdrop);
			return contrast(over(ink, behind), behind);
		})
	);
}
