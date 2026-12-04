/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import lensCss from '../../src/lib/styles/lens.css?raw';
import squircleCss from '../../src/lib/styles/squircle.css?raw';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import { parseRules, type CssRule } from '../helpers/cssCascade';
import { componentRules, unscoped } from '../helpers/componentCss';

/**
 * The glass edge stays crisp and the same on all four sides. The surface's
 * backdrop layer used to carry filter: url(#glass-lens-refract), a fractal
 * noise displacement. In Chromium it warped the layer's rounded edge into a
 * wobbly band inside the right and bottom edges, darker than the page in the
 * dark theme. iOS 26 lensing is a smooth rim that never moves the silhouette,
 * so the rim is now drawn with symmetric inset shadows and nothing displaces
 * the shape.
 *
 * The sheen on ::after used mix-blend-mode: overlay inside the isolated
 * surface. Chromium then made the surface its own backdrop root, so the
 * backdrop layer blurred only the surface's fill: the page under the glass
 * was not blurred at all, and the fill was painted a second time, about 1.7
 * times as opaque as declared. The sheen now blends normally.
 *
 * The same happens for anything else that makes the surface a backdrop root:
 * opacity below 1, a filter, a clip-path or a mask on the surface, or any
 * non-normal blend inside it. The squircle fallback clipped the surface, so a
 * squircle surface in Firefox lost its blur. The invariant below covers every
 * sheet that styles the surface, at-rules included.
 */

const SHEETS: [string, CssRule[]][] = [
	['Glass.svelte', componentRules(glassSource)],
	['lens.css', parseRules(lensCss)]
];

/** The inset shadows of a box-shadow list, split at top level commas. */
function insetShadows(value: string): string[] {
	return value
		.split(/,(?![^(]*\))/)
		.map((part) => part.trim())
		.filter((part) => part.startsWith('inset'));
}

