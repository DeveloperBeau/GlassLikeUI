/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import lensCss from '../../src/lib/styles/lens.css?raw';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { parseRules, resolveToken, type CssRule, type PageState } from '../helpers/cssCascade';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { render } from '@testing-library/svelte';
import GlassWrapper from '../wrappers/GlassWrapper.svelte';

/**
 * Glass and glass Button write their effect values inline, which beats any
 * :root token. Reduced transparency therefore has to override the properties
 * that read those values. jsdom evaluates neither media queries nor
 * pseudo-elements, so these work out the cascade from the compiled rules.
 */

const MEDIA = '@media (prefers-reduced-transparency: reduce)';
const ROOT = ":where(:root[data-reduced-transparency='true']) ";

type Path = 'media' | 'attribute';

/**
 * The declaration that wins for an element matched by every selector in
 * `matching`, with reduced transparency on through `path` (or off).
 */
function winning(
	rules: CssRule[],
	matching: string[],
	property: string,
	path: Path | null
): string | undefined {
	let best: { value: string; weight: number; order: number } | undefined;
	rules.forEach((rule, order) => {
		let selector = unscoped(rule.selector);
		if (rule.at !== null && !(path === 'media' && rule.at === MEDIA)) return;
		if (selector.startsWith(ROOT)) {
			if (path !== 'attribute') return;
			selector = selector.slice(ROOT.length);
		}
		const value = rule.declarations[property];
		if (value === undefined || !matching.includes(selector)) return;
		const weight = specificity(rule.selector);
		if (!best || weight > best.weight || (weight === best.weight && order > best.order)) {
			best = { value, weight, order };
		}
	});
	return best?.value;
}

const SHEETS: [string, CssRule[]][] = [
	['Glass.svelte', componentRules(glassSource)],
	['lens.css', parseRules(lensCss)]
];

const BACKDROP = ['.glass-surface::before', '.glass-surface.has-lensing::before'];

describe.each(SHEETS)('%s surfaces', (_name, rules) => {
	it('keeps the blur and the lens when nothing asks otherwise', () => {
		expect(winning(rules, BACKDROP, 'backdrop-filter', null)).toBe(
			'blur(var(--glass-blur)) saturate(var(--glass-saturation))'
		);
		expect(winning(rules, BACKDROP, 'filter', null)).toBe('url(#glass-lens-refract)');
		expect(winning(rules, ['.glass-surface'], 'background', null)).toBe('var(--glass-surface-bg)');
		expect(winning(rules, ['.glass-surface::before'], 'background', null)).toBeUndefined();
		expect(winning(rules, ['.glass-surface::after'], 'mix-blend-mode', null)).toBe('overlay');
	});

	describe.each<Path>(['media', 'attribute'])('under the %s path', (path) => {
		it('drops the blur', () => {
			expect(winning(rules, BACKDROP, 'backdrop-filter', path)).toBe('none');
			expect(winning(rules, BACKDROP, '-webkit-backdrop-filter', path)).toBe('none');
		});

		it('drops the lens filter', () => {
			expect(winning(rules, BACKDROP, 'filter', path)).toBe('none');
		});

		it('leaves the background to the token, so a background of the page still wins', () => {
			expect(winning(rules, ['.glass-surface'], 'background', path)).toBe('var(--glass-surface-bg)');
			expect(winning(rules, ['.glass-surface::before'], 'background', path)).toBeUndefined();
		});

		it('drops the blended highlight', () => {
			expect(winning(rules, ['.glass-surface::after'], 'background', path)).toBe('none');
			expect(winning(rules, ['.glass-surface::after'], 'mix-blend-mode', path)).toBe('normal');
		});
	});
});

const BUTTON = componentRules(buttonSource);
const mix = (colour: string, strength: string) =>
	`color-mix( in srgb, ${colour} calc(var(--btn-glass-opacity) * ${strength}), rgb(var(--glass-surface-color, 28, 28, 30)) )`;
const tidy = (value: string | undefined) => value?.replace(/\s+/g, ' ');

describe('glass Button', () => {
	it('keeps its blur when nothing asks otherwise', () => {
		expect(winning(BUTTON, ['.button.is-glass::before'], 'backdrop-filter', null)).toBe(
			'blur(var(--btn-glass-blur)) saturate(var(--btn-glass-saturation))'
		);
	});

	describe.each<Path>(['media', 'attribute'])('under the %s path', (path) => {
		it('drops the blur', () => {
			expect(winning(BUTTON, ['.button.is-glass::before'], 'backdrop-filter', path)).toBe('none');
			expect(winning(BUTTON, ['.button.is-glass::before'], '-webkit-backdrop-filter', path)).toBe(
				'none'
			);
		});

		it.each([
			['at rest', '', '93%'],
			['on hover', ':hover', '76%'],
			['when pressed', ':active', '60%']
		])('fills plain glass solid %s', (_state, pseudo, strength) => {
			const matching = ['.button.is-glass::before', `.button.is-glass${pseudo}::before`];
			expect(tidy(winning(BUTTON, matching, 'background', path))).toBe(mix('white', strength));
		});

		it.each([
			['at rest', '', 'var(--color-accent)'],
			['on hover', ':hover', 'var(--color-accent-active)'],
			['when pressed', ':active', 'var(--color-accent-active)']
		])('fills tinted glass with solid accent %s', (_state, pseudo, fill) => {
			const matching = [
				'.button.is-glass::before',
				`.button.is-glass${pseudo}::before`,
				'.button.is-glass.is-tinted::before',
				`.button.is-glass.is-tinted${pseudo}::before`
			];
			expect(winning(BUTTON, matching, 'background', path)).toBe(fill);
		});

		it('puts the on-accent label, white by default, on the solid accent', () => {
			const matching = ['.button.is-glass', '.button.is-glass.is-tinted'];
			expect(winning(BUTTON, matching, 'color', path)).toBe('var(--color-on-accent, white)');
			expect(winning(BUTTON, matching, 'color', null)).toBe('var(--color-on-accent, white)');
		});
	});
});

