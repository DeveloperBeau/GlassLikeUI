/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import sectionSource from '../../src/lib/components/glass/GlassSection.svelte?raw';
import textSource from '../../src/lib/components/typography/Text.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * The GlassSection title and Text with `gradient` paint their glyphs with a
 * background clipped to the text, and make the text fill transparent. The
 * background read --glass-text-gradient, which no stylesheet defined, so the
 * background was empty and the text could not be seen in either theme.
 */

const PAGES = {
	dark: { attributes: {}, features: {} },
	light: { attributes: { 'data-theme': 'light' }, features: {} }
} as const;

// The page colours the text is likely to sit on: black, the iOS grouped
// background and the library's own surface colour in dark, and white and the
// iOS grouped background in light.
const BACKDROPS: Record<'dark' | 'light', Rgb[]> = {
	dark: [hex('#000000'), hex('#1c1c1e'), hex('#2c2c2e')],
	light: [hex('#ffffff'), hex('#f2f2f7'), hex('#e5e5ea')]
};

const FORCED = '@media (forced-colors: active)';

const PARTS = [
	{ name: 'GlassSection title', rules: componentRules(sectionSource), selector: '.section-title' },
	{ name: 'Text gradient', rules: componentRules(textSource), selector: '.text.gradient' }
];

function stops(gradient: string): string[] {
	return [...gradient.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0]);
}

describe('Text gradient token', () => {
	it.each(['dark', 'light'] as const)('is defined in the %s theme', (theme) => {
		const token = resolveToken(tokensCss, '--glass-text-gradient', PAGES[theme]);
		expect(token).toMatch(/^linear-gradient\(/);
	});

	it('differs between the themes, light ink on dark and dark ink on light', () => {
		expect(resolveToken(tokensCss, '--glass-text-gradient', PAGES.dark)).not.toBe(
			resolveToken(tokensCss, '--glass-text-gradient', PAGES.light)
		);
	});

	it.each(['dark', 'light'] as const)(
		'holds 4.5:1 at every colour stop on the %s theme backdrops',
		(theme) => {
			const found = stops(resolveToken(tokensCss, '--glass-text-gradient', PAGES[theme]) ?? '');
			expect(found.length).toBeGreaterThanOrEqual(2);
			for (const stop of found) {
				for (const backdrop of BACKDROPS[theme]) {
					expect(contrast(hex(stop), backdrop), `${stop} on ${theme}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
	);
});

describe.each(PARTS)('$name', ({ rules, selector }) => {
	it('clips a background to the text and hides the plain fill', () => {
		const d = declarationsOf(rules, selector)!;
		expect(d['-webkit-text-fill-color']).toBe('transparent');
		expect(d['background-clip']).toBe('text');
	});

	// A page that does not import the token stylesheet still sees the text:
	// the fallback paints the glyphs in the current text colour.
	// On toned glass --glass-fg-gradient is set and wins, so the ink follows the
	// tone. Off glass the theme gradient is used.
	it('reads the tone gradient, then the theme gradient, then the current text colour', () => {
		expect(declarationsOf(rules, selector)?.background).toBe(
			'var(--glass-fg-gradient, var(--glass-text-gradient, linear-gradient(currentColor, currentColor)))'
		);
	});

	// Forced colours drop background images, which would leave the text with
	// a transparent fill and nothing behind it.
	it('paints the text in the forced colour when forced colours are on', () => {
		const d = declarationsOf(rules, selector, FORCED);
		expect(d?.['-webkit-text-fill-color']).toBe('currentColor');
		expect(d?.background).toBe('none');
	});
});
