/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { compile } from 'svelte/compiler';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';

/**
 * WCAG 1.4.11: the close button focus ring needs 3:1 against what it sits on.
 * The ring is two tones, taken from the compiled tokens, and each tone is
 * checked against every composited sheet background it can appear over.
 */

type RGB = [number, number, number];

/** WCAG 2.x relative luminance of an sRGB colour with channels 0 to 255. */
function luminance([r, g, b]: RGB): number {
	const lin = (c: number) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2.x contrast ratio, lighter over darker, each with 0.05 added. */
function contrast(a: RGB, b: RGB): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
}

function hex(color: string): RGB {
	const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
	if (!m) throw new Error(`not a 6 digit hex colour: ${color}`);
	return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

/**
 * The sheet as composited, worked out by hand. The 40% black backdrop leaves a
 * page channel p at 0.6 * p. The sheet then covers it: dark is rgba(28,28,30,0.80),
 * light is rgba(255,255,255,0.88).
 */
const DARK_SHEET: Record<string, RGB> = {
	// page 255: backdrop 153, then 0.8*28 + 0.2*153 = 53 and 0.8*30 + 0.2*153 = 54.6
	'over a white page': [53, 53, 54.6],
	// page 0: backdrop 0, then 0.8*28 = 22.4 and 0.8*30 = 24
	'over a black page': [22.4, 22.4, 24],
	// page 28,28,30: backdrop 16.8,16.8,18, then 22.4+3.36 = 25.76 and 24+3.6 = 27.6
	'over a dark page': [25.76, 25.76, 27.6]
};
const LIGHT_SHEET: Record<string, RGB> = {
	// page 255: backdrop 153, then 0.88*255 + 0.12*153 = 224.4 + 18.36 = 242.76
	'over a white page': [242.76, 242.76, 242.76],
	// page 0: backdrop 0, then 0.88*255 = 224.4
	'over a black page': [224.4, 224.4, 224.4],
	// page 28,28,30: backdrop 16.8,16.8,18, then 224.4 + 2.016 = 226.416 and 224.4 + 2.16 = 226.56
	'over a dark page': [226.416, 226.416, 226.56]
};

const sheetCss = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
const focusRule = parseRules(sheetCss).find(
	(r) => /\.sheet-close-btn\.svelte-\w+:focus-visible$/.test(r.selector)
);

const themes = {
	dark: { attributes: {}, sheets: DARK_SHEET },
	light: { attributes: { 'data-theme': 'light' }, sheets: LIGHT_SHEET }
} as const;

function ringColours(theme: keyof typeof themes) {
	const page = { attributes: themes[theme].attributes, features: {} };
	return {
		inner: resolveToken(tokensCss, '--sheet-focus-ring-inner', page),
		// The outer tone follows the shared ring colour when a page sets one; the
		// default checked here is what it falls back to.
		outer: resolveToken(tokensCss, '--sheet-focus-ring-outer', page)?.replace(
			/^var\(--glass-focus-ring-color, (#[0-9a-f]{6})\)$/i,
			'$1'
		)
	};
}

describe('the contrast helper', () => {
	it('agrees with known WCAG values', () => {
		expect(contrast([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
		expect(contrast([0, 0, 0], [0, 0, 0])).toBeCloseTo(1, 5);
		expect(luminance([255, 255, 255])).toBeCloseTo(1, 5);
		// The review's figure for the old accent ring on the dark sheet over a white page.
		expect(contrast(hex('#0071e3'), DARK_SHEET['over a white page']!)).toBeCloseTo(2.61, 2);
	});

	it('rates the old plain accent ring below 3:1 on the dark sheet', () => {
		expect(contrast(hex('#0071e3'), DARK_SHEET['over a white page']!)).toBeLessThan(3);
	});
});

describe('the focus ring rule', () => {
	it('is a :focus-visible rule that reads both ring tokens and keeps its offset', () => {
		expect(focusRule).toBeDefined();
		expect(focusRule!.declarations['outline']).toMatch(/^var\(--glass-focus-ring-width, 2px\) solid var\(--sheet-focus-ring-outer, #[0-9a-f]{6}\)$/i);
		expect(focusRule!.declarations['outline-offset']).toBe('var(--glass-focus-ring-offset, 2px)');
		expect(focusRule!.declarations['box-shadow']).toMatch(/^0 0 0 var\(--glass-focus-ring-offset, 2px\) var\(--sheet-focus-ring-inner, #[0-9a-f]{6}\)$/i);
	});

	it('does not use the plain accent colour', () => {
		expect(JSON.stringify(focusRule!.declarations)).not.toMatch(/accent|0071e3/i);
	});

	it('has no rule that draws the ring on plain :focus', () => {
		const plain = parseRules(sheetCss).filter((r) => /sheet-close-btn[^:]*:focus$/.test(r.selector));
		expect(plain).toEqual([]);
	});

	it('has fallbacks, for pages without the stylesheet, that hold 3:1 on the dark sheet', () => {
		const outer = /var\(--sheet-focus-ring-outer, (#[0-9a-f]{6})\)/i.exec(focusRule!.declarations['outline']!)![1]!;
		const inner = /var\(--sheet-focus-ring-inner, (#[0-9a-f]{6})\)/i.exec(focusRule!.declarations['box-shadow']!)![1]!;
		for (const sheet of Object.values(DARK_SHEET)) {
			expect(contrast(hex(outer), sheet)).toBeGreaterThanOrEqual(3);
			expect(contrast(hex(inner), sheet)).toBeGreaterThanOrEqual(3);
		}
		expect(contrast(hex(outer), hex(inner))).toBeGreaterThanOrEqual(3);
	});
});

describe.each(['dark', 'light'] as const)('the %s theme ring tokens', (theme) => {
	const { inner, outer } = ringColours(theme);

	it('are defined as six digit hex colours', () => {
		expect(inner).toMatch(/^#[0-9a-f]{6}$/i);
		expect(outer).toMatch(/^#[0-9a-f]{6}$/i);
	});

	it.each(Object.entries(themes[theme].sheets))('hold 3:1 against the sheet %s', (_name, sheet) => {
		expect(contrast(hex(inner!), sheet)).toBeGreaterThanOrEqual(3);
		expect(contrast(hex(outer!), sheet)).toBeGreaterThanOrEqual(3);
	});

	it('hold 3:1 against each other', () => {
		expect(contrast(hex(inner!), hex(outer!))).toBeGreaterThanOrEqual(3);
	});
});

describe('the dark theme ring', () => {
	it('is not the plain accent colour, in either tone', () => {
		const { inner, outer } = ringColours('dark');
		expect(outer!.toLowerCase()).not.toBe('#0071e3');
		expect(inner!.toLowerCase()).not.toBe('#0071e3');
	});
});

describe('the ring is a two tone ring', () => {
	it('differs between the tones in both themes', () => {
		for (const theme of ['dark', 'light'] as const) {
			const { inner, outer } = ringColours(theme);
			expect(inner!.toLowerCase()).not.toBe(outer!.toLowerCase());
		}
	});
});
