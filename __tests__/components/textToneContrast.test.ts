/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import { TEXT_STYLE_ALIGNMENTS, TEXT_STYLE_COLORS } from '../../src/lib/constants/textStyle';
import { parseRules, resolveToken, type PageState } from '../helpers/cssCascade';
import { colour, over } from '../helpers/colourMath';
import { contrast, type Rgb } from '../helpers/contrast';
import { accentStep, chooseTone, secondaryStep, paintedRange, type BackdropTone } from '../../src/lib/actions/glassToneLogic';

/**
 * Text read the theme colours only, so on glass toned for the backdrop (see
 * adaptiveTone) it kept the theme ink: light text on glass over a white page
 * in the dark theme. It now reads the tone tokens first, as Label does.
 * The CSS is read as text, which needs the Vitest CSS pipeline, so this sits
 * with the component tests. The plain values are checked in
 * __tests__/constants/textStyle.test.ts, which mutation testing runs.
 */

const rules = parseRules(tokensCss);
const at = (selector: string) => {
	const found = rules.filter((r) => r.selector === selector && r.at === null);
	return Object.assign({}, ...found.map((r) => r.declarations)) as Record<string, string>;
};

/** The custom properties a toned surface ends up with, in source order. */
function toneTokens(tone: BackdropTone, step: number, accent: number | null): Record<string, string> {
	const tokens: Record<string, string> = { ...at(`:where([data-glass-tone='${tone}'])`), ...at(':where([data-glass-tone])') };
	if (step !== 60) {
		Object.assign(tokens, at(`:where([data-glass-tone='${tone}'][data-glass-tone-secondary='${step}'])`));
		Object.assign(tokens, at(`:where([data-glass-tone][data-glass-tone-secondary='${step}'])`));
	}
	if (accent !== null) Object.assign(tokens, at(`:where([data-glass-tone='${tone}'][data-glass-tone-accent='${accent}'])`));
	return tokens;
}

type Theme = 'dark' | 'light';
const page = (theme: Theme): PageState => ({ attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} });

function themeFill(theme: Theme) {
	const rgb = resolveToken(tokensCss, '--glass-surface-color', page(theme))!;
	const opacity = resolveToken(tokensCss, '--glass-opacity', page(theme))!;
	return colour(`rgba(${rgb.replace(/\s+/g, '').replace(/,/g, ', ')}, ${opacity})`);
}

// The website's own theme text, light ink in dark and dark ink in light, which
// is what Text painted on glass before.
const PAGE_TEXT: Record<Theme, Record<string, string>> = {
	dark: { '--color-text': '#f5f5f7', '--color-text-secondary': 'rgba(235, 235, 245, 0.6)', '--color-text-tertiary': 'rgba(235, 235, 245, 0.3)' },
	light: { '--color-text': '#1d1d1f', '--color-text-secondary': 'rgba(60, 60, 67, 0.6)', '--color-text-tertiary': 'rgba(60, 60, 67, 0.3)' }
};

const BACKDROPS: Array<[string, Rgb]> = [
	['white', [255, 255, 255]],
	['light grey', [229, 229, 234]],
	['black', [0, 0, 0]],
	['dark blue', [16, 16, 24]],
	['mid grey #777777', [119, 119, 119]],
	['mid grey #7a7a7a', [122, 122, 122]],
	['mid grey #808080', [128, 128, 128]],
	['mid grey #858585', [133, 133, 133]],
	['mid grey #888888', [136, 136, 136]],
	['yellow', [255, 214, 10]],
	['accent blue', [0, 113, 227]]
];

