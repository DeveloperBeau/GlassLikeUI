import { describe, it, expect } from 'vitest';
import { TEXT_STYLE_ALIGNMENTS, TEXT_STYLE_COLORS } from '../../src/lib/constants/textStyle';
import { colour } from '../helpers/colourMath';

/**
 * The values Text writes. Contrast on toned glass, which needs the stylesheet,
 * is checked in __tests__/components/textToneContrast.test.ts.
 */

const THEME = { '--color-text': '#f5f5f7', '--color-text-secondary': 'rgba(235, 235, 245, 0.6)', '--color-text-tertiary': 'rgba(235, 235, 245, 0.3)' };
const TONE = { '--glass-fg': '#000000', '--glass-fg-secondary': 'rgba(0, 0, 0, 0.6)', '--glass-fg-accent': '#003366' };

describe('TEXT_STYLE_COLORS', () => {
	it('reads the glass tone first, with the theme colour as the fallback', () => {
		expect(TEXT_STYLE_COLORS.primary).toBe('var(--glass-fg, var(--color-text))');
		expect(TEXT_STYLE_COLORS.secondary).toBe('var(--glass-fg-secondary, var(--color-text-secondary))');
		expect(TEXT_STYLE_COLORS.tertiary).toBe('var(--glass-fg-secondary, var(--color-text-tertiary))');
		expect(TEXT_STYLE_COLORS.accent).toBe(
			'var(--glass-fg-accent, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white))))'
		);
	});

	it('keeps white and danger explicit, so they do not follow the tone', () => {
		expect(TEXT_STYLE_COLORS.white).toBe('#ffffff');
		expect(TEXT_STYLE_COLORS.danger).toBe(
			'var(--color-danger-text, color-mix(in srgb, var(--color-danger, #d23c3c) var(--glass-danger-text-strength, 25%), var(--glass-text-toward, white)))'
		);
	});

	it('paints the theme colour off glass and the tone on it', () => {
		expect(colour(TEXT_STYLE_COLORS.primary, THEME)).toEqual(colour('#f5f5f7'));
		expect(colour(TEXT_STYLE_COLORS.primary, { ...THEME, ...TONE })).toEqual(colour('#000000'));
		expect(colour(TEXT_STYLE_COLORS.secondary, { ...THEME, ...TONE })).toEqual(colour('rgba(0, 0, 0, 0.6)'));
		expect(colour(TEXT_STYLE_COLORS.tertiary, THEME)).toEqual(colour('rgba(235, 235, 245, 0.3)'));
		expect(colour(TEXT_STYLE_COLORS.tertiary, { ...THEME, ...TONE })).toEqual(colour('rgba(0, 0, 0, 0.6)'));
		expect(colour(TEXT_STYLE_COLORS.accent, { ...THEME, ...TONE })).toEqual(colour('#003366'));
		expect(colour(TEXT_STYLE_COLORS.white, TONE)).toEqual(colour('#ffffff'));
	});
});

describe('TEXT_STYLE_ALIGNMENTS', () => {
	it('uses logical start and end, so leading and trailing mirror under right to left', () => {
		expect(TEXT_STYLE_ALIGNMENTS).toEqual({ leading: 'start', center: 'center', trailing: 'end' });
	});
});
