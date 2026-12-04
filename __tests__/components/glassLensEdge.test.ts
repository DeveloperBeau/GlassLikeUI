/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import lensCss from '../../src/lib/styles/lens.css?raw';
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

	it('blends the sheen normally, so the surface is not its own backdrop root', () => {
		for (const rule of surfaceRules.filter((r) => r.at === null)) {
			const blend = rule.declarations['mix-blend-mode'];
			if (blend !== undefined) expect(blend, unscoped(rule.selector)).toBe('normal');
		}
	});

	it('keeps a specular rim in the highlight colour', () => {
		const after = surfaceRules.filter((r) => r.at === null && unscoped(r.selector) === '.glass-surface::after');
		const shadow = Object.assign({}, ...after.map((r) => r.declarations))['box-shadow'] as string;
		expect(insetShadows(shadow)).toContain('inset 0 0 0 0.5px var(--glass-highlight)');
	});
});
