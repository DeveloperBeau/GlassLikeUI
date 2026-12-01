/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import toggleSource from '../../src/lib/components/interactive/Toggle.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { VARIANT_CONFIG } from '../../src/lib/constants/variants';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/** Colours a page can change through a token, with the defaults it had before. */

const rule = (source: string, selector: string, at: string | null = null) =>
	declarationsOf(componentRules(source), selector, at);

const unset = (name: string) => {
	for (const attributes of [{}, { 'data-theme': 'light' }]) {
		expect(
			resolveToken(tokensCss, name, {
				attributes: attributes as Record<string, string>,
				features: {}
			})
		).toBeUndefined();
	}
	// Not declared by any other rule either, so a value set on any ancestor wins.
	expect(parseRules(tokensCss).filter((r) => name in r.declarations)).toEqual([]);
};

describe('the checked Toggle track', () => {
	it('reads --glass-track-checked and defaults to the accent', () => {
		expect(rule(toggleSource, '.toggle-input:checked ~ .toggle-track')?.['background']).toBe(
			'var(--glass-track-checked, var(--color-accent))'
		);
	});

	it('leaves the token unset', () => unset('--glass-track-checked'));
});

describe.each([
	['filled Button', buttonSource, '.button.variant-filled', '--color-on-accent'],
	['filled IconButton', iconButtonSource, '.icon-button.variant-filled', '--color-on-accent'],
	['destructive Button', buttonSource, '.button.variant-destructive', '--color-on-danger']
])('the %s label', (_name, source, selector, name) => {
	it(`reads ${name} and defaults to white`, () => {
		expect(rule(source, selector)?.['color']).toBe(`var(${name}, white)`);
	});

	it('leaves the token unset', () => unset(name));
});

describe('the solid prominent glass label under reduced transparency', () => {
	it.each<[string, string | null, string]>([
		['the media query', '@media (prefers-reduced-transparency: reduce)', ''],
		['the data attribute', null, ":where([data-reduced-transparency='true']) "]
	])('follows --color-on-accent through %s', (_path, at, prefix) => {
		expect(rule(buttonSource, `${prefix}.button.is-glass.is-tinted`, at)?.['color']).toBe(
			'var(--color-on-accent, white)'
		);
	});
});

describe('the plain glass Button label, dark theme', () => {
	/** How many times --btn-glass-opacity the white fill is in each state. */
	const factor = (pseudo: string) => {
		const value = rule(buttonSource, `.button.is-glass${pseudo}::before`)!['background']!;
		// The library fill is the innermost fallback of the page's tokens.
		return Number(
			/rgba\(255, 255, 255, calc\(var\(--btn-glass-opacity\) \* ([\d.]+)\)\)\)+$/.exec(value)![1]
		);
	};
	const label: Rgb = hex('#f5f5f7');
	const STATES = [
		['at rest', ''],
		['on hover', ':hover'],
		['when pressed', ':active']
	] as const;

	// The lightest of these bounds the rest: the dark sheet (0.80 of 28,28,30)
	// over the 40% black backdrop over a white page, worked out in
	// sheetFocusRing.test.ts.
	const UNDER: [string, Rgb][] = [
		['black page', [0, 0, 0]],
		['dark sheet over a black page', [22.4, 22.4, 24]],
		['solid panel', [28, 28, 30]],
		['dark sheet over a white page', [53, 53, 54.6]]
	];

	describe.each(STATES)('%s', (_name, pseudo) => {
		it.each(UNDER)('keeps 4.5:1 over a %s', (_surface, under) => {
			const alpha = VARIANT_CONFIG.regular.opacityDark * factor(pseudo);
			const fill = under.map((c) => alpha * 255 + (1 - alpha) * c) as Rgb;
			expect(contrast(label, fill)).toBeGreaterThanOrEqual(4.5);
		});
	});

	it('dims the fill on hover and again when pressed', () => {
		expect(factor(':hover')).toBeLessThan(factor(''));
		expect(factor(':active')).toBeLessThan(factor(':hover'));
	});

	describe.each<[string, string | null, string]>([
		['the media query', '@media (prefers-reduced-transparency: reduce)', ''],
		['the data attribute', null, ":where([data-reduced-transparency='true']) "]
	])('made solid through %s', (_path, at, prefix) => {
		it.each(STATES)('uses the same strength %s', (_name, pseudo) => {
			expect(rule(buttonSource, `${prefix}.button.is-glass${pseudo}`, at)?.['background']).toContain(
				`calc(var(--btn-glass-opacity) * ${Math.round(factor(pseudo) * 100)}%)`
			);
		});
	});
});

