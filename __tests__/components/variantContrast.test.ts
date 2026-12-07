/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import badgeSource from '../../src/lib/components/interactive/Badge.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import navigationLinkSource from '../../src/lib/components/navigation/NavigationLink.svelte?raw';
import { TEXT_STYLE_COLORS } from '../../src/lib/constants/textStyle';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over, worstContrast, type Rgba } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * WCAG 2.2 AA 1.4.3 for every Button variant, and for the other surfaces that
 * put text in, or on, the accent or danger colour. Text of 14 to 17px is normal
 * size, so 4.5:1. The numbers come from the library's own CSS, worked out in
 * sRGB, over the surfaces each theme paints; the browser runs measure the same
 * thing from pixels.
 *
 * A see-through variant (outlined, plain, tinted) cannot hold 4.5:1 over every
 * backdrop: no one colour does, since the ink must contrast with black and
 * white and with every grey and saturated colour between. It holds over the
 * surfaces of its theme.
 */

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];

/** What each theme paints under text: the page, a panel, and the sheet over a bright (dark) or black (light) page. */
const SURFACES: Record<Theme, Rgb[]> = {
	dark: [
		[0, 0, 0],
		[28, 28, 30],
		[53, 53, 55],
		[64, 64, 66]
	],
	light: [
		[255, 255, 255],
		[242, 242, 247],
		[224, 224, 224]
	]
};

/** The custom properties on :root in a theme, shades resolved the way the browser does. */
function rootTokens(theme: Theme, overrides: Record<string, string> = {}): Record<string, string> {
	const page = { attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} };
	const names = new Set(parseRules(tokensCss).flatMap((r) => Object.keys(r.declarations)));
	const tokens: Record<string, string> = {};
	for (const name of names) {
		const value = resolveToken(tokensCss, name, page);
		if (value !== undefined) tokens[name] = value;
	}
	return { ...tokens, ...overrides };
}

const rules = {
	button: componentRules(buttonSource),
	iconButton: componentRules(iconButtonSource),
	badge: componentRules(badgeSource),
	tab: componentRules(tabViewSource),
	menuItem: componentRules(menuItemSource),
	navLink: componentRules(navigationLinkSource)
};

/** A rule's declarations, plus the custom properties set on the part, for resolving its colours. */
const BASE = { button: '.button', iconButton: '.icon-button', badge: '.badge', tab: '.tab-item', menuItem: '.menu-item', navLink: '.navigation-link' };

function style(source: keyof typeof rules, selector: string, tokens: Record<string, string>) {
	const own = declarationsOf(rules[source], selector) ?? {};
	// The part's own custom properties, such as the accent as text, set on its base rule.
	const base = declarationsOf(rules[source], BASE[source]) ?? {};
	const properties = Object.fromEntries(
		Object.entries({ ...base, ...own }).filter(([name]) => name.startsWith('--'))
	);
	return { own, tokens: { ...tokens, ...properties } };
}

const ratio = (ink: Rgba, fill: Rgba, theme: Theme) => worstContrast(ink, fill, SURFACES[theme]);

