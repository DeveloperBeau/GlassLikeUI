/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, worstContrast, type Rgba } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * WCAG 2.2 AA 1.4.3 for every Button variant under the default accent and
 * under a custom one (#1e73be, a mid blue a page might pick). Each label is
 * worked out from the library's own CSS with the page's accent swapped in, in
 * both themes, at rest, on hover and when pressed.
 *
 * Solid and see-through variants are measured over the surfaces of their
 * theme. Glass variants must hold over any backdrop, so black and white
 * (which bound every other backdrop) are added.
 */

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];
const ACCENTS = ['default', '#1e73be'] as const;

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
const ANY: Rgb[] = [
	[0, 0, 0],
	[255, 255, 255]
];

function rootTokens(theme: Theme, accent: string): Record<string, string> {
	const page = { attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} };
	const names = new Set(parseRules(tokensCss).flatMap((r) => Object.keys(r.declarations)));
	const tokens: Record<string, string> = {};
	for (const name of names) {
		const value = resolveToken(tokensCss, name, page);
		if (value !== undefined) tokens[name] = value;
	}
	if (accent !== 'default') tokens['--color-accent'] = accent;
	return tokens;
}

const rules = componentRules(buttonSource);
const LIGHT = ":where(:root[data-theme='light']) ";
const STATES = ['', ':hover', ':active'] as const;
const NONE: Rgba = { rgb: [0, 0, 0], alpha: 0 };

/** Declarations for a selector, the rest state first, then each state up to this one. */
function cascade(selector: (pseudo: string) => string, pseudo: string, theme: Theme, suffix = '') {
	const chain = ['', ':hover', ':active'].slice(0, STATES.indexOf(pseudo as (typeof STATES)[number]) + 1);
	const out: Record<string, string> = {};
	for (const p of chain) {
		Object.assign(out, declarationsOf(rules, `${selector(p)}${suffix}`) ?? {});
		if (theme === 'light') Object.assign(out, declarationsOf(rules, `${LIGHT}${selector(p)}${suffix}`) ?? {});
	}
	return out;
}

/** The custom properties a part sets on itself, which its colours read. */
function scoped(tokens: Record<string, string>, ...layers: Record<string, string>[]) {
	const own = Object.assign({}, ...layers) as Record<string, string>;
	return { ...tokens, ...Object.fromEntries(Object.entries(own).filter(([n]) => n.startsWith('--'))) };
}

interface Case {
	name: string;
	/** The element selector for a state, e.g. `.button.variant-filled:hover`. */
	element: (pseudo: string) => string;
	/** The ::before fill layer, for glass. */
	glassLayer?: boolean;
	backdrops: (theme: Theme) => Rgb[];
	/** A buttonRole whose rule layers over the variant, such as destructive. */
	buttonRole?: string;
}

const solid = (variant: string): Case => ({
	name: variant,
	element: (p) => `.button.variant-${variant}${p}`,
	backdrops: (t) => SURFACES[t]
});

const CASES: Case[] = [
	solid('filled'),
	solid('outlined'),
	solid('plain'),
	solid('tinted'),
	solid('destructive'),
	{ name: 'glass', element: (p) => `.button.is-glass${p}`, glassLayer: true, backdrops: (t) => [...ANY, ...SURFACES[t]] },
	{
		name: 'glassProminent',
		element: (p) => (p ? `.button.is-glass.is-tinted${p}` : '.button.is-glass.is-tinted'),
		glassLayer: true,
		backdrops: (t) => [...ANY, ...SURFACES[t]]
	}
];

/** For glassProminent the plain glass rules apply first, as in the browser. */
function elementDecls(c: Case, pseudo: string, theme: Theme) {
	const base = {
		...cascade(() => '.button', '', theme),
		...(c.buttonRole ? (declarationsOf(rules, `.button.role-${c.buttonRole}`) ?? {}) : {})
	};
	if (c.name.startsWith('glassProminent')) {
		return { ...base, ...cascade((p) => `.button.is-glass${p}`, pseudo, theme), ...cascade(c.element, pseudo, theme) };
	}
	return { ...base, ...cascade(c.element, pseudo, theme) };
}

function layerDecls(c: Case, pseudo: string, theme: Theme) {
	if (!c.glassLayer) return {};
	const plain = cascade((p) => `.button.is-glass${p}`, pseudo, theme, '::before');
	return c.name.startsWith('glassProminent')
		? { ...plain, ...cascade((p) => `.button.is-glass.is-tinted${p}`, pseudo, theme, '::before') }
		: plain;
}

function labelContrast(c: Case, pseudo: string, theme: Theme, accent: string): number {
	const tokens = rootTokens(theme, accent);
	const el = elementDecls(c, pseudo, theme);
	const vars = scoped(tokens, el);
	const ink = colour(el['color']!, vars);
	const layer = layerDecls(c, pseudo, theme);
	const elementFill = el['background'] ? colour(el['background'], vars) : NONE;
	const layerFill = layer['background'] ? colour(layer['background'], vars) : NONE;
	// The ::before layer sits over the element's own background.
	return Math.min(
		...c.backdrops(theme).map((b) => {
			const under: Rgb = b.map((v, i) => elementFill.alpha * elementFill.rgb[i]! + (1 - elementFill.alpha) * v) as Rgb;
			return worstContrast(ink, layerFill, [under]);
		})
	);
}

const DESTRUCTIVE: Case[] = CASES.filter((c) => c.name !== 'destructive').map((c) => ({
	...c,
	name: `${c.name} buttonRole=destructive`,
	buttonRole: 'destructive'
}));

describe.each(ACCENTS)('with the %s accent', (accent) => {
	describe.each(THEMES)('in the %s theme', (theme) => {
		describe.each([...CASES, ...DESTRUCTIVE].map((c) => [c.name, c] as const))('the %s Button', (_name, c) => {
			it.each(STATES.map((s) => [s || 'at rest', s] as const))('holds 4.5:1 %s', (_state, pseudo) => {
				expect(labelContrast(c, pseudo, theme, accent)).toBeGreaterThanOrEqual(4.5);
			});
		});
	});
});

describe('the measurement itself', () => {
	it('reads the destructive role into the fill', () => {
		const filled = CASES[0]!;
		const asRole = DESTRUCTIVE[0]!;
		expect(labelContrast(asRole, '', 'dark', 'default')).not.toBe(labelContrast(filled, '', 'dark', 'default'));
	});

	it('fails a pale accent under a white label, so a pass means something', () => {
		expect(labelContrast(solid('filled'), '', 'dark', '#ffd60a')).toBeLessThan(4.5);
	});

	it('gives the plain glass label the theme text colour when the page sets none', () => {
		const el = elementDecls(CASES.find((c) => c.name === 'glass')!, '', 'dark');
		expect(el['color']).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)))');
	});
});
