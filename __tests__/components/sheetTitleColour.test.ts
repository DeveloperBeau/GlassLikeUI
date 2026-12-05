/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 1.4.3: the sheet title holds 4.5:1 on the sheet when the page sets no
 * --color-text. The library does not set --color-text, so with no fallback the
 * title inherited the page's text colour, black by default, on a dark sheet.
 * The fallback is the theme's own text colour, a token that follows the theme
 * like the other defaults.
 */

// The sheet as composited over white, black and dark pages (see sheetFocusRing.test.ts).
const SHEETS: Record<'dark' | 'light', Rgb[]> = {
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

const PAGES = {
	dark: { attributes: {}, features: {} },
	light: { attributes: { 'data-theme': 'light' }, features: {} }
} as const;

const rules = componentRules(sheetSource);
const FALLBACK = /^var\(--glass-fg, var\(--color-text, var\(--glass-text-color-default, (#[0-9a-f]{6})\)\)\)$/i;

/** The colour an expression resolves to on a page that sets no --color-text. */
function withoutPageText(expression: string, theme: 'dark' | 'light'): Rgb {
	const match = FALLBACK.exec(expression);
	expect(match, expression).not.toBeNull();
	const token = resolveToken(tokensCss, '--glass-text-color-default', PAGES[theme]);
	return hex(token ?? match![1]!);
}

describe('Sheet title colour', () => {
	it('reads --glass-fg, then --color-text, so a page that sets either keeps its colour', () => {
		expect(declarationsOf(rules, '.sheet-title')?.color).toMatch(/^var\(--glass-fg, var\(--color-text,/);
	});

	it.each(['dark', 'light'] as const)(
		'falls back to the theme text colour and holds 4.5:1 on the %s sheet',
		(theme) => {
			const ink = withoutPageText(declarationsOf(rules, '.sheet-title')!.color!, theme);
			for (const sheet of SHEETS[theme]) expect(contrast(ink, sheet)).toBeGreaterThanOrEqual(4.5);
		}
	);

	it('gives the header and the glass close button glyph the same colour as the title', () => {
		expect(declarationsOf(rules, '.sheet-header')?.color).toBe(
			declarationsOf(rules, '.sheet-title')?.color
		);
		expect(declarationsOf(rules, '.sheet-close-btn')?.color).toBe(
			declarationsOf(rules, '.sheet-title')?.color
		);
	});

	it.each(['dark', 'light'] as const)(
		'holds 3:1 for the close glyph on the %s sheet with no page text tokens',
		(theme) => {
			const ink = withoutPageText(declarationsOf(rules, '.sheet-header')!.color!, theme);
			for (const sheet of SHEETS[theme]) expect(contrast(ink, sheet)).toBeGreaterThanOrEqual(3);
		}
	);

	it('defines the default text colour in both themes, light on dark and dark on light', () => {
		expect(resolveToken(tokensCss, '--glass-text-color-default', PAGES.dark)).toBe('#f5f5f7');
		expect(resolveToken(tokensCss, '--glass-text-color-default', PAGES.light)).toBe('#1d1d1f');
	});
});
