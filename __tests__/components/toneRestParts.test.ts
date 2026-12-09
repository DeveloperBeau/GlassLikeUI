/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import disclosureGroupSource from '../../src/lib/components/list/DisclosureGroup.svelte?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import symbolSource from '../../src/lib/components/media/SymbolImage.svelte?raw';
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
const disclosure = componentRules(disclosureGroupSource);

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
	it('reads the tone row shading first, then --glass-fg-wash, then the theme fills', () => {
		expect(declarationsOf(row, '.list-row.interactive:hover', '@media (hover: hover)')?.['background']).toBe(
			'var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)))'
		);
		expect(at(row, '.list-row.interactive:active')['background']).toBe('var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)))');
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

describe('DisclosureGroup on toned glass, as a ListRow', () => {
	it.each([
		['.disclosure-group', 'var(--glass-fg, var(--color-text, var(--glass-text-color-default)))'],
		['.disclosure-subtitle', 'var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))']
	])('%s reads the tone first, with the theme colour as the fallback', (selector, value) => {
		expect(at(disclosure, selector)['color']).toBe(value);
	});

	it('draws the chevron in the tone secondary colour, as a ListRow draws its trailing part', () => {
		expect(at(disclosure, '.disclosure-group')['--_chevron']).toBe(
			'var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))'
		);
		expect(at(disclosure, '.disclosure-chevron')['color']).toBe('var(--_chevron)');
	});

	it('reads the same hover and press shading as a ListRow, derived the same way', () => {
		expect(declarationsOf(disclosure, '.disclosure-header:hover', '@media (hover: hover)')?.['background']).toBe(
			declarationsOf(row, '.list-row.interactive:hover', '@media (hover: hover)')?.['background']
		);
		expect(at(disclosure, '.disclosure-header:active')['background']).toBe(at(row, '.list-row.interactive:active')['background']);
		expect(at(disclosure, '.disclosure-group')['--_tone-hover']).toBe(at(row, '.list-row')['--_tone-hover']);
		expect(at(disclosure, '.disclosure-group')['--_tone-press']).toBe(at(row, '.list-row')['--_tone-press']);
	});
});

describe('plain Button on toned glass', () => {
	it('reads the accent the glass measured first, with the theme accent text as the fallback', () => {
		expect(at(button, '.button.variant-plain')['color']).toBe('var(--glass-fg-accent, var(--_accent-text))');
		expect(at(button, '.button.variant-plain:hover')['color']).toBe('var(--glass-fg-accent, var(--_accent-text-hover))');
	});

});

const UNFILLED = ['plain', 'outlined', 'tinted'].map((variant) => `.button.role-destructive.variant-${variant}`);

describe('outlined and tinted Buttons on toned glass', () => {
	it('read the measured accent first for the label and the outline', () => {
		expect(at(button, '.button.variant-outlined')['color']).toBe('var(--glass-fg-accent, var(--_accent-text))');
		expect(at(button, '.button.variant-outlined')['border']).toBe('1.5px solid var(--glass-fg-accent, var(--color-accent))');
		expect(at(button, '.button.variant-outlined:hover')['color']).toBe('var(--glass-fg-accent, var(--_accent-text-hover))');
		expect(at(button, '.button.variant-outlined:hover')['border-color']).toBe('var(--glass-fg-accent, var(--color-accent-hover))');
		expect(at(button, '.button.variant-tinted')['color']).toBe('var(--glass-fg-accent, var(--_accent-text))');
		expect(at(button, '.button.variant-tinted:hover')['color']).toBe('var(--glass-fg-accent, var(--_accent-text-hover))');
	});

	it.each([
		['.button.variant-outlined:hover', 'var(--_tone-wash-faint, var(--color-accent-10))'],
		['.button.variant-outlined:active', 'var(--_tone-wash, var(--color-accent-15))'],
		['.button.variant-tinted', 'var(--_tone-wash-faint, var(--color-accent-15))'],
		['.button.variant-tinted:hover', 'var(--_tone-wash, var(--color-accent-25))'],
		['.button.variant-tinted:active', 'var(--_tone-wash-faint, var(--color-accent-10))']
	])('%s fills with the shading that leans away from the label, then the accent wash', (selector, value) => {
		expect(at(button, selector)['background']).toBe(value);
	});

	it('derives the shading from --glass-fg-wash, with no fallback, so it is unset off toned glass', () => {
		const own = at(button, '.button');
		expect(own['--_tone-wash-faint']).toBe('color-mix(in srgb, var(--glass-fg-wash) 50%, transparent)');
		expect(own['--_tone-wash']).toBe('var(--glass-fg-wash)');
	});
});

describe('a destructive Button with no fill of its own on toned glass', () => {
	it('reads the danger text the glass measured, after a page --color-danger-text, not the measured accent', () => {
		for (const selector of UNFILLED) {
			expect(at(button, selector)['color']).toBe('var(--color-danger-text, var(--glass-fg-danger, var(--_accent-text)))');
			expect(at(button, `${selector}:hover`)['color']).toBe('var(--color-danger-text, var(--glass-fg-danger, var(--_accent-text-hover)))');
		}
		expect(at(button, '.button.role-destructive.variant-outlined')['border-color']).toBe('var(--glass-fg-danger, var(--color-accent))');
		expect(at(button, '.button.role-destructive.variant-outlined:hover')['border-color']).toBe('var(--glass-fg-danger, var(--color-accent-hover))');
	});

	// The test parser splits a selector list at every comma, so the rule is
	// found by what it declares.
	const optIns = () => RULES.filter((r) => r.at === null && ![undefined, 'initial'].includes(r.declarations['--_glass-tone-danger-strength-light']) && r.selector.includes('.glass-surface'));

	it('has the surface holding it measure danger text on its glass, from the theme strengths', () => {
		const [dark, light] = optIns();
		expect(dark!.selector).toMatch(/^:where\(\.glass-surface$/);
		expect(dark!.declarations).toEqual({
			'--_glass-tone-plain-danger': '1',
			'--_glass-tone-danger-strength-light': '72%',
			'--_glass-tone-danger-strength-dark': 'var(--glass-accent-text-strength, 33%)'
		});
		expect(light!.selector).toMatch(/^:where\(:root\[data-theme='light'\]\)\s+:where\(\.glass-surface$/);
		expect(light!.declarations).toEqual({
			'--_glass-tone-danger-strength-light': 'var(--glass-accent-text-strength, 72%)',
			'--_glass-tone-danger-strength-dark': '33%'
		});
		// Only a surface holding a destructive Button with no fill of its own asks.
		expect(tokensCss).toContain(':has(.button.role-destructive:is(.variant-plain, .variant-outlined, .variant-tinted))');
	});

	it('comes after the reset, which clears the request for a surface inside', () => {
		const reset = RULES.findIndex((r) => r.selector.includes('.list.list-card') && r.declarations['--glass-fg'] === 'initial');
		expect(RULES[reset]!.declarations['--_glass-tone-plain-danger']).toBe('initial');
		const optIn = RULES.findIndex((r) => r.declarations['--_glass-tone-plain-danger'] === '1');
		expect(optIn).toBeGreaterThan(reset);
	});
});

describe('accent text inside a scope with its own accent', () => {
	it.each([":where([style*='--color-accent:'])", ':where(.glass-accent-scope)'])(
		'%s drops the measured accent, and comes before the tone rules, so a toned surface keeps its own',
		(selector) => {
			const index = RULES.findIndex((r) => r.at === null && r.selector === selector && '--glass-fg-accent' in r.declarations);
			expect(index).toBeGreaterThanOrEqual(0);
			expect(RULES[index]!.declarations['--glass-fg-accent']).toBe('initial');
			const tone = RULES.findIndex((r) => r.selector === ":where([data-glass-tone='light'])" && '--glass-fg-accent' in r.declarations);
			expect(tone).toBeGreaterThan(index);
		}
	);
});

describe('SymbolImage under forced colours', () => {
	it('takes the system colour of the text around it, over its inline colour and its stroke attribute', () => {
		const forced = declarationsOf(componentRules(symbolSource), '.symbol-image', '@media (forced-colors: active)');
		expect(forced).toBeDefined();
		expect(forced!['color']).toBe('inherit !important');
		expect(forced!['stroke']).toBe('currentColor');
	});
});