describe('the plain glass Button, light theme', () => {
	const LIGHT = ":where(:root[data-theme='light']) ";

	it.each([
		['at rest', '', 'var(--btn-glass-opacity)'],
		['on hover', ':hover', 'calc(var(--btn-glass-opacity) * 1.35)'],
		['when pressed', ':active', 'calc(var(--btn-glass-opacity) * 0.8)']
	])('keeps the fill it always had %s', (_name, pseudo, alpha) => {
		expect(rule(buttonSource, `${LIGHT}.button.is-glass${pseudo}::before`)?.['background']).toMatch(
			new RegExp(`rgba\\(255, 255, 255, ${alpha.replace(/[()*.]/g, '\\$&')}\\)\\)+$`)
		);
	});

	it('comes before the reduced transparency fills, so those still win', () => {
		const selectors = componentRules(buttonSource).map((r) => unscoped(r.selector));
		expect(selectors.indexOf(`${LIGHT}.button.is-glass:hover::before`)).toBeLessThan(
			selectors.indexOf(":where([data-reduced-transparency='true']) .button.is-glass:hover")
		);
	});
});

describe('the plain glass Button fill tokens', () => {
	const fill = (prefix: string, pseudo: string) =>
		rule(buttonSource, `${prefix}.button.is-glass${pseudo}::before`)!['background']!.replace(/\s+/g, ' ');
	const LIGHT = ":where(:root[data-theme='light']) ";

	describe.each([
		['dark', ''],
		['light', LIGHT]
	])('in the %s theme', (_theme, prefix) => {
		it('read --glass-button-fill at rest', () => {
			expect(fill(prefix, '')).toMatch(/^var\(--glass-button-fill, rgba\(.*\)\)$/);
		});

		// A page that sets only the resting fill must not see the library's
		// brighter one come back under the pointer.
		it.each([
			[':hover', '--glass-button-fill-hover'],
			[':active', '--glass-button-fill-active']
		])('read their own token on %s, else the resting one', (pseudo, name) => {
			expect(fill(prefix, pseudo)).toMatch(
				new RegExp(`^var\\(${name}, var\\(--glass-button-fill, rgba\\(.*\\)\\)\\)$`)
			);
		});
	});

	it.each(['--glass-button-fill', '--glass-button-fill-hover', '--glass-button-fill-active'])(
		'leaves %s unset',
		(name) => unset(name)
	);

	it('never reach the solid fills of reduced transparency, or prominent glass', () => {
		const others = componentRules(buttonSource).filter((r) =>
			/reduced-transparency|is-tinted/.test(`${r.at} ${r.selector}`)
		);
		expect(others.length).toBeGreaterThan(0);
		expect(JSON.stringify(others)).not.toContain('--glass-button-fill');
	});
});

describe('the Sheet width and content box', () => {
	it('caps the desktop width with --glass-sheet-max-width, 900px by default', () => {
		expect(rule(sheetSource, '.sheet-container', '@media (min-width: 769px)')?.['max-width']).toBe(
			'var(--glass-sheet-max-width, 900px)'
		);
	});

	it('leaves the width token unset', () => unset('--glass-sheet-max-width'));

	it('ends the content where the screen does', () => {
		expect(rule(sheetSource, '.sheet-content')?.['margin-bottom']).toBe(
			'var(--sheet-hidden-height, 0px)'
		);
	});

	it('also takes off the part of 100vh behind mobile browser bars', () => {
		expect(
			rule(sheetSource, '.sheet-content', '@supports (height: 100dvh)')?.['margin-bottom']
		).toBe('calc(var(--sheet-hidden-height, 0px) + 100vh - 100dvh)');
	});

	it('counts the top border inside the sheet height', () => {
		expect(rule(sheetSource, '.sheet-container')?.['box-sizing']).toBe('border-box');
	});
});
