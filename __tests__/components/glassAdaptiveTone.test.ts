/// <reference types="vite/client" />
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from '@testing-library/svelte';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import GlassWrapper from '../wrappers/GlassWrapper.svelte';
import { parseRules, resolveToken, type PageState } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, type Rgb } from '../helpers/contrast';
import { chooseTone, secondaryStep, type BackdropTone } from '../../src/lib/actions/glassToneLogic';

/**
 * The tone tokens in glasslikeui.css and the components that read them. The
 * maths that picks a tone is tested in __tests__/actions. Here the colours the
 * stylesheet really paints are worked out from its text, and held to WCAG 2.2
 * AA over backdrops with each theme's glass fill on top.
 */

const rules = parseRules(tokensCss);
const at = (selector: string, media: string | null = null) => {
	const found = rules.filter((r) => r.selector === selector && r.at === media);
	return found.length ? Object.assign({}, ...found.map((r) => r.declarations)) as Record<string, string> : undefined;
};
const order = (selector: string) => rules.findIndex((r) => r.selector === selector);

/** The custom properties a toned surface ends up with, by source order. */
function toneTokens(tone: BackdropTone, step: string | null): Record<string, string> {
	const tokens: Record<string, string> = { ...at(`:where([data-glass-tone='${tone}'])`) };
	if (step) Object.assign(tokens, at(`:where([data-glass-tone='${tone}'][data-glass-tone-secondary='${step}'])`));
	if (step) Object.assign(tokens, at(`:where([data-glass-tone][data-glass-tone-secondary='${step}'])`));
	return tokens;
}

type Theme = 'dark' | 'light';
const page = (theme: Theme, reducedTransparency = false): PageState => ({
	attributes: theme === 'light' ? { 'data-theme': 'light' } : {},
	features: { reducedTransparency }
});

/** The glass fill of a theme, as --glass-surface-bg resolves on the root. */
function themeFill(theme: Theme, reducedTransparency = false) {
	const state = page(theme, reducedTransparency);
	const rgb = resolveToken(tokensCss, '--glass-surface-color', state)!;
	const opacity = resolveToken(tokensCss, '--glass-opacity', state)!;
	return colour(`rgba(${rgb.replace(/\s+/g, '')}, ${opacity})`.replace(/,/g, ', '));
}

const BACKDROPS: Array<[string, Rgb]> = [
	['white', [255, 255, 255]],
	['black', [0, 0, 0]],
	['mid grey', [119, 119, 119]],
	['accent blue', [0, 113, 227]],
	['yellow', [255, 214, 10]],
	['magenta', [200, 30, 160]]
];

describe('tone tokens in glasslikeui.css', () => {
	it.each(['dark', 'light'] as const)('hold 4.5:1 for text and 3:1 for glyphs in the %s theme', (theme) => {
		const fill = themeFill(theme);
		const seen = new Set<BackdropTone>();
		for (const [, backdrop] of BACKDROPS) {
			const surface = over(fill, backdrop);
			const tone = chooseTone([surface], null)!;
			seen.add(tone);
			const step = secondaryStep(tone, [surface]);
			const tokens = toneTokens(tone, step === 60 ? null : String(step));
			const primary = colour('var(--glass-fg)', tokens);
			const secondary = colour('var(--glass-fg-secondary)', tokens);
			expect(contrast(over(primary, surface), surface)).toBeGreaterThanOrEqual(4.5);
			expect(contrast(over(primary, surface), surface)).toBeGreaterThanOrEqual(3);
			expect(contrast(over(secondary, surface), surface)).toBeGreaterThanOrEqual(4.5);
		}
		expect([...seen].sort()).toEqual(['dark', 'light']);
	});

	it.each(['dark', 'light'] as const)(
		'follows the solid fill under reduced transparency in the %s theme',
		(theme) => {
			const fill = themeFill(theme, true);
			expect(fill.alpha).toBe(1);
			const expected: BackdropTone = theme === 'dark' ? 'dark' : 'light';
			for (const [, backdrop] of BACKDROPS) {
				expect(chooseTone([over(fill, backdrop)], null)).toBe(expected);
			}
		}
	);

	it('paints black on a light backdrop and white on a dark one', () => {
		expect(colour('var(--glass-fg)', toneTokens('light', null)).rgb).toEqual([0, 0, 0]);
		expect(colour('var(--glass-fg)', toneTokens('dark', null)).rgb).toEqual([255, 255, 255]);
	});

	it('dims secondary text to 60%, 80%, then the primary colour', () => {
		for (const tone of ['light', 'dark'] as const) {
			expect(colour('var(--glass-fg-secondary)', toneTokens(tone, null)).alpha).toBeCloseTo(0.6, 6);
			expect(colour('var(--glass-fg-secondary)', toneTokens(tone, '80')).alpha).toBeCloseTo(0.8, 6);
			expect(colour('var(--glass-fg-secondary)', toneTokens(tone, '100'))).toEqual(colour('var(--glass-fg)', toneTokens(tone, null)));
		}
	});

	it('mixes accent text toward the tone, as each theme does', () => {
		expect(toneTokens('light', null)['--glass-tone-text-toward']).toBe('black');
		expect(toneTokens('dark', null)['--glass-tone-text-toward']).toBe('white');
		expect(toneTokens('light', null)['--glass-tone-accent-strength']).toBe(
			resolveToken(tokensCss, '--glass-accent-text-strength', page('light'))
		);
		expect(toneTokens('dark', null)['--glass-tone-accent-strength']).toBe(
			resolveToken(tokensCss, '--glass-accent-text-strength', page('dark'))
		);
	});

	it('starts untoned glass, menus, popovers and dialogs afresh, before the tone rules', () => {
		// parseRules splits a selector list at its commas, so join it back.
		const resets = rules.filter((r) => r.declarations['--glass-fg'] === 'initial');
		expect(resets.map((r) => r.selector).join(', ')).toBe(
			":where(.glass-surface, [popover], [role='dialog'], [role='alertdialog'], [role='menu'])"
		);
		for (const reset of resets) {
			expect(reset.at).toBeNull();
			expect(reset.declarations['--glass-fg-secondary']).toBe('initial');
			expect(reset.declarations['--glass-tone-text-toward']).toBe('initial');
			expect(reset.declarations['--glass-tone-accent-strength']).toBe('initial');
			expect(rules.indexOf(reset)).toBeLessThan(order(":where([data-glass-tone='light'])"));
			expect(rules.indexOf(reset)).toBeLessThan(order(":where([data-glass-tone='dark'])"));
		}
	});

	it('keeps every tone rule at zero specificity, so a page can override it', () => {
		const toneRules = rules.filter((r) => r.selector.includes('data-glass-tone'));
		expect(toneRules.length).toBeGreaterThanOrEqual(6);
		for (const rule of toneRules) expect(rule.selector.startsWith(':where(')).toBe(true);
	});

	it('hands text to the system colour under forced colours', () => {
		const forced = at(':where([data-glass-tone])', '@media (forced-colors: active)')!;
		expect(forced['--glass-fg']).toBe('CanvasText');
		expect(forced['--glass-fg-secondary']).toBe('CanvasText');
	});
});

