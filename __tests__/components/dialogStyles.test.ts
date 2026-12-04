/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import actionSheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over, worstContrast, type Rgba } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * The look of Alert and ActionSheet, checked on the compiled CSS because jsdom
 * does not paint (testing rule 16): text holds 4.5:1 in both themes (WCAG 1.4.3),
 * the keyboard ring is the shared one, and reduced motion and reduced
 * transparency change what they should.
 */

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];

// The sheet material (--glass-sheet-bg) composited over white, black and dark pages (see sheetTitleColour.test.ts).
const PANELS: Record<Theme, Rgb[]> = {
	dark: [
		[53, 53, 54.6],
		[22.4, 22.4, 24],
		[25.76, 25.76, 27.6]
	],
	light: [
		[242.76, 242.76, 242.76],
		[224.4, 224.4, 224.4],
		[226.416, 226.416, 226.56]
	]
};

function rootTokens(theme: Theme): Record<string, string> {
	const page = { attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} };
	const names = new Set(parseRules(tokensCss).flatMap((r) => Object.keys(r.declarations)));
	const tokens: Record<string, string> = {};
	for (const name of names) {
		const value = resolveToken(tokensCss, name, page);
		if (value !== undefined) tokens[name] = value;
	}
	return tokens;
}

const alert = componentRules(alertSource);
const sheet = componentRules(actionSheetSource);
const decl = (rules: typeof alert, selector: string) => {
	const d = declarationsOf(rules, selector);
	expect(d, selector).toBeDefined();
	return d!;
};

/** The ink of a part whose colour is inherited from the panel, as the page sets no --color-text. */
function panelInk(rules: typeof alert, panel: string, theme: Theme): Rgba {
	return colour(decl(rules, panel).color!, rootTokens(theme));
}

/** A fill written with currentColor, worked out for the given ink. */
function fillFor(expression: string, ink: Rgba): Rgba {
	const [r, g, b] = ink.rgb;
	return colour(expression.replace('currentColor', `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`));
}

/** The alert capsule's fill, and the hover layer drawn over it as a background image. */
function capsules(tokens: Record<string, string>): [Rgba, Rgba] {
	const fill = colour(decl(alert, '.glass-alert-button')['background-color']!, tokens);
	const image = decl(alert, '.glass-alert-button:hover:not(:disabled)')['background-image']!;
	const layer = /^linear-gradient\((var\([^)]*\)), \1\)$/.exec(image);
	expect(layer, image).not.toBeNull();
	return [fill, colour(layer![1]!, tokens)];
}

/** The panels with the capsule fill laid over them, the surface the hover layer sits on. */
function panelsUnder(fill: Rgba, theme: Theme): Rgb[] {
	return PANELS[theme].map((panel) => over(fill, panel));
}