describe.each(THEMES)('in the %s theme', (theme) => {
	const root = rootTokens(theme);
	const white: Rgba = { rgb: [255, 255, 255], alpha: 1 };

	describe('labels on a solid fill', () => {
		it.each<[string, keyof typeof rules, string, string, string | undefined, string]>([
			['filled Button', 'button', '.button.variant-filled', '.button.variant-filled:hover', '.button.variant-filled:active', '--color-on-accent'],
			['destructive Button', 'button', '.button.variant-destructive', '.button.variant-destructive:hover', '.button.variant-destructive:active', '--color-on-danger'],
			['filled IconButton', 'iconButton', '.icon-button.variant-filled', '.icon-button.variant-filled:hover', undefined, '--color-on-accent']
		])('%s holds 4.5:1 at rest, on hover and when pressed', (_name, source, restSel, hoverSel, activeSel, onToken) => {
			const states = [restSel, hoverSel, activeSel].filter((s) => s !== undefined) as string[];
			for (const selector of states) {
				const { own, tokens } = style(source, selector, root);
				const fillValue = own['background'];
				// A state that only sets a colour keeps the fill of the rest state.
				const fill = colour(fillValue ?? declarationsOf(rules[source], restSel)!['background']!, tokens);
				const ink = colour(declarationsOf(rules[source], restSel)!['color'] ?? `var(${onToken}, white)`, tokens);
				expect(ink).toEqual(white);
				expect(ratio(ink, fill, theme), `${selector} over ${theme}`).toBeGreaterThanOrEqual(4.5);
			}
		});
	});

	describe('the active NavigationLink', () => {
		// It carries its own accent fill, so it holds over any page or bar behind it.
		it.each([
			['at rest', '.navigation-link.active'],
			['on hover', '.navigation-link.active:hover'],
			['when pressed', '.navigation-link.active:active']
		])('holds 4.5:1 %s', (_state, selector) => {
			const rest = declarationsOf(rules.navLink, '.navigation-link.active') ?? {};
			const { own, tokens } = style('navLink', selector, root);
			const fillValue = own['background'] ?? rest['background'];
			expect(fillValue, `${selector} needs a fill of its own`).toBeDefined();
			const fill = colour(fillValue!, tokens);
			expect(fill.alpha).toBe(1);
			const ink = colour(own['color'] ?? rest['color']!, tokens);
			expect(ratio(ink, fill, theme), `${selector} over ${theme}`).toBeGreaterThanOrEqual(4.5);
		});
	});

	describe('accent text, on its own wash', () => {
		const accentText = (selector: string, source: keyof typeof rules = 'button') => {
			const { own, tokens } = style(source, selector, root);
			return { ink: colour(own['color']!, tokens), tokens, own };
		};
		const washOf = (own: Record<string, string>, tokens: Record<string, string>): Rgba =>
			own['background'] ? colour(own['background'], tokens) : { rgb: [0, 0, 0], alpha: 0 };

		it.each<[string, string, string, string | undefined]>([
			['outlined', '.button.variant-outlined', '.button.variant-outlined:hover', '.button.variant-outlined:active'],
			['plain', '.button.variant-plain', '.button.variant-plain:hover', undefined],
			['tinted', '.button.variant-tinted', '.button.variant-tinted:hover', '.button.variant-tinted:active']
		])('%s Button holds 4.5:1 at rest, on hover and when pressed', (_name, restSel, hoverSel, activeSel) => {
			const rest = style('button', restSel, root);
			for (const selector of [restSel, hoverSel, activeSel].filter((s) => s !== undefined) as string[]) {
				const { own, tokens } = style('button', selector, root);
				// Pressed keeps the hover ink: the pointer is still down on the button.
				const inkValue = own['color'] ?? declarationsOf(rules.button, hoverSel)!['color'] ?? declarationsOf(rules.button, restSel)!['color']!;
				const ink = colour(inkValue, tokens);
				const wash = washOf({ background: own['background'] ?? '' }, tokens);
				expect(ratio(ink, wash, theme), `${selector} over ${theme}`).toBeGreaterThanOrEqual(4.5);
			}
			expect(rest.own['color']).toBeDefined();
		});

		it('Badge accent holds 4.5:1', () => {
			const { ink, tokens, own } = accentText('.badge.variant-accent', 'badge');
			expect(ratio(ink, washOf(own, tokens), theme)).toBeGreaterThanOrEqual(4.5);
		});
	});

	describe('danger text', () => {
		/** The menu panel is not dimmed by a sheet backdrop, so over a bright page it is lighter. */
		const MENU: Record<Theme, Rgb[]> = {
			dark: [...SURFACES.dark, [73, 73, 75]],
			light: SURFACES.light
		};

		it.each([
			['', undefined],
			[' on hover', '--glass-hover-subtle'],
			[' when pressed', '--glass-active-subtle']
		])('holds 4.5:1 on a destructive MenuItem%s', (_state, wash) => {
			const { own, tokens } = style('menuItem', '.menu-item.destructive', root);
			const fill: Rgba = wash ? colour(root[wash]!, root) : { rgb: [0, 0, 0], alpha: 0 };
			expect(worstContrast(colour(own['color']!, tokens), fill, MENU[theme])).toBeGreaterThanOrEqual(4.5);
		});

		it('holds 4.5:1 as Text color="danger"', () => {
			const value = TEXT_STYLE_COLORS.danger;
			expect(worstContrast(colour(value, root), { rgb: [0, 0, 0], alpha: 0 }, MENU[theme])).toBeGreaterThanOrEqual(4.5);
		});
	});

	describe('accent text, outside a button', () => {
		it('holds 4.5:1 as Text color="accent"', () => {
			// Off glass --glass-fg-accent is unset, so the theme accent text is used.
			const value = TEXT_STYLE_COLORS.accent;
			expect(worstContrast(colour(value, root), { rgb: [0, 0, 0], alpha: 0 }, SURFACES[theme])).toBeGreaterThanOrEqual(4.5);
		});

		it('holds 4.5:1 on the active TabView item, over the glass of the bar', () => {
			const { own, tokens } = style('tab', '.tab-item.active', root);
			const [r, g, b] = root['--glass-surface-color']!.split(',').map(Number) as Rgb;
			const bar: Rgba = { rgb: [r, g, b], alpha: Number(root['--glass-opacity']) };
			const indicator = colour(root['--glass-active-bg']!, root);
			// The glass sheen is laid on top at its strongest, its white end, and
			// with no highlight at all, since the label can sit anywhere along it.
			const sheen = /rgba\(255, 255, 255, calc\(([\d.]+) \* var\(--glass-motion-enabled\)\)\)/.exec(
				declarationsOf(componentRules(glassSource), '.glass-surface::after')!.background!
			);
			expect(sheen).not.toBeNull();
			const white: Rgba = { rgb: [255, 255, 255], alpha: Number(sheen![1]) };
			const behind = SURFACES[theme].flatMap((surface) => {
				const fill = over(indicator, over(bar, surface));
				return [fill, over(white, fill)];
			});
			expect(Math.min(...behind.map((fill) => worstContrast(colour(own['color']!, tokens), { rgb: fill, alpha: 1 }, [fill])))).toBeGreaterThanOrEqual(4.5);
		});
	});
});

