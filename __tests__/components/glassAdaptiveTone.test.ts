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
import {
	accentMix,
	accentStep,
	chooseTone,
	secondaryStep,
	type BackdropTone
} from '../../src/lib/actions/glassToneLogic';
import ToneIconWrapper from '../wrappers/ToneIconWrapper.svelte';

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
function toneTokens(tone: BackdropTone, step: string | null, accent: string | null = null): Record<string, string> {
	const tokens: Record<string, string> = { ...at(`:where([data-glass-tone='${tone}'])`) };
	if (step) Object.assign(tokens, at(`:where([data-glass-tone='${tone}'][data-glass-tone-secondary='${step}'])`));
	if (step) Object.assign(tokens, at(`:where([data-glass-tone][data-glass-tone-secondary='${step}'])`));
	if (accent) Object.assign(tokens, at(`:where([data-glass-tone='${tone}'][data-glass-tone-accent='${accent}'])`));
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
			const surfaces = [over(fill, backdrop)];
			const tone = chooseTone(surfaces, null)!;
			seen.add(tone);
			const step = secondaryStep(tone, surfaces);
			const tokens = toneTokens(tone, step === 60 ? null : String(step));
			const primary = colour('var(--glass-fg)', tokens);
			const secondary = colour('var(--glass-fg-secondary)', tokens);
			for (const surface of surfaces) {
				expect(contrast(over(primary, surface), surface)).toBeGreaterThanOrEqual(4.5);
				expect(contrast(over(secondary, surface), surface)).toBeGreaterThanOrEqual(4.5);
			}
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

	it.each(['dark', 'light'] as const)('keeps as much accent as holds 4.5:1 in the %s theme', (theme) => {
		const fill = themeFill(theme);
		const accentText = resolveToken(tokensCss, '--color-accent', page(theme))!;
		const accent = colour(accentText).rgb;
		for (const [, backdrop] of BACKDROPS) {
			const surfaces = [over(fill, backdrop)];
			const tone = chooseTone(surfaces, null)!;
			const step = accentStep(tone, accent, surfaces);
			const tokens = { ...toneTokens(tone, null, String(step)), '--color-accent': accentText };
			const painted = colour('var(--glass-fg-accent)', tokens);
			expect(painted.rgb.map(Math.round)).toEqual(accentMix(tone, accent, step).map(Math.round));
			for (const surface of surfaces) expect(contrast(painted.rgb, surface)).toBeGreaterThanOrEqual(4.5);
		}
	});

	it('maps every accent step, with a default for a tone set by hand', () => {
		const accent = '#0071e3';
		for (const tone of ['light', 'dark'] as const) {
			for (const step of [100, 75, 50, 25, 0]) {
				const tokens = { ...toneTokens(tone, null, String(step)), '--color-accent': accent };
				const painted = colour('var(--glass-fg-accent)', tokens).rgb.map(Math.round);
				expect(painted).toEqual(accentMix(tone, colour(accent).rgb, step).map(Math.round));
			}
			const fallback = colour('var(--glass-fg-accent)', { ...toneTokens(tone, null), '--color-accent': accent });
			expect(fallback.rgb.map(Math.round)).toEqual(accentMix(tone, colour(accent).rgb, tone === 'light' ? 75 : 25).map(Math.round));
		}
	});

	const RESET = [
		'.glass-surface',
		'.button.is-glass',
		'.button.variant-filled',
		'.button.variant-destructive',
		'.icon-button.is-glass',
		'.icon-button.variant-filled',
		'.sheet-close-btn',
		'.progress-view.is-glass',
		'.list.list-card',
		'[popover]',
		"[role='dialog']",
		"[role='alertdialog']",
		"[role='menu']",
		"[role='listbox']",
		"[role='tooltip']"
	];
	const resets = () => rules.filter((r) => r.declarations['--glass-fg'] === 'initial');

	it('starts untoned glass, filled buttons and floating layers afresh, before the tone rules', () => {
		// parseRules splits a selector list at its commas, so join it back.
		const selector = resets()
			.map((r) => r.selector)
			.join(',')
			.replace(/\s+/g, '');
		expect(selector).toBe(`:where(${RESET.join(',')})`.replace(/\s+/g, ''));
		for (const reset of resets()) {
			expect(reset.at).toBeNull();
			expect(reset.declarations['--glass-fg-secondary']).toBe('initial');
			expect(reset.declarations['--glass-fg-accent']).toBe('initial');
			expect(reset.declarations['--glass-fg-gradient']).toBe('initial');
			expect(reset.declarations['--glass-fg-wash']).toBe('initial');
			expect(reset.declarations['--glass-tone-active-bg']).toBe('initial');
			expect(rules.indexOf(reset)).toBeLessThan(order(":where([data-glass-tone='light'])"));
			expect(rules.indexOf(reset)).toBeLessThan(order(":where([data-glass-tone='dark'])"));
		}
	});

	it('resets a glass IconButton inside toned glass, so its symbol keeps the theme label', () => {
		const { container } = render(ToneIconWrapper);
		const bar = container.querySelector('.glass-surface')!;
		expect(bar).toHaveAttribute('data-glass-tone', 'light');
		const selector = `:where(${RESET.join(', ')})`;
		const glassButton = container.querySelector('.icon-button.is-glass')!;
		const plainButton = container.querySelector('.icon-button.variant-plain')!;
		// The glass button starts afresh; the plain one takes the bar's tone.
		expect(glassButton.matches(selector)).toBe(true);
		expect(plainButton.matches(selector)).toBe(false);
		const symbol = glassButton.querySelector('svg')!;
		expect(symbol.closest(selector)).toBe(glassButton);
		expect(symbol.getAttribute('stroke') ?? (symbol as SVGElement).style.color).toMatch(/--glass-fg|currentColor/);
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
		expect(forced['--glass-fg-accent']).toBe('LinkText');
	});

	it('holds every transition until the surface is ready, so the first tone does not fade in', () => {
		const held = rules.filter((r) => r.selector.includes(':not([data-glass-tone-ready])'));
		expect(held.length).toBeGreaterThanOrEqual(1);
		for (const rule of held) expect(rule.declarations['transition']).toBe('none !important');
	});
});

