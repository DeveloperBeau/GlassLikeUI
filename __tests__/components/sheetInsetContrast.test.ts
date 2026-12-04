/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 1.4.3 for the inset sheet at full height: the default header text holds
 * 4.5:1 on the raised alpha background, composited over the extremes of what a
 * page can put behind it (white and black), in both themes. The alpha only ever
 * goes up from --glass-sheet-bg, so the sheet is at least this opaque.
 */

const PAGES = {
	dark: { attributes: {}, features: {} },
	light: { attributes: { 'data-theme': 'light' }, features: {} }
} as const;

const rules = componentRules(sheetSource);
const fullHeight = declarationsOf(
	rules,
	".sheet-inset-frame[data-full-height='true'] > .sheet-container"
)!;

/** The default floor of the raised alpha, read from the stylesheet. */
function alphaFloor(): number {
	const match = /--glass-sheet-full-height-alpha, ([0-9.]+)\)/.exec(fullHeight.background!);
	expect(match, fullHeight.background).not.toBeNull();
	return Number(match![1]);
}

function sheetBg(theme: 'dark' | 'light'): { rgb: Rgb; alpha: number } {
	const value = resolveToken(tokensCss, '--glass-sheet-bg', PAGES[theme])!;
	const m = /rgba\((\d+), (\d+), (\d+), ([0-9.]+)\)/.exec(value);
	expect(m, value).not.toBeNull();
	return { rgb: [Number(m![1]), Number(m![2]), Number(m![3])], alpha: Number(m![4]) };
}

const over = (top: Rgb, alpha: number, under: Rgb): Rgb =>
	top.map((c, i) => c * alpha + under[i]! * (1 - alpha)) as Rgb;

describe('Inset sheet at full height', () => {
	it('raises the alpha to at least 0.94 and keeps --glass-sheet-bg as the fallback', () => {
		expect(alphaFloor()).toBe(0.94);
		expect(fullHeight.background).toMatch(/^rgb\(from var\(--glass-sheet-bg\) r g b \/ max\(alpha,/);
	});

	it.each(['dark', 'light'] as const)(
		'holds 4.5:1 for the default text on the %s theme over a white or black page',
		(theme) => {
			const { rgb, alpha } = sheetBg(theme);
			const raised = Math.max(alpha, alphaFloor());
			expect(raised).toBeGreaterThanOrEqual(alpha);
			const ink = hex(resolveToken(tokensCss, '--glass-text-color-default', PAGES[theme])!);
			for (const page of [
				[255, 255, 255],
				[0, 0, 0]
			] as Rgb[]) {
				expect(contrast(ink, over(rgb, raised, page))).toBeGreaterThanOrEqual(4.5);
			}
		}
	);
});