describe('the colours and the tokens behind them', () => {
	const light = { 'data-theme': 'light' };
	const at = (theme: Theme, name: string) =>
		resolveToken(tokensCss, name, { attributes: theme === 'light' ? light : {}, features: {} });

	it.each(['--color-accent-text', '--color-accent-text-hover', '--color-danger-text'])(
		'leaves %s unset, so each part works it out from its own accent or danger colour',
		(name) => {
			expect(parseRules(tokensCss).filter((r) => name in r.declarations)).toEqual([]);
		}
	);

	it.each([
		['--glass-accent-text-strength', '33%', '72%'],
		['--glass-accent-text-strength-hover', '26%', '62%'],
		['--glass-text-toward', 'white', 'black']
	])('sets %s to %s in the dark theme and %s in the light one', (name, dark, lightValue) => {
		expect(at('dark', name)).toBe(dark);
		expect(at('light', name)).toBe(lightValue);
	});

	it.each([
		['--glass-danger-text-strength', 'danger-text-strength', '25%', '70%'],
		['--glass-highlight', 'highlight', 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.8)']
	])('sets %s from the theme token, %s per theme, so one value serves the theme and a toned surface', (name, part, dark, lightValue) => {
		for (const theme of ['dark', 'light'] as const) {
			expect(at(theme, `--glass-theme-dark-${part}`)).toBe(dark);
			expect(at(theme, `--glass-theme-light-${part}`)).toBe(lightValue);
		}
		expect(at('dark', name)).toBe(`var(--glass-theme-dark-${part})`);
		expect(at('light', name)).toBe(`var(--glass-theme-light-${part})`);
	});

	it('darkens the hover shades, which a white label needs', () => {
		for (const colourName of ['accent', 'danger']) {
			expect(at('dark', `--color-${colourName}-hover`)).toBe(
				`color-mix(in srgb, var(--color-${colourName}) 92%, black)`
			);
		}
	});

	it('paints a danger fill a white label holds 4.5:1 on', () => {
		expect(at('dark', '--color-danger')).toBe('#d23c3c');
		expect(at('light', '--color-danger')).toBe('#d23c3c');
	});

	describe.each([
		['a pale accent with a dark label, in the dark theme', 'dark' as Theme, '#dcdff0', '#0f1014'],
		['a deep accent with a white label, in the light theme', 'light' as Theme, '#1e2560', '#ffffff']
	])('%s', (_name, theme, accent, onAccent) => {
		// A marked or inline scope, whose shades follow its own colour.
		const tokens = rootTokens(theme, { '--color-accent': accent, '--color-on-accent': onAccent });

		it.each([
			['', ''],
			[':hover', ''],
			[':active', '']
		])('keeps a filled Button at 4.5:1%s', (pseudo) => {
			const { own } = style('button', `.button.variant-filled${pseudo}`, tokens);
			const fill = colour(own['background'] ?? 'var(--color-accent)', tokens);
			expect(ratio(colour(onAccent), fill, theme)).toBeGreaterThanOrEqual(4.5);
		});

		it.each(['.button.variant-plain', '.button.variant-plain:hover', '.button.variant-tinted:hover'])(
			'keeps %s at 4.5:1',
			(selector) => {
				const { own, tokens: scoped } = style('button', selector, tokens);
				const wash = own['background'] ? colour(own['background'], scoped) : { rgb: [0, 0, 0] as Rgb, alpha: 0 };
				expect(ratio(colour(own['color']!, scoped), wash, theme)).toBeGreaterThanOrEqual(4.5);
			}
		);
	});
});
