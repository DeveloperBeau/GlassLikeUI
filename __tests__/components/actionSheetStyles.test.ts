/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import actionSheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over, worstContrast, type Rgba } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * The iOS 26 action sheet, checked on the compiled CSS because jsdom does not
 * paint. On iOS 26 an action sheet with no source is centred, and both forms
 * draw one glass panel with the title and message leading and each action as
 * a full width capsule. Without a source, Cancel is the last capsule of the
 * same panel (WWDC25 284, and UIAlertController on the iOS 26.5 simulator).
 */

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];

// The sheet material (--glass-sheet-bg) over white, black and dark pages, as in dialogStyles.test.ts.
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

const rules = componentRules(actionSheetSource);
const decl = (selector: string, at: string | null = null) => {
	const d = declarationsOf(rules, selector, at);
	expect(d, selector).toBeDefined();
	return d!;
};

describe('ActionSheet iOS 26 styles', () => {
	describe('centred form, with no anchor or on a compact width', () => {
		it('centres the sheet on the page, inset from the screen edges', () => {
			const backdrop = decl('.glass-action-sheet-backdrop');
			expect(backdrop['align-items']).toBe('center');
			expect(backdrop['justify-content']).toBe('center');
			expect(backdrop.padding).toBe('16px');
			expect(decl('.glass-action-sheet').width).toBe('min(320px, 100%)');
		});

		it('draws a single glass panel, rounded concentric with its capsules', () => {
			const panel = decl('.glass-action-sheet:not(.anchored)');
			expect(panel.background).toMatch(/, var\(--glass-sheet-bg\)$/);
			expect(panel['backdrop-filter']).toBe('blur(var(--glass-blur-nav)) saturate(var(--glass-saturation))');
			expect(panel.padding).toBe('16px');
			expect(decl('.glass-action-sheet').gap).toBe('8px');
			// A 48px capsule (radius 24) inset 16px.
			expect(panel['border-radius']).toBe('var(--glass-action-sheet-radius, 40px)');
		});

		it('lays Cancel out as the last capsule of that panel, not in a block of its own', () => {
			expect(decl('.glass-action-sheet:not(.anchored) > .glass-action-sheet-group')).toEqual({ display: 'contents' });
		});

		it('scales in and fades, and only fades under reduced motion', () => {
			expect(decl('.glass-action-sheet').animation).toContain('glass-action-sheet-pop');
			// Anchored, playGrow runs the grow, so the keyframes must not fight it.
			expect(decl('.glass-action-sheet.anchored').animation).toBe('none');
			// Centred on a compact width with an anchor, playGrow runs it too.
			expect(decl('.glass-action-sheet.grows').animation).toBe('none');
			expect(actionSheetSource).not.toContain('glass-action-sheet-rise');
			expect(actionSheetSource).toMatch(/@keyframes glass-action-sheet-pop \{\s*from \{\s*opacity: 0;\s*transform: scale\(1\.12\);/);
			expect(actionSheetSource).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.glass-action-sheet:not\(\.anchored\) \{\s*animation-name: glass-action-sheet-fade;/);
			expect(actionSheetSource).toMatch(/:global\(\[data-reduced-motion='true'\]\) \.glass-action-sheet:not\(\.anchored\) \{\s*animation-name: glass-action-sheet-fade;/);
		});
	});

	describe('anchored form', () => {
		it('pads the glass group like the centred panel', () => {
			const group = decl('.glass-action-sheet-group');
			expect(group.padding).toBe('16px');
			expect(group.gap).toBe('8px');
			expect(group['border-radius']).toBe('var(--glass-action-sheet-radius, 40px)');
			expect(group.background).toMatch(/, var\(--glass-sheet-bg\)$/);
		});

		it('reveals the hidden Cancel as a glass capsule of its own', () => {
			const revealed = decl('.cancel-group.concealed:focus-within');
			expect(revealed.padding).toBe('0');
			expect(revealed['border-radius']).toBe('var(--glass-radius-full)');
		});
	});

	describe('rows', () => {
		it('draws each action as a full width 48px capsule, with no separators', () => {
			const button = decl('.glass-action-sheet-button');
			expect(button['min-height']).toBe('48px');
			expect(button['border-radius']).toBe('var(--glass-radius-full)');
			// The glass highlight, as in Alert. The destructive label also holds
			// 4.5:1 on the grey tint iOS 26 draws (see dialogStyles.test.ts).
			expect(button['background-color']).toBe('var(--_sheet-capsule, var(--glass-highlight))');
			expect(button.border).toBe('none');
			expect(button['border-top']).toBeUndefined();
			expect(button['font-size']).toBe('17px');
			expect(rules.filter((r) => /-button:(first|last)-child/.test(r.selector))).toEqual([]);
		});

		it('outlines each capsule in forced colours, where the fill is dropped', () => {
			expect(decl('.glass-action-sheet-button', '@media (forced-colors: active)').border).toBe('1px solid ButtonText');
		});

		it('lays the hover over the capsule fill, as Alert does', () => {
			expect(decl('.glass-action-sheet-button:hover:not(:disabled)')['background-image']).toBe(
				'linear-gradient(var(--glass-tone-hover-bg, var(--glass-hover-bg)), var(--glass-tone-hover-bg, var(--glass-hover-bg)))'
			);
		});

		it('sets Cancel in the regular weight, as iOS 26 does, and keeps the preferred action bold', () => {
			expect(declarationsOf(rules, '.glass-action-sheet-button.cancel')?.['font-weight']).toBeUndefined();
			expect(decl('.glass-action-sheet-button.preferred')['font-weight']).toBe('600');
		});

		it('draws the focus ring inside the capsule, so it follows the capsule and the revealed Cancel does not clip it', () => {
			const ring = decl(':where(.glass-action-sheet-button:focus-visible)');
			expect(ring['outline-offset']).toBe('calc(-1 * var(--glass-focus-ring-width, 2px))');
			expect(ring.outline).toContain('--glass-focus-ring-color');
			expect(ring['box-shadow']).toContain('--glass-focus-ring-halo-color');
		});
	});

	describe('header', () => {
		it('leads the title and message, the title at 17px semibold', () => {
			expect(decl('.glass-action-sheet-header')['text-align']).toBe('start');
			const title = decl('.glass-action-sheet-title');
			expect(title['font-size']).toBe('17px');
			expect(title['font-weight']).toBe('600');
			expect(decl('.glass-action-sheet-message')['font-size']).toBe('15px');
		});

		it('takes the text colour from the adaptive glass tokens, with the theme colour as fallback', () => {
			expect(decl('.glass-action-sheet').color).toBe(
				'var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)))'
			);
			// Secondary, grey as on iOS when the page sets --color-text-secondary.
			expect(decl('.glass-action-sheet-message').color).toBe(
				'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text, var(--glass-text-color-default, #f5f5f7))))'
			);
		});
	});

	describe.each(THEMES)('%s theme contrast', (theme) => {
		const tokens = rootTokens(theme);

		/** The capsule fill, and the hover layer drawn over it as a background image. */
		function capsule(): [Rgba, Rgba] {
			const fill = colour(decl('.glass-action-sheet-button')['background-color']!, tokens);
			const image = decl('.glass-action-sheet-button:hover:not(:disabled)')['background-image']!;
			const layer = /^linear-gradient\((var\(.*\)), \1\)$/.exec(image);
			expect(layer, image).not.toBeNull();
			return [fill, colour(layer![1]!, tokens)];
		}

		const inks: [string, () => Rgba][] = [
			['plain', () => colour(decl('.glass-action-sheet').color!, tokens)],
			[
				'destructive',
				() =>
					colour(decl('.glass-action-sheet-button.destructive').color!, {
						...tokens,
						'--_danger-text': decl('.glass-action-sheet-button')['--_danger-text']!
					})
			]
		];

		it.each(inks)('%s labels hold 4.5:1 on the capsule, plain and hovered', (_name, ink) => {
			const [fill, hover] = capsule();
			const underHover = PANELS[theme].map((panel) => over(fill, panel));
			expect(worstContrast(ink(), fill, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
			expect(worstContrast(ink(), hover, underHover)).toBeGreaterThanOrEqual(4.5);
		});

		it('the header text holds 4.5:1 on the panel', () => {
			const message = colour(decl('.glass-action-sheet-message').color!, tokens);
			expect(worstContrast(message, { rgb: [0, 0, 0], alpha: 0 }, PANELS[theme])).toBeGreaterThanOrEqual(4.5);
		});
	});
});
