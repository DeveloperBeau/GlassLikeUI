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

/**
 * The layers that draw the rim in each sheet. Glass draws it with a .glass-rim
 * element before its content; lens.css keeps ::after for markup without one.
 */
const RIM_LAYERS: Record<string, string[]> = {
	'Glass.svelte': ['.glass-rim'],
	'lens.css': ['.glass-surface::after', '.glass-rim']
};

/** The inset shadows of a box-shadow list, split at top level commas. */
function insetShadows(value: string): string[] {
	return value
		.split(/,(?![^(]*\))/)
		.map((part) => part.trim())
		.filter((part) => part.startsWith('inset'));
}

describe.each(SHEETS)('%s glass edge', (name, rules) => {
	const surfaceRules = rules.filter((r) => /\.glass-(surface|rim)\b/.test(unscoped(r.selector)));

	it('finds the surface rules', () => {
		expect(surfaceRules.length).toBeGreaterThan(5);
	});

	it('applies no SVG filter to any glass layer, so nothing can displace the shape', () => {
		for (const rule of surfaceRules) {
			expect(rule.declarations.filter ?? '', unscoped(rule.selector)).not.toMatch(/url\(/);
		}
	});

	const rimShadow = (layer: string) => {
		const rim = surfaceRules.filter((r) => r.at === null && unscoped(r.selector) === layer);
		return Object.assign({}, ...rim.map((r) => r.declarations))['box-shadow'] as string;
	};

	it('draws the rim with inset shadows that have no offset, so every side matches', () => {
		for (const layer of RIM_LAYERS[name]!) {
			const insets = insetShadows(rimShadow(layer));
			expect(insets.length, layer).toBeGreaterThanOrEqual(2);
			for (const inset of insets) expect(inset, inset).toMatch(/^inset 0 0 /);
		}
	});

	it('keeps a specular rim in the highlight colour', () => {
		for (const layer of RIM_LAYERS[name]!) {
			expect(insetShadows(rimShadow(layer)), layer).toContain('inset 0 0 0 0.5px var(--glass-highlight)');
		}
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
		// (isolation, or z-index 2 for markup without a rim element) and is
		// safe, so only the rule's subject is checked.
		const blends = sheets
			.flatMap(([name, rules]) => rules.map((rule) => ({ name, rule, selector: unscoped(rule.selector) })))
			.filter(({ selector }) => /\.glass-(surface|squircle|content|rim)\b/.test(subject(selector)))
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
		for (const layer of ['.glass-squircle::before', '.glass-squircle::after', '.glass-squircle > .glass-rim']) {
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

describe.each(SHEETS)('%s reduced transparency rim', (name, rules) => {
	it('drops the soft glow and keeps the thin rim, on both the media and attribute paths', () => {
		for (const layer of RIM_LAYERS[name]!) {
			const rim = rules.filter(
				(r) =>
					unscoped(r.selector).endsWith(layer) &&
					(r.at?.includes('prefers-reduced-transparency') || unscoped(r.selector).includes('data-reduced-transparency'))
			);
			expect(rim.length, layer).toBe(2);
			for (const rule of rim) expect(rule.declarations['box-shadow']).toBe('inset 0 0 0 0.5px var(--glass-highlight)');
		}
	});
});

describe('the rim element', () => {
	const glass = componentRules(glassSource);
	const lens = parseRules(lensCss);
	const base = (rules: CssRule[], selector: string) =>
		Object.fromEntries(
			Object.entries(
				Object.assign({}, ...rules.filter((r) => r.at === null && unscoped(r.selector) === selector).map((r) => r.declarations)) as Record<string, string>
			).map(([property, value]) => [property, value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')')])
		) as Record<string, string>;
	const LOOK = ['position', 'inset', 'z-index', 'border-radius', 'pointer-events', 'border', 'box-shadow', 'background'];

	it('draws the same rim in Glass.svelte and lens.css, and as lens.css draws it on ::after', () => {
		const rim = base(glass, '.glass-rim');
		for (const property of LOOK) {
			expect(rim[property], property).toBeDefined();
			expect(base(lens, '.glass-rim')[property], `lens.css ${property}`).toBe(rim[property]);
			// ::after sits over the content at z-index 1; the element is under it in tree order.
			if (property !== 'z-index') expect(base(lens, '.glass-surface::after')[property], `lens.css ::after ${property}`).toBe(rim[property]);
		}
	});

	it('is the only rim on a surface that has one, with the content on top in tree order', () => {
		expect(base(lens, '.glass-surface.has-rim::after').content).toBe('none');
		expect(base(lens, '.glass-surface.has-rim > .glass-content')['z-index']).toBe('auto');
		// Only a card with floatInPlace lets go of its isolation, and only while a panel floats in place in it.
		expect(base(lens, ".glass-surface.has-rim[data-float-in-place]:not(.is-interactive):has([data-layer='page'])").isolation).toBe('auto');
		expect(base(lens, ".glass-surface.has-rim[data-float-in-place]:not(.is-interactive):has([data-layer='page']) > .glass-content").isolation).toBe('auto');
		expect(base(glass, ".glass-surface[data-float-in-place]:not(.is-interactive):has([data-layer='page'])").isolation).toBe('auto');
		expect(base(glass, ".glass-surface[data-float-in-place]:not(.is-interactive):has([data-layer='page']) > .glass-content").isolation).toBe('auto');
		for (const rules of [glass, lens]) {
			const released = rules.filter((r) => r.declarations.isolation === 'auto');
			for (const rule of released) {
				expect(unscoped(rule.selector), unscoped(rule.selector)).toContain('[data-float-in-place]');
				expect(unscoped(rule.selector), unscoped(rule.selector)).toContain(':not(.is-interactive)');
			}
		}
		expect(base(glass, '.glass-content')['z-index']).toBe('auto');
		expect(base(glass, '.glass-surface::after').content).toBeUndefined();
	});
});