describe('Glass reads the tone', () => {
	const glass = componentRules(glassSource);

	it('colours its text with --glass-fg, inheriting the colour around it otherwise', () => {
		expect(declarationsOf(glass, '.glass-surface')!['color']).toBe('var(--glass-fg, currentColor)');
	});

	it('cross-fades the text once ready, at once under reduced motion', () => {
		expect(declarationsOf(glass, '.glass-surface')!['transition']).toBeUndefined();
		expect(declarationsOf(glass, '.glass-surface[data-glass-tone-ready]')!['transition']).toBe('color var(--transition)');
		expect(declarationsOf(glass, '.glass-surface.is-interactive')!['transition']).not.toContain('color');
		expect(
			declarationsOf(glass, '.glass-surface.is-interactive[data-glass-tone-ready]')!['transition']
		).toContain('color var(--transition)');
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
		expect(declarationsOf(tab, '.tab-item.active')!['color']).toBe('var(--glass-fg-accent, var(--_accent-text))');
		expect(declarationsOf(tab, '.tab-item:not(.active):hover')!['color']).toBe('var(--glass-fg, var(--color-text))');
	});

	it('leans the selection pill away from a black or white selected label', () => {
		const tab = componentRules(tabViewSource);
		expect(declarationsOf(tab, '.tab-indicator')!['background']).toBe('var(--glass-tone-active-bg, var(--glass-active-bg))');
		expect(declarationsOf(tab, '.tab-item.search.active')!['background']).toBe('var(--glass-tone-active-bg, var(--glass-active-bg))');
		for (const tone of ['light', 'dark'] as const) {
			expect(toneTokens(tone, null, '75')['--glass-tone-active-bg']).toBeUndefined();
			const pill = colour('var(--glass-tone-active-bg)', toneTokens(tone, null, '0'));
			const label = colour('var(--glass-fg-accent)', { ...toneTokens(tone, null, '0'), '--color-accent': '#0071e3' }).rgb;
			// Over any backdrop where the label holds 4.5:1, it holds over the pill too.
			for (let v = 0; v <= 255; v += 5) {
				const surface: Rgb = [v, v, v];
				if (contrast(label, surface) < 4.5) continue;
				expect(contrast(label, over(pill, surface))).toBeGreaterThanOrEqual(contrast(label, surface));
			}
		}
	});

	it('a plain IconButton uses the tone of the glass it sits on', () => {
		const icon = componentRules(iconButtonSource);
		expect(declarationsOf(icon, '.icon-button')!['color']).toBe('var(--glass-fg-secondary, var(--color-text-secondary))');
		expect(declarationsOf(icon, '.icon-button:hover')!['color']).toBe('var(--glass-fg, var(--color-text))');
	});

	it('a glass IconButton keeps its theme label, which its smoked fill holds over any backdrop', () => {
		const icon = componentRules(iconButtonSource);
		// It may read --glass-fg first, but the glass button resets that token on
		// itself (the RESET list above), so the label falls back to the theme colour.
		expect(declarationsOf(icon, '.icon-button.is-glass')!['color']).toMatch(
			/^(var\(--glass-fg, )?var\(--color-text, var\(--glass-text-color-default, #f5f5f7\)\)\)?$/
		);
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

	it.each(['light', 'dark'] as const)('puts a forced %s tone in the markup, so it renders on the server', (tone) => {
		expect(glassSource.match(/data-glass-tone=\{forcedTone\}/g)).toHaveLength(2);
		// Ready in the markup too, or transitions would stay off without script.
		expect(glassSource.match(/data-glass-tone-ready=\{forcedTone \? '' : undefined\}/g)).toHaveLength(2);
		expect(glassSource).toContain("tone === 'light' || tone === 'dark' ? tone : undefined");
		const { container } = render(GlassWrapper, { props: { tone } });
		expect(container.querySelector('.glass-surface')).toHaveAttribute('data-glass-tone', tone);
	});

	it('measures again when a forced tone goes back to auto', async () => {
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
		// Frames run by hand, so the test waits on nothing real and cannot time
		// out on a loaded machine.
		const frames: FrameRequestCallback[] = [];
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
		vi.stubGlobal('cancelAnimationFrame', () => {});
		const runFrames = () => {
			for (const callback of frames.splice(0)) callback(0);
		};
		const { container, rerender } = render(GlassWrapper, { props: { tone: 'light' } });
		const surface = container.querySelector('.glass-surface') as HTMLElement;
		surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 40 }) as DOMRect;
		await rerender({ tone: 'auto' });
		runFrames();
		expect(surface).toHaveAttribute('data-glass-tone', 'dark');
		black.remove();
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
