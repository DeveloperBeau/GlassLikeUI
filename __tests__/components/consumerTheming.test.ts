/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import toggleSource from '../../src/lib/components/interactive/Toggle.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { VARIANT_CONFIG } from '../../src/lib/constants/variants';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/** Colours a page can change through a token, with the defaults it had before. */

const rule = (source: string, selector: string, at: string | null = null) =>
	componentRules(source).find((r) => r.at === at && unscoped(r.selector) === selector)
		?.declarations;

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
		['the data attribute', null, ":where(:root[data-reduced-transparency='true']) "]
	])('follows --color-on-accent through %s', (_path, at, prefix) => {
		expect(rule(buttonSource, `${prefix}.button.is-glass.is-tinted`, at)?.['color']).toBe(
			'var(--color-on-accent, white)'
		);
	});
});

describe('the plain glass Button on hover, dark theme', () => {
	const hover = rule(buttonSource, '.button.is-glass:hover::before')!['background']!;
	const factor = Number(
		/^rgba\(255, 255, 255, calc\(var\(--btn-glass-opacity\) \* ([\d.]+)\)\)$/.exec(hover)![1]
	);
	const alpha = VARIANT_CONFIG.regular.opacityDark * factor;
	const label: Rgb = hex('#f5f5f7');

	// What can sit under the button on the default dark surfaces: the page, the
	// dark sheet, and a solid panel in the surface colour.
	it.each<[string, Rgb]>([
		['black page', [0, 0, 0]],
		['dark sheet', [26, 26, 28]],
		['solid panel', [28, 28, 30]]
	])('keeps the label at 4.5:1 over a %s', (_name, under) => {
		const fill = under.map((c) => alpha * 255 + (1 - alpha) * c) as Rgb;
		expect(contrast(label, fill)).toBeGreaterThanOrEqual(4.5);
	});

	it('is still brighter than at rest', () => {
		expect(factor).toBeGreaterThan(1);
	});

	it.each<[string, string | null, string]>([
		['the media query', '@media (prefers-reduced-transparency: reduce)', ''],
		['the data attribute', null, ":where(:root[data-reduced-transparency='true']) "]
	])('uses the same strength when solid, through %s', (_path, at, prefix) => {
		expect(rule(buttonSource, `${prefix}.button.is-glass:hover::before`, at)?.['background']).toContain(
			`calc(var(--btn-glass-opacity) * ${factor * 100}%)`
		);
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
