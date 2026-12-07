/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import badgeSource from '../../src/lib/components/interactive/Badge.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, worstContrast } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * The iOS 26 look of the default and accent badges, checked on the compiled
 * CSS because jsdom does not paint. iOS draws a badge as a filled capsule with
 * no outline: a grey system fill (tertiarySystemFill, rgb(118, 118, 128) at
 * 24% dark and 12% light) or a tint of the accent, with a semibold label.
 */

const rules = componentRules(badgeSource);
const decl = (selector: string, at: string | null = null) => {
	const d = declarationsOf(rules, selector, at);
	expect(d, selector).toBeDefined();
	return d!;
};
const token = (name: string, light: boolean) =>
	resolveToken(tokensCss, name, { attributes: light ? { 'data-theme': 'light' } : {}, features: {} });

describe('Badge iOS 26 styles', () => {
	it('draws the default and accent badges as filled capsules with no outline', () => {
		expect(decl('.badge').border).toBe('none');
		// No variant draws an outline of its own, so the forced colours one below reaches them all.
		for (const variant of ['.badge.variant-default', '.badge.variant-accent', '.badge.variant-notification']) {
			expect(decl(variant).border, variant).toBeUndefined();
		}
		expect(decl('.badge')['border-radius']).toBe('var(--glass-radius-full)');
	});

	it('sets the label semibold, as iOS does', () => {
		expect(decl('.badge')['font-weight']).toBe('600');
	});

	it('fills the default badge with the iOS grey fill, through --glass-badge-bg', () => {
		expect(decl('.badge.variant-default').background).toBe('var(--glass-fg-wash, var(--glass-badge-bg))');
		expect(token('--glass-badge-bg', false)).toBe('rgba(118, 118, 128, 0.24)');
		expect(token('--glass-badge-bg', true)).toBe('rgba(118, 118, 128, 0.12)');
	});

	it('tints the accent badge with the accent, and writes its label in the accent', () => {
		const d = decl('.badge.variant-accent');
		expect(d.background).toBe('var(--color-accent-15)');
		expect(d.color).toBe('var(--_accent-text)');
	});

	it('outlines every badge in forced colours, where the fill is dropped', () => {
		expect(decl('.badge', '@media (forced-colors: active)').border).toBe('1px solid CanvasText');
	});

	// The library's own secondary greys (ListRow's subtitle), the text a page
	// usually gives --color-text-secondary, over the theme's page colours.
	describe.each([
		['dark', false, [[28, 28, 30], [0, 0, 0], [44, 44, 46]] as Rgb[], [174, 174, 178] as Rgb],
		['light', true, [[255, 255, 255], [242, 242, 247], [229, 229, 234]] as Rgb[], [84, 84, 88] as Rgb]
	] as const)('%s theme', (_theme, light, pages, secondary) => {
		it('keeps a secondary grey label at 4.5:1 on the grey fill', () => {
			const fill = colour(token('--glass-badge-bg', light)!);
			expect(worstContrast({ rgb: secondary, alpha: 1 }, fill, [...pages])).toBeGreaterThanOrEqual(4.5);
		});
	});

	it('outlines every badge under more contrast, as the border did before', () => {
		for (const [selector, at] of [
			['.badge', '@media (prefers-contrast: more)'],
			[":where([data-contrast='more']) .badge", null]
		] as const) {
			expect(decl(selector, at).border, selector).toBe('var(--glass-border-width) solid currentColor');
		}
	});

	// A dot carries meaning with no text, so its fill must hold 3:1 (WCAG 1.4.11)
	// against the page, in both themes.
	describe.each([
		['dark', false, [[28, 28, 30], [0, 0, 0], [44, 44, 46]] as Rgb[]],
		['light', true, [[255, 255, 255], [242, 242, 247], [229, 229, 234]] as Rgb[]]
	] as const)('%s theme dots', (_theme, light, pages) => {
		const tokens: Record<string, string> = {
			...Object.fromEntries(
				['--color-accent', '--glass-accent-text-strength', '--glass-text-toward'].map((n) => [n, token(n, light)!])
			),
			...Object.fromEntries(Object.entries(decl('.badge')).filter(([n]) => n.startsWith('--'))),
			...(light ? Object.fromEntries(Object.entries(decl(":where(:root[data-theme='light']) .badge")).filter(([n]) => n.startsWith('--'))) : {})
		};

		it.each(['.badge.form-dot.variant-default', '.badge.form-dot.variant-accent'])('%s holds 3:1 on the page', (selector) => {
			const fill = colour(decl(selector).background!, tokens);
			expect(worstContrast(fill, { rgb: [0, 0, 0], alpha: 0 }, [...pages])).toBeGreaterThanOrEqual(3);
		});
	});
});