describe('Glass reads the tone', () => {
	const glass = componentRules(glassSource);

	it('colours its text with --glass-fg, inheriting the colour around it otherwise', () => {
		expect(declarationsOf(glass, '.glass-surface')!['color']).toBe('var(--glass-fg, currentColor)');
	});

	it('cross-fades the text, at once under reduced motion', () => {
		expect(declarationsOf(glass, '.glass-surface')!['transition']).toBe('color var(--transition)');
		expect(declarationsOf(glass, '.glass-surface.is-interactive')!['transition']).toContain('color var(--transition)');
		// --transition is 0s under reduced motion, by media query and by attribute.
		expect(at(':root', '@media (prefers-reduced-motion: reduce)')!['--transition']).toBe('0s');
		expect(at(":root[data-reduced-motion='true']")!['--transition']).toBe('0s');
	});
});

describe('controls on glass read the tone', () => {
	it('TabView tabs use the tone, with the theme colours as the fallback', () => {
		const tab = componentRules(tabViewSource);
		const item = declarationsOf(tab, '.tab-item')!;
		expect(item['color']).toBe('var(--glass-fg-secondary, var(--color-text-secondary))');
		expect(item['--_accent-text']).toContain('var(--glass-tone-accent-strength, var(--glass-accent-text-strength, 33%))');
		expect(item['--_accent-text']).toContain('var(--glass-tone-text-toward, var(--glass-text-toward, white))');
		expect(declarationsOf(tab, '.tab-item:not(.active):hover')!['color']).toBe('var(--glass-fg, var(--color-text))');
	});

	it('a plain IconButton uses the tone of the glass it sits on', () => {
		const icon = componentRules(iconButtonSource);
		expect(declarationsOf(icon, '.icon-button')!['color']).toBe('var(--glass-fg-secondary, var(--color-text-secondary))');
		expect(declarationsOf(icon, '.icon-button:hover')!['color']).toBe('var(--glass-fg, var(--color-text))');
	});

	it('a glass IconButton keeps its theme label, which its smoked fill holds over any backdrop', () => {
		const icon = componentRules(iconButtonSource);
		expect(declarationsOf(icon, '.icon-button.is-glass')!['color']).not.toContain('--glass-fg');
	});
});

describe('Glass tone prop', () => {
	afterEach(() => {
		Reflect.deleteProperty(document, 'elementsFromPoint');
		vi.unstubAllGlobals();
	});

	it.each(['light', 'dark'] as const)('forces %s', (tone) => {
		const { container } = render(GlassWrapper, { props: { tone } });
		expect(container.querySelector('.glass-surface')).toHaveAttribute('data-glass-tone', tone);
	});

	it('writes no tone for theme', () => {
		const { container } = render(GlassWrapper, { props: { tone: 'theme' } });
		expect(container.querySelector('.glass-surface')).not.toHaveAttribute('data-glass-tone');
	});

	it('forces a tone on the motion surface too', () => {
		const { container } = render(GlassWrapper, { props: { tone: 'dark', motion: true } });
		expect(container.querySelector('.glass-surface')).toHaveAttribute('data-glass-tone', 'dark');
	});

	it('follows the backdrop by default', () => {
		const black = document.createElement('section');
		document.body.appendChild(black);
		Object.defineProperty(document, 'elementsFromPoint', {
			configurable: true,
			value: () => [document.querySelector('.glass-surface'), black]
		});
		const real = window.getComputedStyle.bind(window);
		vi.stubGlobal('getComputedStyle', (node: Element, pseudo?: string | null) => {
			if (node === black && !pseudo) return { backgroundColor: 'rgb(0, 0, 0)', backgroundImage: 'none', opacity: '1' };
			return real(node, pseudo);
		});
		const { container } = render(GlassWrapper, { props: { style: 'width: 200px; height: 40px' } });
		const surface = container.querySelector('.glass-surface') as HTMLElement;
		// jsdom has no layout, so give the surface a box and re-check.
		surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 40 }) as DOMRect;
		window.dispatchEvent(new Event('resize'));
		return new Promise<void>((resolve) =>
			requestAnimationFrame(() => {
				expect(surface).toHaveAttribute('data-glass-tone', 'dark');
				black.remove();
				resolve();
			})
		);
	});
});