describe('Alert and ActionSheet styles', () => {
	describe.each(THEMES)('%s theme contrast', (theme) => {
		const tokens = rootTokens(theme);

		it('alert title, message and plain button text hold 4.5:1 on the panel', () => {
			const ink = panelInk(alert, '.glass-alert', theme);
			const [button, hover] = capsules(tokens);
			expect(worstContrast(ink, hover, panelsUnder(button, theme))).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(ink, { rgb: [0, 0, 0], alpha: 0 }, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(ink, button, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
		});

		it('alert destructive text holds 4.5:1 on the neutral capsule, plain and hovered', () => {
			const base = decl(alert, '.glass-alert-button');
			const ink = colour(decl(alert, '.glass-alert-button.destructive').color!, { ...tokens, '--_danger-text': base['--_danger-text']! });
			const [button, hover] = capsules(tokens);
			expect(worstContrast(ink, button, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(ink, hover, panelsUnder(button, theme))).toBeGreaterThanOrEqual(4.5);
		});

		it('alert preferred buttons put white on the accent and on the deep danger fill at 4.5:1', () => {
			const ink = colour(decl(alert, '.glass-alert-button.preferred').color!);
			const accent = colour(decl(alert, '.glass-alert-button.preferred').background!, tokens);
			const danger = colour(decl(alert, '.glass-alert-button.preferred.destructive').background!, tokens);
			expect(worstContrast(ink, accent, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(ink, danger, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
		});

		it('alert field text holds 4.5:1 on the field', () => {
			const ink = panelInk(alert, '.glass-alert', theme);
			const fill = fillFor(decl(alert, '.glass-alert-field').background!, ink);
			expect(worstContrast(ink, fill, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			const placeholder = { rgb: ink.rgb, alpha: Number(decl(alert, '.glass-alert-field::placeholder').opacity) };
			expect(worstContrast(placeholder, fill, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
		});

		it('action sheet text and destructive text hold 4.5:1 on the group', () => {
			const ink = panelInk(sheet, '.glass-action-sheet', theme);
			expect(worstContrast(ink, { rgb: [0, 0, 0], alpha: 0 }, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			const base = decl(sheet, '.glass-action-sheet-button');
			const danger = colour(decl(sheet, '.glass-action-sheet-button.destructive').color!, { ...tokens, '--_danger-text': base['--_danger-text']! });
			const hover = colour(decl(sheet, '.glass-action-sheet-button:hover:not(:disabled)').background!, tokens);
			expect(worstContrast(danger, { rgb: [0, 0, 0], alpha: 0 }, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(danger, hover, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
		});
	});

	it('reads --glass-fg, then --color-text, so a page that sets either keeps its colour', () => {
		expect(decl(alert, '.glass-alert').color).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)))');
		expect(decl(sheet, '.glass-action-sheet').color).toBe('var(--color-text, var(--glass-text-color-default, #f5f5f7))');
	});

	it('paints the panels with the sheet material, which turns opaque under reduced transparency', () => {
		expect(decl(alert, '.glass-alert').background).toBe('var(--glass-sheet-bg)');
		expect(decl(sheet, '.glass-action-sheet-group').background).toBe('var(--glass-sheet-bg)');
		const reduced = resolveToken(tokensCss, '--glass-sheet-bg', { attributes: { 'data-reduced-transparency': 'true' }, features: {} });
		expect(reduced).toBe('rgba(28, 28, 30, 0.98)');
	});

	it('rounds the action sheet buttons at the ends of a group, so the inset focus ring follows the capsule', () => {
		const rules = componentRules(actionSheetSource);
		const first = declarationsOf(rules, '.glass-action-sheet-group > .glass-action-sheet-button:first-child')!;
		const last = declarationsOf(rules, '.glass-action-sheet-group > .glass-action-sheet-button:last-child')!;
		expect(first['border-top-left-radius']).toBe('inherit');
		expect(first['border-top-right-radius']).toBe('inherit');
		expect(last['border-bottom-left-radius']).toBe('inherit');
		expect(last['border-bottom-right-radius']).toBe('inherit');
		// A Cancel alone in its group is both, so it is a full capsule. The group it inherits from is rounded.
		const group = declarationsOf(rules, '.glass-action-sheet-group')!;
		expect(group['border-radius']).toBe('var(--glass-action-sheet-radius, 28px)');
		expect(group.overflow).toBe('hidden');
	});

	it('uses the shared focus ring tokens on alert buttons and field, and on action sheet buttons', () => {
		for (const selector of [':where(.glass-alert-button:focus-visible)', ':where(.glass-alert-field:focus-visible)']) {
			const ring = decl(alert, selector);
			expect(ring.outline).toContain('var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))');
			expect(ring['box-shadow']).toContain('--glass-focus-ring-halo-color');
		}
		const inset = decl(sheet, ':where(.glass-action-sheet-button:focus-visible)');
		expect(inset.outline).toContain('--glass-focus-ring-color');
		expect(inset['outline-offset']).toBe('calc(-1 * var(--glass-focus-ring-width, 2px))');
	});

	it('scales the alert in, and only fades it under reduced motion (media query and data attribute)', () => {
		expect(decl(alert, '.glass-alert').animation).toContain('glass-alert-pop');
		expect(alertSource).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.glass-alert \{\s*animation-name: glass-alert-fade;/);
		expect(alertSource).toMatch(/:global\(\[data-reduced-motion='true'\]\) \.glass-alert \{\s*animation-name: glass-alert-fade;/);
	});

	it('slides the bottom action sheet up, and only fades it under reduced motion', () => {
		expect(decl(sheet, '.glass-action-sheet').animation).toContain('glass-action-sheet-rise');
		expect(decl(sheet, '.glass-action-sheet.anchored').animation).toBe('none');
		expect(actionSheetSource).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.glass-action-sheet:not\(\.anchored\) \{\s*animation-name: glass-action-sheet-fade;/);
		expect(actionSheetSource).toMatch(/:global\(\[data-reduced-motion='true'\]\) \.glass-action-sheet:not\(\.anchored\) \{\s*animation-name: glass-action-sheet-fade;/);
	});

	it('gives the alert a 34px glass radius and capsule buttons', () => {
		expect(decl(alert, '.glass-alert')['border-radius']).toBe('var(--glass-alert-radius, 34px)');
		expect(decl(alert, '.glass-alert-button')['border-radius']).toBe('var(--glass-radius-full)');
	});
});
