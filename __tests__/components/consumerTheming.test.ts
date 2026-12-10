/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import toggleSource from '../../src/lib/components/interactive/Toggle.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';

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
		expect(rule(toggleSource, '.toggle-input:checked ~ .toggle-track')?.['background']).toBe('var(--_track-on)');
		expect(rule(toggleSource, '.toggle')?.['--_track-on']).toBe('var(--glass-track-checked, var(--color-accent))');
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

describe('the plain glass Button fill tokens', () => {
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
