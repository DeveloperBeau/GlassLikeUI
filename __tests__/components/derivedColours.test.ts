/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * A token worked out from --color-accent on :root is resolved there, so a part
 * under a wrapper with its own accent would inherit the root's shade. A page's
 * override of such a token on :root has to keep working, and CSS cannot tell it
 * from the library's own value, so the shades are worked out again only where a
 * scope is known: a marked element, or one that sets the colour inline.
 */

const shades = (colour: string, entries: [string, string][]) =>
	Object.fromEntries(
		entries.map(([name, mix]) => [`--color-${colour}-${name}`, `color-mix(in srgb, var(--color-${colour}) ${mix})`])
	);

const ACCENT = shades('accent', [
	['hover', '92%, black'],
	['active', '85%, black'],
	['10', '10%, transparent'],
	['15', '15%, transparent'],
	['25', '25%, transparent'],
	['50', '50%, transparent']
]);
const DANGER = shades('danger', [
	['hover', '92%, black'],
	['active', '85%, black']
]);

const declared = (selector: string) =>
	parseRules(tokensCss)
		.filter((r) => r.at === null && r.selector === selector)
		.reduce<Record<string, string>>((all, r) => Object.assign(all, r.declarations), {});

describe('the shades on :root', () => {
	const root = { attributes: {}, features: {} };

	it.each(Object.entries({ ...ACCENT, ...DANGER }))('still declare %s', (name, value) => {
		expect(resolveToken(tokensCss, name, root)).toBe(value);
	});
});

/**
 * A scope with its own accent also drops the accent toned glass measured for
 * its own accent, so accent text inside keeps the scope's accent.
 */
const LOCAL_ACCENT = { '--glass-fg-accent': 'initial', ...ACCENT };

describe('a scope with its own colours', () => {
	it('marked with the class, works every shade out again', () => {
		expect(declared(':where(.glass-accent-scope)')).toEqual({ ...LOCAL_ACCENT, ...DANGER });
	});

	it('that sets the accent inline, works the accent shades out again', () => {
		expect(declared(":where([style*='--color-accent:'])")).toEqual(LOCAL_ACCENT);
	});

	it('that sets the danger colour inline, works the danger shades out again', () => {
		expect(declared(":where([style*='--color-danger:'])")).toEqual(DANGER);
	});
});

// New in this release, so there is no :root override of these to keep: they
// follow the accent where the button is, with nothing to mark.
describe('solid prominent glass under reduced transparency', () => {
	const rules = componentRules(buttonSource);

	describe.each<[string, string | null, string]>([
		['the media query', '@media (prefers-reduced-transparency: reduce)', ''],
		['the data attribute', null, ":where([data-reduced-transparency='true']) "]
	])('through %s', (_path, at, prefix) => {
		it.each([':hover', ':active'])('shades the local accent on %s', (pseudo) => {
			expect(
				declarationsOf(rules, `${prefix}.button.is-glass.is-tinted${pseudo}`, at)?.['background']
			).toBe('color-mix(in srgb, var(--color-accent) 85%, black)');
		});
	});
});