describe.each(SHEETS)('%s glass edge', (_name, rules) => {
	const surfaceRules = rules.filter((r) => unscoped(r.selector).includes('.glass-surface'));

	it('finds the surface rules', () => {
		expect(surfaceRules.length).toBeGreaterThan(5);
	});

	it('applies no SVG filter to any glass layer, so nothing can displace the shape', () => {
		for (const rule of surfaceRules) {
			expect(rule.declarations.filter ?? '', unscoped(rule.selector)).not.toMatch(/url\(/);
		}
	});

	it('draws the rim with inset shadows that have no offset, so every side matches', () => {
		const after = surfaceRules.filter((r) => r.at === null && unscoped(r.selector) === '.glass-surface::after');
		const shadow = Object.assign({}, ...after.map((r) => r.declarations))['box-shadow'] as string;
		const insets = insetShadows(shadow);
		expect(insets.length).toBeGreaterThanOrEqual(2);
		for (const inset of insets) expect(inset, inset).toMatch(/^inset 0 0 /);
	});

	it('keeps a specular rim in the highlight colour', () => {
		const after = surfaceRules.filter((r) => r.at === null && unscoped(r.selector) === '.glass-surface::after');
		const shadow = Object.assign({}, ...after.map((r) => r.declarations))['box-shadow'] as string;
		expect(insetShadows(shadow)).toContain('inset 0 0 0 0.5px var(--glass-highlight)');
	});
});

/** The last compound selector, the element a rule styles, read outside any parentheses. */
function subject(selector: string): string {
	let depth = 0;
	let start = 0;
	for (let i = 0; i < selector.length; i++) {
		const c = selector[i]!;
		if (c === '(') depth++;
		else if (c === ')') depth--;
		else if (depth === 0 && /[\s>+~]/.test(c)) start = i + 1;
	}
	return selector.slice(start);
}

/** A value that leaves the surface free to share the page's backdrop. */
const harmless: Record<string, (value: string) => boolean> = {
	opacity: (value) => Number(value) >= 1,
	filter: (value) => value === 'none',
	'-webkit-filter': (value) => value === 'none',
	'clip-path': (value) => value === 'none',
	mask: (value) => value === 'none',
	'-webkit-mask': (value) => value === 'none',
	'mask-image': (value) => value === 'none',
	'-webkit-mask-image': (value) => value === 'none',
	'mix-blend-mode': (value) => value === 'normal'
};

describe('the glass surface is never a backdrop root', () => {
	const sheets: [string, CssRule[]][] = [...SHEETS, ['squircle.css', parseRules(squircleCss)]];
	const all = sheets.flatMap(([name, rules]) =>
		rules
			.map((rule) => ({ name, rule, selector: unscoped(rule.selector) }))
			.filter(({ selector }) => /\.glass-(surface|squircle)\b/.test(selector))
			// A rule written only for elements that are not glass surfaces.
			.filter(({ selector }) => !selector.includes(':not(.glass-surface)'))
	);
	const surface = all.filter(({ selector }) => !selector.includes('::'));

	it('checks the rules of every sheet, at-rules included', () => {
		for (const [name] of sheets) expect(all.filter((r) => r.name === name).length, name).toBeGreaterThan(0);
		expect(all.some(({ rule }) => rule.at !== null)).toBe(true);
		expect(surface.length).toBeGreaterThan(10);
	});

	it('sets no opacity, filter, clip-path, mask or blend on the surface itself', () => {
		for (const { name, rule, selector } of surface) {
			for (const [property, ok] of Object.entries(harmless)) {
				const value = rule.declarations[property];
				if (value !== undefined) expect(ok(value), `${name} ${rule.at ?? ''} ${selector} ${property}: ${value}`).toBe(true);
			}
		}
	});

	it('blends the surface, its layers and .glass-content normally', () => {
		// The surface's own children and pseudo-elements count: a blend on any of
		// them makes the surface a backdrop root. A blend further down, inside
		// .glass-content, is isolated by .glass-content's stacking context
		// (z-index 2) and is safe, so only the rule's subject is checked.
		const blends = sheets
			.flatMap(([name, rules]) => rules.map((rule) => ({ name, rule, selector: unscoped(rule.selector) })))
			.filter(({ selector }) => /\.glass-(surface|squircle|content)\b/.test(subject(selector)))
			.filter(({ rule }) => rule.declarations['mix-blend-mode'] !== undefined);
		expect(blends.length).toBeGreaterThan(0);
		for (const { name, rule, selector } of blends) {
			expect(rule.declarations['mix-blend-mode'], `${name} ${selector}`).toBe('normal');
		}
	});

	it('uses no SVG backdrop filter, which some engines only apply inside a backdrop root', () => {
		for (const { name, rule, selector } of all) {
			for (const property of ['backdrop-filter', '-webkit-backdrop-filter']) {
				expect(rule.declarations[property] ?? '', `${name} ${selector}`).not.toMatch(/url\(/);
			}
		}
	});
});

describe('squircle glass', () => {
	const rules = parseRules(squircleCss);
	const supported = rules.filter((r) => r.at === '@supports (corner-shape: superellipse(2))');

	it('carries the superellipse to the backdrop and rim layers, so they follow the surface', () => {
		for (const layer of ['.glass-squircle::before', '.glass-squircle::after']) {
			expect(supported.find((r) => r.selector === layer)?.declarations['corner-shape'], layer).toBe('inherit');
		}
	});

	it('clips only elements that are not glass surfaces where corner-shape is missing', () => {
		const clipped = rules.filter((r) => r.declarations['clip-path']?.startsWith('url('));
		expect(clipped.map((r) => [r.at, r.selector])).toEqual([
			['@supports not (corner-shape: superellipse(2))', '.glass-squircle:where(:not(.glass-surface))']
		]);
	});
});

describe.each(SHEETS)('%s reduced transparency rim', (_name, rules) => {
	it('drops the soft glow and keeps the thin rim, on both the media and attribute paths', () => {
		const after = rules.filter(
			(r) =>
				unscoped(r.selector).endsWith('.glass-surface::after') &&
				(r.at?.includes('prefers-reduced-transparency') || unscoped(r.selector).includes('data-reduced-transparency'))
		);
		expect(after.length).toBe(2);
		for (const rule of after) expect(rule.declarations['box-shadow']).toBe('inset 0 0 0 0.5px var(--glass-highlight)');
	});
});
