/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { parseRules } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, luminance, type Rgb } from '../helpers/contrast';

/**
 * Parts a page places on toned glass follow the tone, not the theme: the rows
 * of a plain List, which has no card, and a plain Button, such as one in a
 * NavigationBar. Each reads the tone first, with the theme colour as the
 * fallback, so off toned glass nothing changes. toneSurfaces.browser.ts
 * measures the same from the page in every engine.
 */

const RULES = parseRules(tokensCss);
const row = componentRules(listRowSource);
const button = componentRules(buttonSource);

function at(rules: typeof row, selector: string): Record<string, string> {
	const found = declarationsOf(rules, selector);
	expect(found, `no rule for ${selector}`).toBeDefined();
	return found!;
}

/** Everything the stylesheet sets on a surface of this tone with no step attributes. */
function toneTokens(tone: 'light' | 'dark'): Record<string, string> {
	const selector = `:where([data-glass-tone='${tone}'])`;
	return Object.assign({}, ...RULES.filter((rule) => rule.at === null && rule.selector === selector).map((rule) => rule.declarations));
}

describe('ListRow text on toned glass', () => {
	it.each([
		['.row-title', 'var(--glass-fg, var(--color-text, var(--glass-text-color-default)))'],
		['.row-subtitle', 'var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))'],
		['.row-trailing', 'var(--glass-fg-secondary, var(--color-text-tertiary))']
	])('%s reads the tone first, with the theme colour as the fallback', (selector, value) => {
		expect(at(row, selector)['color']).toBe(value);
	});
});

describe('ListRow hover and press on toned glass', () => {
	it('reads the tone shading first, with the theme fills as the fallback', () => {
		expect(at(row, '.list-row.interactive:hover')['background']).toBe('var(--_tone-hover, var(--glass-hover-subtle))');
		expect(at(row, '.list-row.interactive:active')['background']).toBe('var(--_tone-press, var(--_highlight))');
	});

	it('derives the shading from --glass-fg-wash, with no fallback, so it is unset off toned glass', () => {
		const own = at(row, '.list-row');
		expect(own['--_tone-hover']).toBe('color-mix(in srgb, var(--glass-fg-wash) 50%, transparent)');
		expect(own['--_tone-press']).toBe('var(--glass-fg-wash)');
	});

	it('takes no shading on a List card, which resets --glass-fg-wash', () => {
		const reset = RULES.find((rule) => rule.selector.includes('.list.list-card') && rule.declarations['--glass-fg'] === 'initial');
		expect(reset).toBeDefined();
		expect(reset!.declarations['--glass-fg-wash']).toBe('initial');
	});

	/** Greys the glass may be, from black to white. */
	const GREYS: Rgb[] = Array.from({ length: 52 }, (_, i) => [i * 5, i * 5, i * 5] as Rgb);

	describe.each(['light', 'dark'] as const)('the %s tone', (tone) => {
		const tokens = toneTokens(tone);
		const fg = colour(tokens['--glass-fg']!);
		const press = colour(tokens['--glass-fg-wash']!);
		const hover = colour(`color-mix(in srgb, ${tokens['--glass-fg-wash']} 50%, transparent)`);

		it('leans away from the label: white under a dark label, black under a light one', () => {
			expect(press.rgb).toEqual(luminance(fg.rgb) > 0.5 ? [0, 0, 0] : [255, 255, 255]);
			expect(press.alpha).toBeGreaterThan(0);
			expect(hover.alpha).toBeGreaterThan(0);
			expect(hover.alpha).toBeLessThan(press.alpha);
		});

		it('never lowers the contrast of the label under the pointer or while held', () => {
			for (const surface of GREYS) {
				const rest = contrast(fg.rgb, surface);
				for (const wash of [hover, press]) {
					expect(contrast(fg.rgb, over(wash, surface)), `on ${surface}`).toBeGreaterThanOrEqual(rest);
				}
			}
		});
	});
});

describe('plain Button on toned glass', () => {
	it('reads the accent the glass measured first, with the theme accent text as the fallback', () => {
		expect(at(button, '.button.variant-plain')['color']).toBe('var(--glass-fg-accent, var(--_accent-text))');
		expect(at(button, '.button.variant-plain:hover')['color']).toBe('var(--glass-fg-accent, var(--_accent-text-hover))');
	});

	it('keeps its own danger text when destructive, as the measured accent is the glass accent', () => {
		expect(at(button, '.button.variant-plain.role-destructive')['color']).toBe('var(--_accent-text)');
		expect(at(button, '.button.variant-plain.role-destructive:hover')['color']).toBe('var(--_accent-text-hover)');
	});
});