describe('Text colours', () => {
	it('read the glass tone first, with the theme colour as the fallback', () => {
		expect(TEXT_STYLE_COLORS.primary).toBe('var(--glass-fg, var(--color-text))');
		expect(TEXT_STYLE_COLORS.secondary).toBe('var(--glass-fg-secondary, var(--color-text-secondary))');
		expect(TEXT_STYLE_COLORS.tertiary).toBe('var(--glass-fg-secondary, var(--color-text-tertiary))');
		expect(TEXT_STYLE_COLORS.accent).toBe(
			'var(--glass-fg-accent, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white))))'
		);
	});

	it('keep white and danger explicit, so they do not follow the tone', () => {
		expect(TEXT_STYLE_COLORS.white).toBe('#ffffff');
		expect(TEXT_STYLE_COLORS.danger).not.toContain('--glass-fg');
		expect(TEXT_STYLE_COLORS.danger).toContain('var(--color-danger-text, ');
	});

	it('fall back to the theme colour off glass, where the tone tokens are unset', () => {
		for (const theme of ['dark', 'light'] as const) {
			const tokens = PAGE_TEXT[theme];
			expect(colour(TEXT_STYLE_COLORS.primary, tokens)).toEqual(colour(tokens['--color-text']!));
			expect(colour(TEXT_STYLE_COLORS.secondary, tokens)).toEqual(colour(tokens['--color-text-secondary']!));
			expect(colour(TEXT_STYLE_COLORS.tertiary, tokens)).toEqual(colour(tokens['--color-text-tertiary']!));
		}
	});

	it.each(['dark', 'light'] as const)('hold 4.5:1 on toned glass over every backdrop in the %s theme', (theme) => {
		const fill = themeFill(theme);
		const accentText = resolveToken(tokensCss, '--color-accent', page(theme))!;
		const seen = new Set<BackdropTone>();
		for (const [name, backdrop] of BACKDROPS) {
			const surface = over(fill, backdrop);
			const tone = chooseTone([surface], null)!;
			seen.add(tone);
			const step = secondaryStep(tone, [surface]);
			const accent = accentStep(tone, colour(accentText).rgb, [surface]);
			const tokens = { ...PAGE_TEXT[theme], ...toneTokens(tone, step, accent), '--color-accent': accentText };
			// Over the flat glass and over the glass with its rim glow and sheen,
			// which Chrome paints up to 5% lighter, and with the shade it can take on
			// away from the rim, up to 3% darker.
			for (const lit of paintedRange([surface]).map((c) => [...c] as Rgb)) {
				for (const key of ['primary', 'secondary', 'tertiary', 'accent'] as const) {
					const ink = colour(TEXT_STYLE_COLORS[key], tokens);
					expect(contrast(over(ink, lit), lit), `${key} over ${name}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
		expect([...seen].sort()).toEqual(['dark', 'light']);
	});

	it('flip on glass toned against the theme, where the theme ink was illegible', () => {
		// Dark theme, glass over a white page: the theme ink is near white.
		const surface = over(themeFill('dark'), [255, 255, 255]);
		expect(chooseTone([surface], null)).toBe('light');
		const before = colour(PAGE_TEXT.dark['--color-text']!);
		expect(contrast(before.rgb, surface)).toBeLessThan(4.5);
		const after = colour(TEXT_STYLE_COLORS.primary, { ...PAGE_TEXT.dark, ...toneTokens('light', 60, null) });
		expect(after.rgb).toEqual([0, 0, 0]);
	});
});

describe('Text gradient on toned glass', () => {
	it('runs from the tone primary to the tone secondary', () => {
		expect(at(':where([data-glass-tone])')['--glass-fg-gradient']).toBe(
			'linear-gradient(180deg, var(--glass-fg) 0%, var(--glass-fg-secondary) 100%)'
		);
	});

	it('is set after the reset, so an untoned surface inside toned glass drops it', () => {
		const reset = rules.find((r) => r.declarations['--glass-fg-gradient'] === 'initial');
		expect(reset).toBeDefined();
		expect(rules.indexOf(reset!)).toBeLessThan(rules.findIndex((r) => r.selector === ':where([data-glass-tone])'));
	});

	it.each(['dark', 'light'] as const)('holds 4.5:1 at both stops over every backdrop in the %s theme', (theme) => {
		const fill = themeFill(theme);
		const gradient = at(':where([data-glass-tone])')['--glass-fg-gradient']!;
		const stops = [...gradient.matchAll(/var\(--glass-fg(-secondary)?\)/g)].map((m) => m[0]);
		expect(stops).toEqual(['var(--glass-fg)', 'var(--glass-fg-secondary)']);
		for (const [name, backdrop] of BACKDROPS) {
			const surface = over(fill, backdrop);
			const tone = chooseTone([surface], null)!;
			const tokens = toneTokens(tone, secondaryStep(tone, [surface]), null);
			for (const stop of stops) {
				expect(contrast(over(colour(stop, tokens), surface), surface), `${stop} over ${name}`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
});

describe('Text alignment', () => {
	it('uses logical start and end, so leading and trailing mirror under right to left', () => {
		expect(TEXT_STYLE_ALIGNMENTS).toEqual({ leading: 'start', center: 'center', trailing: 'end' });
	});
});