describe('a tinted Glass', () => {
	const rules = componentRules(glassSource);
	const BASE = ['.glass-surface', '.glass-surface:where(.has-tint)'];
	const LAYER = ['.glass-surface::before', '.glass-surface:where(.has-tint)::before'];

	it('is left alone when nothing asks otherwise', () => {
		expect(winning(rules, BASE, 'background', null)).toBe('var(--glass-surface-bg)');
		expect(winning(rules, LAYER, 'background', null)).toBeUndefined();
	});

	it.each<Path>(['media', 'attribute'])('sits over an opaque base under the %s path', (path) => {
		expect(winning(rules, BASE, 'background', path)).toBe(
			'rgb(var(--glass-surface-color, 28, 28, 30))'
		);
		expect(winning(rules, LAYER, 'background', path)).toBe('var(--glass-surface-bg)');
	});

	it('adds nothing to the specificity of the rule it replaces', () => {
		for (const rule of rules.filter((r) => r.selector.includes('has-tint'))) {
			expect(specificity(rule.selector)).toBe(
				specificity(rule.selector.replace(/:where\(\.has-tint[^)]*\)\)?/, ''))
			);
		}
	});

	const surface = (props: Record<string, unknown>) =>
		render(GlassWrapper, { props: { content: 'x', ...props } }).container.querySelector(
			'.glass-surface'
		);

	it('is marked when it has a tint', () => {
		expect(surface({ tint: 'rgba(255, 0, 0, 0.3)' })).toHaveClass('has-tint');
		expect(surface({ tint: 'rgba(255, 0, 0, 0.3)', motion: true })).toHaveClass('has-tint');
	});

	it('is not marked without one', () => {
		expect(surface({})).not.toHaveClass('has-tint');
	});

	it.each([
		'background: red',
		'color: white; background-color: red;',
		'BACKGROUND-IMAGE : url(x.png)'
	])('is not marked when the page paints it with "%s"', (style) => {
		expect(surface({ tint: 'rgba(255, 0, 0, 0.3)', style })).not.toHaveClass('has-tint');
	});

	it('is still marked beside styles that only mention a background', () => {
		expect(
			surface({ tint: 'red', style: '--card-background: blue; background-clip: text' })
		).toHaveClass('has-tint');
	});
});

describe('the root tokens', () => {
	const page = (theme: 'dark' | 'light', path: Path): PageState => ({
		attributes: {
			...(theme === 'light' ? { 'data-theme': 'light' } : {}),
			...(path === 'attribute' ? { 'data-reduced-transparency': 'true' } : {})
		},
		features: { reducedTransparency: path === 'media' }
	});

	describe.each([
		['dark', 'rgba(0, 0, 0, 0.98)'],
		['light', 'rgba(255, 255, 255, 0.98)']
	] as const)('in the %s theme', (theme, nav) => {
		it.each<Path>(['media', 'attribute'])('are solid under the %s path', (path) => {
			const state = page(theme, path);
			// The light theme block outranks a bare :root media rule.
			expect(resolveToken(tokensCss, '--glass-opacity', state)).toBe('1');
			// The exact colour: an alpha check alone would take the dark bar in the light theme.
			expect(resolveToken(tokensCss, '--glass-nav-bg', state)).toBe(nav);
		});

		it.each<Path>(['media', 'attribute'])(
			'stay solid when more contrast is asked for too, through the %s path',
			(path) => {
				const state = page(theme, path);
				state.features.moreContrast = true;
				if (path === 'attribute') state.attributes['data-contrast'] = 'more';
				expect(resolveToken(tokensCss, '--glass-opacity', state)).toBe('1');
			}
		);
	});

	describe.each(['dark', 'light'] as const)('with more contrast in the %s theme', (theme) => {
		const attributes: Record<string, string> =
			theme === 'light' ? { 'data-theme': 'light' } : {};

		it.each<[string, PageState]>([
			['media query', { attributes, features: { moreContrast: true } }],
			['data attribute', { attributes: { ...attributes, 'data-contrast': 'more' }, features: {} }]
		])('raises the opacity and the border through the %s', (_path, state) => {
			expect(resolveToken(tokensCss, '--glass-opacity', state)).toBe('0.98');
			expect(resolveToken(tokensCss, '--glass-border-width', state)).toBe('1.5px');
		});
	});

	it.each([
		['dark', {}, 'rgba(0, 0, 0, 0.7)'],
		['light', { 'data-theme': 'light' }, 'rgba(255, 255, 255, 0.85)']
	])('leave the %s navigation bar alone by default', (_theme, attributes, expected) => {
		expect(
			resolveToken(tokensCss, '--glass-nav-bg', {
				attributes: attributes as Record<string, string>,
				features: {}
			})
		).toBe(expected);
	});
});
