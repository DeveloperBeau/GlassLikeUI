/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { compile } from 'svelte/compiler';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { alphaOf, parseRules, resolveToken, type PageState } from '../helpers/cssCascade';

/**
 * The sheet honours prefers-reduced-transparency: no blur on the sheet or the
 * backdrop, and a near opaque background in both themes. jsdom evaluates no
 * media queries, so these read the stylesheet text and work out the cascade.
 */

type Theme = 'dark' | 'light';
type Path = 'none' | 'media' | 'attribute';

function page(theme: Theme, path: Path, narrow = false): PageState {
	return {
		attributes: {
			...(theme === 'light' ? { 'data-theme': 'light' } : {}),
			...(path === 'attribute' ? { 'data-reduced-transparency': 'true' } : {})
		},
		features: { reducedTransparency: path === 'media', narrow }
	};
}

const token = (name: string, state: PageState) => resolveToken(tokensCss, name, state);
const themes: Theme[] = ['dark', 'light'];

const sheetCss = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
const sheetRule = (selector: RegExp) => parseRules(sheetCss).find((r) => selector.test(r.selector));

describe('with no preference the sheet is unchanged', () => {
	it.each(themes)('keeps the frosted look in the %s theme', (theme) => {
		const state = page(theme, 'none');
		expect(token('--glass-blur-nav', state)).toBe('24px');
		expect(token('--glass-backdrop-blur', state)).toBe('4px');
		expect(token('--glass-sheet-bg', state)).toBe(
			theme === 'dark' ? 'rgba(28, 28, 30, 0.80)' : 'rgba(255, 255, 255, 0.88)'
		);
	});

	it('keeps the smaller nav blur on a narrow viewport', () => {
		expect(token('--glass-blur-nav', page('dark', 'none', true))).toBe('16px');
	});
});

describe.each<[string, Path]>([
	['the prefers-reduced-transparency media query', 'media'],
	['the data-reduced-transparency attribute', 'attribute']
])('under %s', (_name, path) => {
	describe.each(themes)('in the %s theme', (theme) => {
		for (const narrow of [false, true]) {
			const viewport = narrow ? 'on a narrow viewport' : 'on a wide viewport';

			it(`clears the sheet blur ${viewport}`, () => {
				expect(token('--glass-blur-nav', page(theme, path, narrow))).toBe('0px');
			});
		}

		it('clears the backdrop blur', () => {
			expect(token('--glass-backdrop-blur', page(theme, path))).toBe('0px');
		});

		it('makes the sheet background near opaque, in the theme colour', () => {
			const value = token('--glass-sheet-bg', page(theme, path))!;
			expect(alphaOf(value)).toBeGreaterThanOrEqual(0.95);
			expect(value).toBe(theme === 'dark' ? 'rgba(28, 28, 30, 0.98)' : 'rgba(255, 255, 255, 0.98)');
		});
	});
});

describe('the sheet reads the tokens', () => {
	it('dims the page behind with no blur, so Safari tints the strip under its toolbar to match', () => {
		const rule = sheetRule(/^\.sheet-backdrop\.svelte-\w+$/);
		expect(rule?.declarations.background).toBe('rgba(0, 0, 0, 0.4)');
		expect(rule?.declarations['backdrop-filter']).toBeUndefined();
		expect(rule?.declarations['-webkit-backdrop-filter']).toBeUndefined();
	});

	it('has no literal blur(4px) left outside the token fallback', () => {
		expect(sheetCss.replace(/var\(--glass-backdrop-blur, 4px\)/g, '')).not.toMatch(/blur\(\s*4px\s*\)/);
	});

	it('blurs the sheet itself with the nav blur token and paints the sheet token', () => {
		const rule = sheetRule(/^\.sheet-container\.svelte-\w+$/);
		expect(rule?.declarations['backdrop-filter']).toContain('blur(var(--glass-blur-nav))');
		expect(rule?.declarations['-webkit-backdrop-filter']).toContain('blur(var(--glass-blur-nav))');
		expect(rule?.declarations['background']).toBe('var(--glass-sheet-bg)');
	});
});
