import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	accentMix,
	accentStep,
	ACCENT_STEPS,
	backdropCandidates,
	readSaturation,
	readBlur,
	blurredGradientAt,
	saturate,
	linearGradientAt,
	parseLinearGradient,
	chooseTone,
	dangerMix,
	dangerVeil,
	redShare,
	RED_MARGIN,
	toneVeil,
	veilSurfaces,
	VEIL_STEP,
	MAX_VEIL,
	DANGER_STEP,
	contrastRatio,
	flattenFill,
	GLYPH_CONTRAST,
	gradientColours,
	MAX_CANDIDATES,
	paintOver,
	parseCssColor,
	readBackdropHint,
	relativeLuminance,
	resolveGlassTone,
	samplePoints,
	secondaryStep,
	paintedRange,
	GLASS_GLOW,
	GLASS_SHADE,
	SECONDARY_STEPS,
	SWITCH_MARGIN,
	TEXT_CONTRAST,
	TONE_FOREGROUND,
	toneContrast,
	type BackdropTone,
	type Rgb,
	type Rgba
} from '../../src/lib/actions/glassToneLogic';
import { contrast as referenceContrast, luminance as referenceLuminance } from '../helpers/contrast';

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const grey = (v: number): Rgb => [v, v, v];
const rgba = (rgb: Rgb, alpha: number): Rgba => ({ rgb, alpha });

/** The theme glass fills, as glasslikeui.css sets --glass-surface-bg. */
const THEME_FILLS = {
	dark: rgba([28, 28, 30], 0.3),
	light: rgba([255, 255, 255], 0.22)
} as const;

/** Text colour of a tone at a percentage of its colour, painted over a surface. */
const textOver = (tone: BackdropTone, surface: Rgb, percent = 100): Rgb => {
	const a = percent / 100;
	const fg = TONE_FOREGROUND[tone];
	return [0, 1, 2].map((i) => a * fg[i]! + (1 - a) * surface[i]!) as unknown as Rgb;
};

const asTuple = (c: Rgb) => [c[0], c[1], c[2]] as [number, number, number];

describe('parseCssColor', () => {
	it.each<[string, Rgba]>([
		['rgb(10, 20, 30)', rgba([10, 20, 30], 1)],
		['rgba(10, 20, 30, 0.5)', rgba([10, 20, 30], 0.5)],
		['rgb(10 20 30 / 0.25)', rgba([10, 20, 30], 0.25)],
		['rgb(100% 0% 50%)', rgba([255, 0, 127.5], 1)],
		['rgba(0, 0, 0, 50%)', rgba([0, 0, 0], 0.5)],
		['color(srgb 1 0.5 0 / 0.4)', rgba([255, 127.5, 0], 0.4)],
		['color(srgb 0 0 1)', rgba([0, 0, 255], 1)],
		['  RGB(1, 2, 3)  ', rgba([1, 2, 3], 1)],
		['transparent', rgba([0, 0, 0], 0)],
		['rgb(300, -5, 10)', rgba([255, 0, 10], 1)],
		['rgba(1, 2, 3, 2)', rgba([1, 2, 3], 1)],
		['rgba(1, 2, 3, -1)', rgba([1, 2, 3], 0)],
		['rgb( 1 , 2 , 3 )', rgba([1, 2, 3], 1)],
		['rgb(1  2   3)', rgba([1, 2, 3], 1)],
		['color(srgb 0.5 0.5 0.5 / 50%)', rgba([127.5, 127.5, 127.5], 0.5)],
		['color(srgb 50% 0% 100%)', rgba([127.5, 0, 255], 1)]
	])('reads %s', (text, expected) => {
		expect(parseCssColor(text)).toEqual(expected);
	});

	it.each([
		'oklch(0.5 0.1 200)',
		'color(display-p3 1 0 0)',
		'red',
		'',
		'rgb(1, 2)',
		'rgb(1, 2, 3, 4, 5)',
		'rgb(a, b, c)',
		'rgb(1, b, 3)',
		'xrgb(1, 2, 3)',
		'rgb(1, 2, 3)x',
		'xcolor(srgb 1 0 0)',
		'color(srgb 1 0 0)x',
		'color(xsrgb 1 0 0)',
		'color(srgb 1 0)',
		'rgb()',
		'rgba(1, 2, 3, x)',
		'hsl(0 0% 0%)',
		'rgb(1, 2, 3'
	])('returns null for %j', (text) => {
		expect(parseCssColor(text)).toBeNull();
	});
});

describe('relativeLuminance and contrastRatio', () => {
	it('matches the WCAG reference maths', () => {
		for (const c of [BLACK, WHITE, grey(119), [0, 113, 227] as Rgb, [210, 60, 60] as Rgb, [10, 10, 10] as Rgb]) {
			expect(relativeLuminance(c)).toBeCloseTo(referenceLuminance(asTuple(c)), 4);
		}
		expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 6);
		expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 6);
		expect(contrastRatio(grey(119), grey(119))).toBe(1);
	});

	it('uses the sRGB knee at 0.04045, not a straight line past it', () => {
		// 10/255 sits under the knee and 11/255 over it.
		expect(relativeLuminance(grey(10))).toBeCloseTo(10 / 255 / 12.92, 8);
		expect(relativeLuminance(grey(11))).toBeCloseTo(((11 / 255 + 0.055) / 1.055) ** 2.4, 8);
		expect(relativeLuminance([255, 0, 0])).toBeCloseTo(0.2126, 6);
		expect(relativeLuminance([0, 255, 0])).toBeCloseTo(0.7152, 6);
		expect(relativeLuminance([0, 0, 255])).toBeCloseTo(0.0722, 6);
	});
});

describe('paintOver and flattenFill', () => {
	it('paints with alpha in sRGB, as the browser does', () => {
		expect(paintOver(rgba(WHITE, 0.25), BLACK)).toEqual([63.75, 63.75, 63.75]);
		expect(paintOver(rgba([200, 100, 0], 0), [1, 2, 3])).toEqual([1, 2, 3]);
		expect(paintOver(rgba([200, 100, 0], 1), [1, 2, 3])).toEqual([200, 100, 0]);
	});

	it('flattens layers bottom first into the fill they paint together', () => {
		const flat = flattenFill([rgba(BLACK, 0.5), rgba(WHITE, 0.5)]);
		expect(flat.alpha).toBeCloseTo(0.75, 10);
		// Over any backdrop the flat fill paints what the two layers paint.
		for (const backdrop of [BLACK, WHITE, grey(68)]) {
			const twoLayers = paintOver(rgba(WHITE, 0.5), paintOver(rgba(BLACK, 0.5), backdrop));
			const flatPaint = paintOver(flat, backdrop);
			twoLayers.forEach((c, i) => expect(flatPaint[i]).toBeCloseTo(c, 8));
		}
	});

	it('is transparent with no layers or only clear ones, and an opaque top wins', () => {
		expect(flattenFill([]).alpha).toBe(0);
		expect(flattenFill([rgba(WHITE, 0), rgba(BLACK, 0)]).alpha).toBe(0);
		expect(flattenFill([rgba(WHITE, 0.4), rgba([1, 2, 3], 1)])).toEqual(rgba([1, 2, 3], 1));
		expect(flattenFill([rgba([9, 9, 9], 0.3)])).toEqual(rgba([9, 9, 9], 0.3));
		expect(flattenFill([rgba([9, 9, 9], 0.3), rgba(WHITE, 0)])).toEqual(rgba([9, 9, 9], 0.3));
	});
});

describe('backdropCandidates', () => {
	const solid = (rgb: Rgb, alpha = 1) => [rgba(rgb, alpha)];

	it('uses the first opaque colour and ignores what is under it', () => {
		expect(backdropCandidates([solid([10, 20, 30]), null], WHITE)).toEqual([[10, 20, 30]]);
	});

	it('paints see-through layers front first over the canvas', () => {
		const [only] = backdropCandidates([solid(BLACK, 0.5), solid(WHITE, 0.5)], BLACK)!;
		// Black 50% over (white 50% over black) is 63.75.
		only!.forEach((c) => expect(c).toBeCloseTo(63.75, 8));
	});

	it('shows the canvas where nothing is painted', () => {
		expect(backdropCandidates([], [18, 18, 18])).toEqual([[18, 18, 18]]);
		expect(backdropCandidates([solid(BLACK, 0)], WHITE)).toEqual([WHITE]);
	});

	it('stops at a layer that is all but opaque', () => {
		const [first] = backdropCandidates([solid(BLACK, 0.999), null], WHITE)!;
		first!.forEach((c) => expect(c).toBeCloseTo(0.255, 6));
		expect(backdropCandidates([solid(BLACK, 0.998), null], WHITE)).toBeNull();
	});

	it('takes a hint as solid, from its end colour to a grey, and stops there', () => {
		expect(backdropCandidates(['dark', null], WHITE)).toEqual([BLACK, grey(68)]);
		expect(backdropCandidates(['light'], BLACK)).toEqual([WHITE, grey(170)]);
		const [half, lower] = backdropCandidates([solid(BLACK, 0.5), 'light'], BLACK)!;
		half!.forEach((c) => expect(c).toBeCloseTo(127.5, 8));
		lower!.forEach((c) => expect(c).toBeCloseTo(85, 8));
	});

	it('gives text that holds over the whole range of a hint', () => {
		for (const hint of ['light', 'dark'] as const) {
			const surfaces = backdropCandidates([hint], WHITE)!;
			const tone = chooseTone(surfaces, null)!;
			expect(tone).toBe(hint);
			expect(toneContrast(tone, surfaces, secondaryStep(tone, surfaces))).toBeGreaterThanOrEqual(TEXT_CONTRAST);
		}
	});

	it('gives up on a point where an unknown layer shows through', () => {
		expect(backdropCandidates([null], WHITE)).toBeNull();
		expect(backdropCandidates([solid(BLACK, 0.5), null], WHITE)).toBeNull();
	});

	it('gives one candidate per gradient stop', () => {
		expect(backdropCandidates([[rgba(BLACK, 1), rgba(WHITE, 1)], null], grey(50))).toEqual([BLACK, WHITE]);
	});

	it('paints see-through stops over the layer below', () => {
		expect(backdropCandidates([[rgba(BLACK, 0), rgba(BLACK, 1)], solid(WHITE)], grey(50))).toEqual([WHITE, BLACK]);
	});

	it('keeps going while any stop is see-through', () => {
		expect(backdropCandidates([[rgba(BLACK, 1), rgba(BLACK, 0.5)], null], grey(50))).toBeNull();
	});

	it(`caps the candidates at ${MAX_CANDIDATES}`, () => {
		const stops = Array.from({ length: 6 }, (_, i) => rgba(grey(i * 10), 0.5));
		const result = backdropCandidates([stops, stops, stops], WHITE)!;
		expect(result).toHaveLength(MAX_CANDIDATES);
		// The first candidates kept are the first stops, in order.
		expect(result[0]).toEqual(backdropCandidates([[stops[0]!], [stops[0]!], [stops[0]!]], WHITE)![0]);
	});
});

describe('toneContrast', () => {
	it('is the lowest contrast over the surfaces', () => {
		expect(toneContrast('light', [WHITE, grey(119)])).toBeCloseTo(referenceContrast(BLACK as never, grey(119) as never), 6);
		expect(toneContrast('dark', [BLACK, grey(200)])).toBeCloseTo(referenceContrast(WHITE as never, grey(200) as never), 6);
		expect(toneContrast('dark', [])).toBe(Infinity);
	});

	it('dims the text toward the surface for secondary text', () => {
		const expected = referenceContrast(asTuple(textOver('light', WHITE, 60)), [255, 255, 255]);
		expect(toneContrast('light', [WHITE], 60)).toBeCloseTo(expected, 6);
	});
});

describe('chooseTone with label capsules', () => {
	const grey = (v: number): Rgb => [v, v, v];

	it('weighs the capsule each tone puts under its labels', () => {
		// A mid grey glass: white text holds on it, black does not.
		const glass = [grey(110)];
		expect(chooseTone(glass, null)).toBe('dark');
		// The dark tone's labels sit on a near white capsule: white fails there,
		// so the light tone, black text, wins.
		const capsules = { light: [grey(240)], dark: [grey(200)] };
		expect(chooseTone(glass, null, capsules)).toBe('light');
	});

	it('adds nothing for a tone with no capsule named', () => {
		expect(chooseTone([grey(110)], null, {})).toBe('dark');
		expect(chooseTone([grey(110)], null, { light: [] })).toBe('dark');
	});
});

describe('veilSurfaces', () => {
	it('lays black over the glass for the dark tone, white for the light, the share given', () => {
		expect(veilSurfaces('dark', [[200, 100, 50]], 50)).toEqual([[100, 50, 25]]);
		expect(veilSurfaces('light', [[0, 100, 200]], 50)).toEqual([[127.5, 177.5, 227.5]]);
		expect(veilSurfaces('dark', [[200, 100, 50]], 0)).toEqual([[200, 100, 50]]);
		expect(veilSurfaces('light', [[10, 20, 30], [40, 50, 60]], 10)).toHaveLength(2);
	});
});

describe('toneVeil', () => {
	const grey = (v: number): Rgb => [v, v, v];
	const LIFT = { rgb: [255, 255, 255] as Rgb, alpha: 0.08 };
	const lum = (v: number) => referenceLuminance([v, v, v]);

	it('needs no veil where the tone holds on the glass and on its capsule', () => {
		expect(toneVeil('dark', [grey(40)], LIFT)).toBe(0);
		expect(toneVeil('light', [grey(230)], null)).toBe(0);
	});

	it('darkens the glass under white labels until they hold on it and on the lighter capsule', () => {
		// A mid grey glass: white holds on it, not on the white lift over it.
		const glass = [grey(115)];
		const p = toneVeil('dark', glass, LIFT)!;
		expect(p).toBeGreaterThan(0);
		expect(p % VEIL_STEP).toBe(0);
		const veiled = 115 * (1 - p / 100);
		const capsule = 255 * 0.08 + veiled * 0.92;
		// The capsule stays lighter than the glass, and white holds on both.
		expect(capsule).toBeGreaterThan(veiled);
		expect(1.05 / (lum(capsule) + 0.05)).toBeGreaterThanOrEqual(4.5);
		// One step less would not do.
		const less = 115 * (1 - (p - VEIL_STEP) / 100);
		expect(1.05 / (lum(255 * 0.08 + less * 0.92) + 0.05)).toBeLessThan(4.5);
	});

	it('lightens the glass under black labels the same way', () => {
		const p = toneVeil('light', [grey(110)], null)!;
		expect(p).toBeGreaterThan(0);
		const veiled = 110 + (255 - 110) * (p / 100);
		expect((lum(veiled) + 0.05) / 0.05).toBeGreaterThanOrEqual(4.5);
	});

	it('gives null where no veil up to the most holds', () => {
		// Black text on black glass: lightening by MAX_VEIL is not enough.
		expect(toneVeil('light', [grey(0)], null)).toBeNull();
		expect(MAX_VEIL).toBeLessThanOrEqual(50);
	});
});

describe('dangerMix', () => {
	const RED: Rgb = [210, 60, 60];
	const mixed = (tone: 'light' | 'dark', p: number): [number, number, number] => {
		const fg = tone === 'light' ? 0 : 255;
		const at = (c: number) => (p / 100) * c + (1 - p / 100) * fg;
		return [at(RED[0]), at(RED[1]), at(RED[2])];
	};

	it('keeps the theme strength where it holds 4.5:1', () => {
		// 25% red toward white on black holds easily.
		expect(dangerMix('dark', RED, [[0, 0, 0]], 25)).toBe(25);
		expect(dangerMix('light', RED, [[255, 255, 255]], 70)).toBe(70);
	});

	it('steps down 5% at a time from the theme strength to the most that holds', () => {
		const surfaces: Rgb[] = [[0, 0, 0]];
		const p = dangerMix('dark', RED, surfaces, 100);
		expect(p % DANGER_STEP).toBe(0);
		expect(referenceContrast(mixed('dark', p), [0, 0, 0])).toBeGreaterThanOrEqual(4.5);
		// One step more red fails over black with the glass glow on it.
		const glow: [number, number, number] = [12.75, 12.75, 12.75];
		expect(referenceContrast(mixed('dark', p + DANGER_STEP), glow)).toBeLessThan(4.5);
		expect(p).toBeGreaterThan(0);
		expect(p).toBeLessThan(100);
	});

	it('gives 0, the tone colour, where no red holds, and clamps the strength', () => {
		expect(dangerMix('dark', RED, [[150, 150, 150]], 25)).toBe(0);
		expect(dangerMix('dark', RED, [[0, 0, 0]], 140)).toBeLessThanOrEqual(100);
		expect(dangerMix('dark', RED, [[0, 0, 0]], -10)).toBe(0);
	});
});

describe('chooseTone', () => {
	it('returns null with nothing to go on, so the theme colours stay', () => {
		expect(chooseTone([], null)).toBeNull();
		expect(chooseTone([], 'dark')).toBeNull();
	});

	it('picks dark text over white and light text over black', () => {
		expect(chooseTone([WHITE], null)).toBe('light');
		expect(chooseTone([BLACK], null)).toBe('dark');
		expect(chooseTone([WHITE], 'dark')).toBe('light');
		expect(chooseTone([BLACK], 'light')).toBe('dark');
	});

	it('breaks an exact tie toward light', () => {
		// No grey gives exactly equal scores, so a surface set does: one where
		// each tone's worst case mirrors the other's.
		expect(chooseTone([WHITE, BLACK], null)).toBe('light');
	});

	it('holds the current tone while its text keeps 4.5:1, which is the hysteresis', () => {
		// Grey 117 and 118 sit in the band where both black and white pass.
		for (const level of [117, 118]) {
			expect(referenceContrast([0, 0, 0], grey(level) as never)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
			expect(referenceContrast([255, 255, 255], grey(level) as never)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
			expect(chooseTone([grey(level)], 'light')).toBe('light');
			expect(chooseTone([grey(level)], 'dark')).toBe('dark');
		}
	});

	it('switches as soon as the current tone would fail', () => {
		expect(chooseTone([grey(125)], 'dark')).toBe('light');
		expect(chooseTone([grey(112)], 'light')).toBe('dark');
	});

	it('does not flip on a backdrop where neither tone passes unless the other is clearly better', () => {
		// Half white, half black: both tones fail, and the scores are close.
		const split = [WHITE, BLACK];
		expect(chooseTone(split, 'dark')).toBe('dark');
		expect(chooseTone(split, 'light')).toBe('light');
	});

	it(`switches between two failing tones when the other beats the current by ${SWITCH_MARGIN}x`, () => {
		// White text fails badly over light grey and nearly passes over black.
		const surfaces = [grey(160), BLACK];
		const light = toneContrast('light', surfaces);
		const dark = toneContrast('dark', surfaces);
		expect(light).toBeLessThan(TEXT_CONTRAST);
		expect(dark).toBeLessThan(TEXT_CONTRAST);
		const better: BackdropTone = light > dark ? 'light' : 'dark';
		const worse: BackdropTone = better === 'light' ? 'dark' : 'light';
		expect(Math.max(light, dark)).toBeGreaterThan(Math.min(light, dark) * SWITCH_MARGIN);
		expect(chooseTone(surfaces, worse)).toBe(better);
	});

	it('keeps a failing tone when the other is better but by less than the margin', () => {
		// Chosen so both fail and the gap is inside the margin.
		const surfaces = [grey(190), grey(50)];
		const light = toneContrast('light', surfaces);
		const dark = toneContrast('dark', surfaces);
		expect(Math.max(light, dark)).toBeLessThan(TEXT_CONTRAST);
		expect(Math.max(light, dark)).toBeLessThanOrEqual(Math.min(light, dark) * SWITCH_MARGIN);
		const worse: BackdropTone = light > dark ? 'dark' : 'light';
		expect(chooseTone(surfaces, worse)).toBe(worse);
	});
});

describe('paintedRange', () => {
	it('adds each surface lightened 5% toward white, then darkened 3% toward black, after the originals', () => {
		expect(GLASS_GLOW).toEqual({ rgb: [255, 255, 255], alpha: 0.05 });
		expect(GLASS_SHADE).toEqual({ rgb: [0, 0, 0], alpha: 0.03 });
		const out = paintedRange([BLACK, grey(128)]);
		expect(out).toHaveLength(6);
		expect(out.slice(0, 2)).toEqual([BLACK, grey(128)]);
		expect(out[2]!.map((c) => Math.round(c * 100) / 100)).toEqual([12.75, 12.75, 12.75]);
		expect(out[3]!.map((c) => Math.round(c * 100) / 100)).toEqual([134.35, 134.35, 134.35]);
		expect(out[4]!.map((c) => Math.round(c * 100) / 100)).toEqual([0, 0, 0]);
		expect(out[5]!.map((c) => Math.round(c * 100) / 100)).toEqual([124.16, 124.16, 124.16]);
	});

	it('keeps dark secondary text at 4.5:1 over light glass that paints darker than the model', () => {
		// Dark theme glass over a white page paints near 187 in the model; in
		// Chrome it measured 182 near the bottom of a tall surface, where the
		// step chosen against the flat model gave 4.46:1.
		const surface = grey(187);
		const step = secondaryStep('light', [surface]);
		const darker = grey(182);
		expect(referenceContrast(asTuple(textOver('light', darker, step)), asTuple(darker))).toBeGreaterThanOrEqual(TEXT_CONTRAST);
	});

	it('gives white secondary text the full colour over glass on mid grey, where the glow costs the most', () => {
		// Dark theme glass, rgba(28, 28, 30, 0.3), over #808080 and #7a7a7a. In
		// Chrome the 80% step painted at 4.25 and 4.48 there.
		for (const level of [128, 122]) {
			const surface = grey(0.3 * 28 + 0.7 * level);
			expect(secondaryStep('dark', [surface])).toBe(100);
		}
	});
});

describe('secondaryStep', () => {
	it('dims secondary text to 60% where there is room', () => {
		expect(secondaryStep('light', [WHITE])).toBe(60);
		expect(secondaryStep('dark', [BLACK])).toBe(60);
	});

	it('brightens it as the backdrop nears the middle, up to the primary colour', () => {
		const steps = [WHITE, grey(200), grey(170), grey(150), grey(125)].map((s) => secondaryStep('light', [s]));
		expect(steps[0]).toBe(60);
		expect(steps.at(-1)).toBe(100);
		for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThanOrEqual(steps[i - 1]!);
		expect(steps).toContain(80);
	});

	it('falls back to the primary colour when nothing passes', () => {
		expect(secondaryStep('light', [BLACK])).toBe(100);
	});

	it('lists its steps dimmest first', () => {
		expect([...SECONDARY_STEPS]).toEqual([60, 80, 100]);
	});
});

describe('samplePoints', () => {
	it('samples three points across the middle of a short surface', () => {
		expect(samplePoints({ left: 0, top: 0, width: 100, height: 40 }, 1000, 1000)).toEqual([
			[15, 20],
			[50, 20],
			[85, 20]
		]);
	});

	it('samples two rows on a surface taller than 56px', () => {
		const points = samplePoints({ left: 10, top: 100, width: 200, height: 80 }, 1000, 1000);
		expect(points).toEqual([
			[40, 120],
			[110, 120],
			[180, 120],
			[40, 160],
			[110, 160],
			[180, 160]
		]);
		expect(samplePoints({ left: 0, top: 0, width: 10, height: 56 }, 99, 99)).toHaveLength(3);
	});

	it('samples only the part of the surface inside the viewport', () => {
		const row = (y: number, xs: number[]) => xs.map((x) => [x, y]);
		// Cut on the left or the right: three points across what shows.
		expect(samplePoints({ left: -50, top: 0, width: 100, height: 40 }, 1000, 1000)).toEqual(row(20, [7.5, 25, 42.5]));
		expect(samplePoints({ left: 0, top: 0, width: 100, height: 40 }, 50, 1000)).toEqual(row(20, [7.5, 25, 42.5]));
		// Cut at the top or the bottom: the row moves into what shows.
		expect(samplePoints({ left: 0, top: 0, width: 100, height: 40 }, 1000, 20)).toEqual(row(10, [15, 50, 85]));
		expect(samplePoints({ left: 0, top: -20, width: 100, height: 40 }, 1000, 1000)).toEqual(row(10, [15, 50, 85]));
		expect(samplePoints({ left: 0, top: -21, width: 100, height: 40 }, 1000, 1000)).toEqual(row(9.5, [15, 50, 85]));
	});

	it('samples a sheet whose low detent leaves only its top in view', () => {
		// The sheet is a viewport tall and slid down to show its top 15%.
		const points = samplePoints({ left: 0, top: 717, width: 390, height: 844 }, 390, 844);
		expect(points.length).toBeGreaterThan(0);
		for (const [x, y] of points) {
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThan(390);
			expect(y).toBeGreaterThanOrEqual(717);
			expect(y).toBeLessThan(844);
		}
		// 127px shows: two rows, a quarter and three quarters down it.
		expect(new Set(points.map(([, y]) => y))).toEqual(new Set([717 + 127 * 0.25, 717 + 127 * 0.75]));
	});

	it('returns nothing for a surface wholly outside the viewport', () => {
		expect(samplePoints({ left: 0, top: -40, width: 100, height: 40 }, 1000, 1000)).toEqual([]);
		expect(samplePoints({ left: 0, top: 1000, width: 100, height: 40 }, 1000, 1000)).toEqual([]);
		expect(samplePoints({ left: -100, top: 0, width: 100, height: 40 }, 1000, 1000)).toEqual([]);
		expect(samplePoints({ left: 1000, top: 0, width: 100, height: 40 }, 1000, 1000)).toEqual([]);
	});

	it('returns nothing for a surface with no size', () => {
		expect(samplePoints({ left: 0, top: 0, width: 0, height: 40 }, 1000, 1000)).toEqual([]);
		expect(samplePoints({ left: 0, top: 0, width: 40, height: 0 }, 1000, 1000)).toEqual([]);
	});
});

describe('readBackdropHint and resolveGlassTone', () => {
	it('reads only light and dark as hints', () => {
		expect(readBackdropHint('light')).toBe('light');
		expect(readBackdropHint('dark')).toBe('dark');
		for (const value of [null, '', 'Light', 'auto', 'theme']) expect(readBackdropHint(value)).toBeNull();
	});

	it('reads the tone prop, with auto for anything unknown', () => {
		for (const value of ['auto', 'light', 'dark', 'theme'] as const) expect(resolveGlassTone(value)).toBe(value);
		for (const value of [undefined, null, '', 'Light', 3, 'off']) expect(resolveGlassTone(value)).toBe('auto');
	});
});

describe('gradientColours', () => {
	it('reads the stops of a computed gradient', () => {
		expect(gradientColours('linear-gradient(rgb(0, 0, 0), rgba(255, 255, 255, 0.5))')).toEqual([
			rgba(BLACK, 1),
			rgba(WHITE, 0.5)
		]);
		expect(gradientColours('radial-gradient(color(srgb 1 0 0) 10%, transparent 90%)')).toEqual([
			rgba([255, 0, 0], 1),
			rgba(BLACK, 0)
		]);
	});

	it('returns an empty list for none', () => {
		expect(gradientColours('none')).toEqual([]);
		expect(gradientColours('')).toEqual([]);
		expect(gradientColours(' NONE ')).toEqual([]);
	});

	it.each([
		'url("photo.jpg")',
		'linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1)), url(a.png)',
		'image-set("a.png" 1x)',
		'-webkit-image-set(url(a.png) 1x)',
		'linear-gradient(oklch(0.5 0.1 20), rgb(0, 0, 0))',
		'linear-gradient(lab(50 0 0), rgb(0, 0, 0))',
		'linear-gradient(color(display-p3 1 0 0), rgb(0, 0, 0))',
		'linear-gradient(hsl(0 0% 0%), rgb(0, 0, 0))',
		'linear-gradient(90deg)',
		'cross-fade(url(a.png), url(b.png))',
		'linear-gradient(color(xsrgb 1 0 0), rgb(0, 0, 0))',
		'linear-gradient(rgb(0, 0, 0), rgb(1 2))',
		'linear-gradient(rgb(1 2), rgb(0, 0, 0))',
		'paint(foo)',
		'element(#a)'
	])('returns null for %s', (value) => {
		expect(gradientColours(value)).toBeNull();
	});
});

describe('gradientColours with a colour reader', () => {
	it('hands every colour function and keyword to the reader', () => {
		const seen: string[] = [];
		const read = (value: string) => {
			seen.push(value);
			return rgba(BLACK, 1);
		};
		expect(
			gradientColours('linear-gradient(oklch(0.5 0.1 20), lab(50 0 0) 40%, hsl(0 0% 0%), transparent, currentcolor)', read)
		).toHaveLength(5);
		expect(seen).toEqual(['oklch(0.5 0.1 20)', 'lab(50 0 0)', 'hsl(0 0% 0%)', 'transparent', 'currentcolor']);
	});

	it('returns null when the reader cannot read a stop', () => {
		expect(gradientColours('linear-gradient(oklch(0.5 0.1 20), rgb(0, 0, 0))', () => null)).toBeNull();
	});

	it('still returns null for an image, whatever the reader reads', () => {
		expect(gradientColours('linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1)), url(a.png)', () => rgba(BLACK, 1))).toBeNull();
	});
});

describe('parseLinearGradient', () => {
	const red = rgba([255, 0, 0], 1);
	const blue = rgba([0, 0, 255], 1);

	it('reads the default direction, to bottom', () => {
		expect(parseLinearGradient('linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))')).toEqual({
			direction: 180,
			stops: [
				{ colour: red, at: null },
				{ colour: blue, at: null }
			],
			repeating: false
		});
	});

	it.each([
		['90deg', 90],
		['0.25turn', 90],
		['-45deg', -45],
		['100grad', 90]
	])('reads the angle %s', (angle, degrees) => {
		const gradient = parseLinearGradient(`linear-gradient(${angle}, rgb(255, 0, 0), rgb(0, 0, 255))`)!;
		expect(gradient.direction).toBeCloseTo(degrees, 6);
	});

	it('reads an angle in radians', () => {
		const gradient = parseLinearGradient('linear-gradient(3.14159rad, rgb(255, 0, 0), rgb(0, 0, 255))')!;
		expect(gradient.direction as number).toBeCloseTo(180, 2);
	});

	it.each([
		['to right', { x: 1, y: 0 }],
		['to left', { x: -1, y: 0 }],
		['to top', { x: 0, y: 1 }],
		['to bottom', { x: 0, y: -1 }],
		['to right top', { x: 1, y: 1 }],
		['to left bottom', { x: -1, y: -1 }]
	])('reads the side or corner %s', (side, direction) => {
		expect(parseLinearGradient(`linear-gradient(${side}, rgb(255, 0, 0), rgb(0, 0, 255))`)!.direction).toEqual(direction);
	});

	it('reads stop positions in px and %, and a stop with two positions as two stops', () => {
		const gradient = parseLinearGradient('repeating-linear-gradient(rgb(255, 0, 0) 10px, rgb(0, 0, 255) 20% 50%)')!;
		expect(gradient.repeating).toBe(true);
		expect(gradient.stops).toEqual([
			{ colour: red, at: { px: 10 } },
			{ colour: blue, at: { fraction: 0.2 } },
			{ colour: blue, at: { fraction: 0.5 } }
		]);
	});

	it('reads colours with the reader it is given', () => {
		const gradient = parseLinearGradient('linear-gradient(oklch(0.5 0.1 20), lab(1 2 3))', () => red)!;
		expect(gradient.stops.map((s) => s.colour)).toEqual([red, red]);
	});

	it.each([
		'radial-gradient(rgb(0, 0, 0), rgb(1, 1, 1))',
		'conic-gradient(rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1)), linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0))',
		'linear-gradient(to middle, rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0) calc(10% + 2px), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0) 1px 2px 3px, rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0), 40%, rgb(1, 1, 1))',
		'linear-gradient(10% rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(1 2), rgb(1, 1, 1))',
		'url(a.png)',
		'none'
	])('returns null for %s', (value) => {
		expect(parseLinearGradient(value)).toBeNull();
	});
});

describe('linearGradientAt', () => {
	const box = { left: 100, top: 50, width: 200, height: 100 };
	const read = (text: string) => parseLinearGradient(text)!;
	const at = (text: string, x: number, y: number) => linearGradientAt(read(text), box, x, y);
	const channel = (c: Rgba) => Math.round(c.rgb[0]);

	it('runs top to bottom by default', () => {
		const g = 'linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))';
		expect(channel(at(g, 200, 50))).toBe(0);
		expect(channel(at(g, 200, 100))).toBe(128);
		expect(channel(at(g, 200, 150))).toBe(255);
		// Beyond the box it holds the end colours.
		expect(channel(at(g, 200, 0))).toBe(0);
		expect(channel(at(g, 200, 400))).toBe(255);
	});

	it('runs left to right at 90deg and for to right', () => {
		for (const dir of ['90deg', 'to right']) {
			const g = `linear-gradient(${dir}, rgb(0, 0, 0), rgb(255, 255, 255))`;
			expect(channel(at(g, 100, 100))).toBe(0);
			expect(channel(at(g, 150, 100))).toBe(64);
			expect(channel(at(g, 300, 100))).toBe(255);
		}
	});

	it('runs bottom to top at 0deg', () => {
		const g = 'linear-gradient(0deg, rgb(0, 0, 0), rgb(255, 255, 255))';
		expect(channel(at(g, 200, 150))).toBe(0);
		expect(channel(at(g, 200, 50))).toBe(255);
	});

	it('puts the corners of a corner gradient at its ends, and the other diagonal in the middle', () => {
		const g = 'linear-gradient(to right bottom, rgb(0, 0, 0), rgb(255, 255, 255))';
		expect(channel(at(g, 100, 50))).toBe(0);
		expect(channel(at(g, 300, 150))).toBe(255);
		expect(at(g, 300, 50).rgb[0]).toBeCloseTo(127.5, 6);
		expect(at(g, 100, 150).rgb[0]).toBeCloseTo(127.5, 6);
	});

	it('holds a hard stop', () => {
		const g = 'linear-gradient(90deg, rgb(0, 0, 0) 50%, rgb(255, 255, 255) 50%)';
		expect(channel(at(g, 199, 100))).toBe(0);
		expect(channel(at(g, 201, 100))).toBe(255);
	});

	it('places px stops along the line', () => {
		const g = 'linear-gradient(90deg, rgb(0, 0, 0) 20px, rgb(255, 255, 255) 120px)';
		expect(channel(at(g, 110, 100))).toBe(0);
		expect(at(g, 170, 100).rgb[0]).toBeCloseTo(127.5, 6);
		expect(channel(at(g, 250, 100))).toBe(255);
	});

	it('spreads unplaced stops evenly, and moves a stop before an earlier one up to it', () => {
		const spread = 'linear-gradient(90deg, rgb(0, 0, 0), rgb(100, 100, 100), rgb(200, 200, 200), rgb(255, 255, 255) 75%)';
		expect(channel(at(spread, 150, 100))).toBe(100);
		expect(channel(at(spread, 200, 100))).toBe(200);
		expect(channel(at(spread, 280, 100))).toBe(255);
		const backwards = 'linear-gradient(90deg, rgb(0, 0, 0) 60%, rgb(255, 255, 255) 20%)';
		expect(channel(at(backwards, 210, 100))).toBe(0);
		expect(channel(at(backwards, 230, 100))).toBe(255);
	});

	it('repeats a repeating gradient', () => {
		const g = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(200, 200, 200) 20px)';
		expect(channel(at(g, 110, 100))).toBe(100);
		expect(channel(at(g, 130, 100))).toBe(100);
		expect(channel(at(g, 250, 100))).toBe(100);
	});

	it('repeats from the first stop, and does not repeat a gradient of no length', () => {
		const g = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 10px, rgb(200, 200, 200) 30px)';
		expect(channel(at(g, 100, 100))).toBe(100);
		expect(channel(at(g, 125, 100))).toBe(150);
		const flat = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 50%, rgb(200, 200, 200) 50%)';
		expect(channel(at(flat, 120, 100))).toBe(0);
		expect(channel(at(flat, 280, 100))).toBe(200);
	});

	it('mixes premultiplied, so transparent does not darken', () => {
		const g = 'linear-gradient(90deg, rgba(0, 0, 0, 0), rgb(255, 255, 255))';
		const mid = at(g, 200, 100);
		expect(mid.rgb).toEqual([255, 255, 255]);
		expect(mid.alpha).toBeCloseTo(0.5, 6);
		const clear = linearGradientAt(read('linear-gradient(90deg, rgba(0, 0, 0, 0), rgba(9, 9, 9, 0))'), box, 200, 100);
		expect(clear.alpha).toBe(0);
	});

	it('gives the first colour for a box of no size', () => {
		const g = read('linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))');
		expect(linearGradientAt(g, { left: 0, top: 0, width: 0, height: 0 }, 5, 5).rgb).toEqual(BLACK);
	});
});

describe('parseLinearGradient and linearGradientAt, edge cases', () => {
	const box = { left: 0, top: 0, width: 100, height: 100 };
	const at = (text: string, x: number) => linearGradientAt(parseLinearGradient(text)!, box, x, 50);

	it.each([
		'xlinear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))x',
		'linear-gradient(a90deg, rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(90degx, rgb(0, 0, 0), rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0) x10px, rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0) 10pxx, rgb(1, 1, 1))',
		'linear-gradient(rgb(0, 0, 0) 1em, rgb(1, 1, 1))',
		'linear-gradient(x rgb(0, 0, 0), rgb(1, 1, 1))'
	])('returns null for %s', (value) => {
		expect(parseLinearGradient(value)).toBeNull();
	});

	it('reads around extra spaces', () => {
		const g = parseLinearGradient(' linear-gradient(to  right  top, rgb(0, 0, 0)  10px, rgb(255, 255, 255)) ')!;
		expect(g.direction).toEqual({ x: 1, y: 1 });
		expect(g.stops[0]!.at).toEqual({ px: 10 });
	});

	it('moves a middle stop that is before an earlier one up to it', () => {
		const g = 'linear-gradient(90deg, rgb(0, 0, 0) 0%, rgb(0, 0, 0) 60%, rgb(100, 100, 100) 20%, rgb(200, 200, 200) 100%)';
		// The 20% stop sits at 60%, so 70% is a quarter of the way to 100%.
		expect(at(g, 70).rgb[0]).toBeCloseTo(125, 6);
	});

	it('spreads unplaced stops from the stop before them', () => {
		const g = 'linear-gradient(90deg, rgb(0, 0, 0) 10%, rgb(100, 100, 100), rgb(200, 200, 200), rgb(255, 255, 255) 70%)';
		expect(at(g, 30).rgb[0]).toBeCloseTo(100, 6);
		expect(at(g, 50).rgb[0]).toBeCloseTo(200, 6);
	});

	it('mixes premultiplied by the alpha of both ends', () => {
		const g = 'linear-gradient(90deg, rgba(0, 0, 0, 0.5), rgba(200, 200, 200, 0.5))';
		const mid = at(g, 50);
		expect(mid.alpha).toBeCloseTo(0.5, 6);
		expect(mid.rgb[0]).toBeCloseTo(100, 6);
	});

	it('repeats from a first stop that is not at the start', () => {
		const g = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 10px, rgb(200, 200, 200) 30px)';
		expect(at(g, 15).rgb[0]).toBeCloseTo(50, 6);
		expect(at(g, 35).rgb[0]).toBeCloseTo(50, 6);
		expect(at(g, 5).rgb[0]).toBeCloseTo(150, 6);
	});

	it('repeats from the first stop, not from twice its offset', () => {
		const g = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 10px, rgb(255, 255, 255) 40px)';
		// 45px is 5px into the second period, so a sixth of the way to white.
		expect(at(g, 45).rgb[0]).toBeCloseTo(42.5, 6);
	});

	it('repeats before the first stop too', () => {
		const g = 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 40px, rgb(200, 200, 200) 60px)';
		// 15px is 25px before the first stop: three quarters of the way through the period before it.
		expect(at(g, 15).rgb[0]).toBeCloseTo(150, 6);
	});
});

describe('saturate and readSaturation', () => {
	it('leaves a colour as it is at 1, and a grey at any amount', () => {
		expect(saturate([255, 149, 0], 1)).toEqual([255, 149, 0]);
		for (const amount of [0, 0.5, 1.8, 3]) {
			saturate(grey(119), amount).forEach((c) => expect(c).toBeCloseTo(119, 6));
		}
	});

	it('matches what Chromium paints for the dark glass over orange and green', () => {
		// Measured in Chromium with the glass fill over #ff9500 and #34c759.
		const orange = saturate([186.9, 112.7, 9], 1.8).map(Math.round);
		expect(orange).toEqual([240, 106, 0]);
		const green = saturate([44.8, 147.7, 71.3], 1.8).map(Math.round);
		expect(green).toEqual([0, 170, 32]);
	});

	it('greys a colour out at 0, keeping its weighted brightness', () => {
		const [r, g, b] = saturate([200, 100, 50], 0);
		const expected = 0.213 * 200 + 0.715 * 100 + 0.072 * 50;
		for (const c of [r, g, b]) expect(c).toBeCloseTo(expected, 6);
	});

	it('reads saturate() from a computed backdrop-filter', () => {
		expect(readSaturation('blur(20px) saturate(1.8)')).toBeCloseTo(1.8, 6);
		expect(readSaturation('saturate(180%)')).toBeCloseTo(1.8, 6);
		expect(readSaturation('saturate( 2 ) blur(2px) saturate(0.5)')).toBeCloseTo(1, 6);
		expect(readSaturation('blur(20px)')).toBe(1);
		expect(readSaturation('none')).toBe(1);
		expect(readSaturation('')).toBe(1);
	});
});

describe('readBlur', () => {
	it('reads the blur radius of a computed backdrop-filter, 0 for none', () => {
		expect(readBlur('blur(20px) saturate(1.8)')).toBe(20);
		expect(readBlur('saturate(1.8)')).toBe(0);
		expect(readBlur('none')).toBe(0);
		expect(readBlur('')).toBe(0);
		expect(readBlur('blur(0px)')).toBe(0);
		// Two Gaussian blurs make one of the root of their squares summed.
		expect(readBlur('blur(3px) blur(4px)')).toBeCloseTo(5, 6);
		expect(readBlur('blur(2.5px)')).toBe(2.5);
		expect(readBlur('blur( 6px )')).toBe(6);
	});
});

describe('blurredGradientAt', () => {
	const box = { left: 0, top: 0, width: 600, height: 400 };
	const stripes = parseLinearGradient('repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 3px, rgb(255, 255, 255) 3px, rgb(255, 255, 255) 6px)')!;

	it('reads the gradient at the point with no blur', () => {
		expect(blurredGradientAt(stripes, box, 1, 10, 0).rgb).toEqual([0, 0, 0]);
		expect(blurredGradientAt(stripes, box, 4, 10, 0).rgb).toEqual([255, 255, 255]);
	});

	it('averages fine stripes under a blur wider than them, as the painted glass does', () => {
		for (const x of [1, 4, 90, 300]) {
			const { rgb, alpha } = blurredGradientAt(stripes, box, x, 10, 20);
			for (const c of rgb) expect(c).toBeGreaterThan(122);
			for (const c of rgb) expect(c).toBeLessThan(133);
			expect(alpha).toBe(1);
		}
	});

	it('mixes stripes running either way', () => {
		const across = parseLinearGradient('repeating-linear-gradient(180deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 3px, rgb(255, 255, 255) 3px, rgb(255, 255, 255) 6px)')!;
		for (const y of [1, 4, 101]) {
			for (const c of blurredGradientAt(across, box, 300, y, 20).rgb) {
				expect(c).toBeGreaterThan(122);
				expect(c).toBeLessThan(133);
			}
		}
	});

	it('centres the blur on the point, along either axis', () => {
		const down = parseLinearGradient('linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))')!;
		for (const c of blurredGradientAt(down, box, 300, 200, 20).rgb) expect(c).toBeCloseTo(127.5, -1);
	});

	it('centres the window exactly: a hard edge under the point paints the even mix', () => {
		const edge = parseLinearGradient('linear-gradient(90deg, rgb(0, 0, 0) 50%, rgb(255, 255, 255) 50%)')!;
		for (const c of blurredGradientAt(edge, box, 300, 200, 20).rgb) expect(c).toBeCloseTo(127.5, 6);
	});

	it('weighs the gradient as a Gaussian of the blur radius, along a diagonal gradient', () => {
		// A hard edge across the middle of a square, at 45deg. The point is 16px
		// before the edge along the gradient line. blur(20px) is a Gaussian with
		// a 20px standard deviation: 21% of it lies past 0.8 of that, so the mix
		// is a dark grey, about 54.
		const square = { left: 0, top: 0, width: 400, height: 400 };
		const edge = parseLinearGradient('linear-gradient(45deg, rgb(0, 0, 0) 50%, rgb(255, 255, 255) 50%)')!;
		const step = 16 / Math.SQRT2;
		const { rgb } = blurredGradientAt(edge, square, 200 - step, 200 + step, 20);
		for (const c of rgb) {
			expect(c).toBeGreaterThan(48);
			expect(c).toBeLessThan(60);
		}
		// Past the edge by the same, the mirror: a light grey.
		const past = blurredGradientAt(edge, square, 200 + step, 200 - step, 20);
		for (const c of past.rgb) {
			expect(c).toBeGreaterThan(195);
			expect(c).toBeLessThan(207);
		}
	});

	it('weighs each colour by its alpha, and gives nothing for a clear gradient', () => {
		const half = parseLinearGradient('linear-gradient(rgba(255, 0, 0, 0.5), rgba(255, 0, 0, 0.5))')!;
		const red = blurredGradientAt(half, box, 300, 200, 20);
		expect(red.rgb.map(Math.round)).toEqual([255, 0, 0]);
		expect(red.alpha).toBeCloseTo(0.5, 6);
		const clear = parseLinearGradient('linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))')!;
		expect(blurredGradientAt(clear, box, 300, 200, 20)).toEqual({ rgb: [0, 0, 0], alpha: 0 });
	});

	it('keeps a wide gradient close to its value at the point', () => {
		const wide = parseLinearGradient('linear-gradient(to right, rgb(0, 0, 0), rgb(255, 255, 255))')!;
		const { rgb } = blurredGradientAt(wide, box, 300, 10, 20);
		for (const c of rgb) expect(c).toBeCloseTo(127.5, 0);
	});
});

describe('accentMix and accentStep', () => {
	const BLUE: Rgb = [0, 113, 227];

	it('mixes the accent toward the tone colour', () => {
		expect(accentMix('light', BLUE, 100)).toEqual(BLUE);
		expect(accentMix('light', BLUE, 0)).toEqual(BLACK);
		expect(accentMix('dark', BLUE, 0)).toEqual(WHITE);
		expect(accentMix('dark', BLUE, 50)).toEqual([127.5, 184, 241]);
	});

	it('keeps the full accent where it holds 4.5:1', () => {
		// 7.56:1 on white, and 7.08:1 on white with the glass shade.
		expect(accentStep('light', [0, 64, 221], [WHITE])).toBe(100);
	});

	it('steps back an accent that holds on the flat glass but not on its shade', () => {
		// 4.70:1 on white, but 4.40:1 on white 3% darker.
		expect(accentStep('light', BLUE, [WHITE])).toBe(75);
	});

	it('steps toward the tone colour until it holds 4.5:1', () => {
		expect(accentStep('dark', BLUE, [BLACK])).toBe(75);
		expect(accentStep('light', BLUE, [grey(160)])).toBe(25);
	});

	it('falls back to the tone colour', () => {
		expect(accentStep('light', BLUE, [grey(120)])).toBe(0);
		expect(accentStep('light', BLUE, [BLACK])).toBe(0);
	});

	it('holds 4.5:1 over every surface for the step it picks, or picks 0 (seed 20261204)', () => {
		const rgb = fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }));
		fc.assert(
			fc.property(rgb, fc.array(rgb, { minLength: 1, maxLength: 4 }), (accent, surfaces) => {
				const ss = surfaces as Rgb[];
				const tone = chooseTone(ss, null)!;
				const step = accentStep(tone, accent as Rgb, ss);
				expect(ACCENT_STEPS).toContain(step);
				// Held over the surfaces and over the same with the glass glow or shade on them.
				const lit = paintedRange(ss);
				if (step !== 0) {
					for (const s of lit) expect(contrastRatio(accentMix(tone, accent as Rgb, step), s)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
				}
				// No larger step would have held.
				for (const larger of ACCENT_STEPS.filter((p) => p > step)) {
					expect(lit.every((s) => contrastRatio(accentMix(tone, accent as Rgb, larger), s) >= TEXT_CONTRAST)).toBe(false);
				}
			}),
			{ seed: 20261204, numRuns: 300 }
		);
	});
});

/**
 * The accessibility contract. Over any plain backdrop, in either theme, with
 * any tone the surface already had, the chosen text holds 4.5:1 and so its
 * glyphs hold 3:1, both measured against the backdrop with the glass fill
 * painted over it, by the reference WCAG maths in the test helpers.
 */
describe.each(Object.entries(THEME_FILLS))('glass text in the %s theme', (_theme, fill) => {
	const BACKDROPS: Array<[string, Rgb]> = [
		['white', WHITE],
		['black', BLACK],
		['mid grey', grey(119)],
		['accent blue', [0, 113, 227]],
		['yellow', [255, 214, 10]],
		['deep red', [120, 10, 20]]
	];

	it.each(BACKDROPS)('holds 4.5:1 for text and 3:1 for glyphs over %s', (_name, backdrop) => {
		const surface = paintOver(fill, backdrop);
		for (const current of [null, 'light', 'dark'] as const) {
			const tone = chooseTone([surface], current)!;
			const primary = referenceContrast(asTuple(textOver(tone, surface)), asTuple(surface));
			const step = secondaryStep(tone, [surface]);
			const secondary = referenceContrast(asTuple(textOver(tone, surface, step)), asTuple(surface));
			expect(primary).toBeGreaterThanOrEqual(TEXT_CONTRAST);
			expect(primary).toBeGreaterThanOrEqual(GLYPH_CONTRAST);
			expect(secondary).toBeGreaterThanOrEqual(TEXT_CONTRAST);
		}
	});

	it('uses both tones: dark text over white and light text over black', () => {
		expect(chooseTone([paintOver(fill, WHITE)], null)).toBe('light');
		expect(chooseTone([paintOver(fill, BLACK)], null)).toBe('dark');
	});
});

describe('glass tone properties (seed 20261204)', () => {
	const seed = 20261204;
	const byte = fc.integer({ min: 0, max: 255 });
	const colour = fc.tuple(byte, byte, byte) as fc.Arbitrary<Rgb>;
	const alpha = fc.double({ min: 0, max: 1, noNaN: true });
	const current = fc.constantFrom<BackdropTone | null>(null, 'light', 'dark');

	it('never accepts a tone that fails 4.5:1 over a plain backdrop', () => {
		fc.assert(
			fc.property(colour, colour, alpha, current, (backdrop, fillRgb, fillAlpha, now) => {
				const surface = paintOver(rgba(fillRgb, fillAlpha), backdrop);
				const tone = chooseTone([surface], now)!;
				const step = secondaryStep(tone, [surface]);
				return (
					referenceContrast(asTuple(textOver(tone, surface)), asTuple(surface)) >= TEXT_CONTRAST &&
					referenceContrast(asTuple(textOver(tone, surface, step)), asTuple(surface)) >= TEXT_CONTRAST
				);
			}),
			{ seed, numRuns: 500 }
		);
	});

	it('never rejects the current tone while it still passes', () => {
		fc.assert(
			fc.property(fc.array(colour, { minLength: 1, maxLength: 6 }), fc.constantFrom<BackdropTone>('light', 'dark'), (surfaces, now) => {
				const passes = surfaces.every(
					(s) => referenceContrast(asTuple(TONE_FOREGROUND[now]), asTuple(s)) >= TEXT_CONTRAST
				);
				return !passes || chooseTone(surfaces, now) === now;
			}),
			{ seed, numRuns: 500 }
		);
	});

	it('is stable: choosing again from its own answer gives the same answer', () => {
		fc.assert(
			fc.property(fc.array(colour, { minLength: 1, maxLength: 6 }), current, (surfaces, now) => {
				const first = chooseTone(surfaces, now);
				return chooseTone(surfaces, first) === first;
			}),
			{ seed, numRuns: 500 }
		);
	});

	it('never picks a secondary step dimmer than one that fails', () => {
		fc.assert(
			fc.property(colour, fc.constantFrom<BackdropTone>('light', 'dark'), (surface, tone) => {
				const step = secondaryStep(tone, [surface]);
				// Over the surface and over the same with the glass glow or shade on it.
				const passes = (s: number) =>
					paintedRange([surface]).every((lit) => referenceContrast(asTuple(textOver(tone, lit, s)), asTuple(lit)) >= TEXT_CONTRAST);
				const dimmerPasses = SECONDARY_STEPS.filter((s) => s < step).some(passes);
				return !dimmerPasses && (step === 100 || passes(step));
			}),
			{ seed, numRuns: 500 }
		);
	});

	it('round-trips any rgba() string', () => {
		fc.assert(
			fc.property(colour, fc.integer({ min: 0, max: 100 }), (c, a) => {
				const parsed = parseCssColor(`rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a / 100})`);
				return parsed !== null && parsed.rgb.every((v, i) => v === c[i]) && Math.abs(parsed.alpha - a / 100) < 1e-9;
			}),
			{ seed, numRuns: 300 }
		);
	});
});

describe('redShare', () => {
	const RED: Rgb = [210, 60, 60];

	it('is the least danger share, in DANGER_STEP steps, whose red stands more than RED_MARGIN above its green and blue', () => {
		expect(RED_MARGIN).toBe(60);
		// #d23c3c mixed toward black or white keeps 150 of red over green per 100%:
		// 40% gives exactly 60, which a browser's rounding can take under, so 45%.
		expect(redShare('light', RED)).toBe(45);
		expect(redShare('dark', RED)).toBe(45);
	});

	it('is null for a danger colour that is not red enough even at full strength', () => {
		expect(redShare('light', [200, 160, 150])).toBeNull();
		expect(redShare('dark', [90, 90, 90])).toBeNull();
	});

	it('takes a deeper red sooner', () => {
		expect(redShare('light', [255, 0, 0])).toBe(25);
	});

	it('can need the full danger colour', () => {
		// 62 of red over green at 100%, 58.9 at 95%.
		expect(redShare('light', [122, 60, 60])).toBe(100);
	});

	it('measures the red against the larger of green and blue', () => {
		// An orange: 150 over blue, but only 60 over green, never more than 60.
		expect(redShare('light', [210, 150, 60])).toBeNull();
	});
});

describe('dangerVeil', () => {
	const RED: Rgb = [210, 60, 60];
	const grey = (v: number): Rgb => [v, v, v];
	const ROW = { light: { rgb: [0, 0, 0] as Rgb, alpha: 0.06 }, dark: { rgb: [255, 255, 255] as Rgb, alpha: 0.1 } };
	const STRENGTH = { light: 70, dark: 25 };
	const onRow = (tone: 'light' | 'dark', glass: Rgb[], veil: number) =>
		veilSurfaces(tone, glass, veil).map((s) => paintOver(ROW[tone], s));

	it('keeps the tone and veil it is given where the danger text is already red enough', () => {
		expect(dangerVeil([grey(240)], ROW, RED, STRENGTH, { tone: 'light', veil: 0 })).toEqual({ tone: 'light', veil: 0 });
		// The dark tone needs only its own theme strength, 25%, which holds over black.
		expect(dangerVeil([grey(10)], ROW, RED, STRENGTH, { tone: 'dark', veil: 0 })).toEqual({ tone: 'dark', veil: 0 });
	});

	it('veils a mid grey glass under black labels until the danger text keeps a recognisable red', () => {
		const glass = [grey(128)];
		expect(dangerMix('light', RED, onRow('light', glass, 0), 70)).toBeLessThan(45);
		const found = dangerVeil(glass, ROW, RED, STRENGTH, { tone: 'light', veil: 0 })!;
		expect(found).not.toBeNull();
		expect(found.veil % VEIL_STEP).toBe(0);
		expect(found.veil).toBeLessThanOrEqual(MAX_VEIL);
		const required = found.tone === 'light' ? 45 : 25;
		expect(dangerMix(found.tone, RED, onRow(found.tone, glass, found.veil), STRENGTH[found.tone])).toBeGreaterThanOrEqual(required);
		// The labels still hold on the veiled glass and the row.
		expect(toneVeil(found.tone, veilSurfaces(found.tone, glass, found.veil), ROW[found.tone])).toBe(0);
		// And no smaller veil on either tone would do.
		for (const tone of ['light', 'dark'] as const) {
			for (let v = 0; v < found.veil; v += VEIL_STEP) {
				const need = tone === 'light' ? 45 : 25;
				const labels = toneVeil(tone, veilSurfaces(tone, glass, v), ROW[tone]) === 0;
				expect(labels && dangerMix(tone, RED, onRow(tone, glass, v), STRENGTH[tone]) >= need, `${tone} ${v}`).toBe(false);
			}
		}
	});

	it('prefers the tone it is given when both need the same veil', () => {
		// Over a glass where both tones hold at once with no veil, it keeps the given one.
		const glass = [grey(255)];
		expect(dangerVeil(glass, ROW, RED, { light: 70, dark: 25 }, { tone: 'light', veil: 0 })!.tone).toBe('light');
	});

	it('is null where no veil up to MAX_VEIL keeps the red on either tone', () => {
		// An opaque mid grey capsule under the labels: no veil reaches it.
		const opaque = { rgb: [128, 128, 128] as Rgb, alpha: 1 };
		expect(dangerVeil([grey(128)], { light: opaque, dark: opaque }, RED, STRENGTH, { tone: 'light', veil: 0 })).toBeNull();
	});

	it('asks only for the theme strength of a danger colour that cannot be red', () => {
		// No red share at all: the theme strength is what it asks for.
		const strengths = { light: 20, dark: 20 };
		const found = dangerVeil([grey(128)], ROW, [120, 120, 120], strengths, { tone: 'light', veil: 0 })!;
		expect(found).not.toBeNull();
		expect(dangerMix(found.tone, [120, 120, 120], onRow(found.tone, [grey(128)], found.veil), 20)).toBe(20);
		// A theme strength no veil reaches asks for too much.
		expect(dangerVeil([grey(128)], ROW, [120, 120, 120], { light: 70, dark: 70 }, { tone: 'light', veil: 0 })).toBeNull();
	});

	it('keeps a start that already does, even with more veil than it needs', () => {
		expect(dangerVeil([grey(240)], ROW, RED, STRENGTH, { tone: 'light', veil: 20 })).toEqual({ tone: 'light', veil: 20 });
	});

	it('takes the other tone where it needs less veil, either way', () => {
		expect(dangerVeil([grey(140)], ROW, RED, STRENGTH, { tone: 'dark', veil: 0 })).toEqual({ tone: 'light', veil: 25 });
		expect(dangerVeil([grey(60)], ROW, RED, STRENGTH, { tone: 'light', veil: 0 })).toEqual({ tone: 'dark', veil: 0 });
	});

	it('keeps the chosen tone on a tie, not the other', () => {
		// Grey 112, a 5% danger strength and no row tint: each tone first holds
		// at a 10% veil, so the tone it started from wins, whichever that is.
		const strengths = { light: 5, dark: 5 };
		expect(dangerVeil([grey(112)], {}, RED, strengths, { tone: 'dark', veil: 0 })).toEqual({ tone: 'dark', veil: 10 });
		expect(dangerVeil([grey(112)], {}, RED, strengths, { tone: 'light', veil: 0 })).toEqual({ tone: 'light', veil: 10 });
	});

	it('goes as far as MAX_VEIL', () => {
		expect(dangerVeil([grey(104)], ROW, RED, STRENGTH, { tone: 'dark', veil: 0 })).toEqual({ tone: 'dark', veil: 40 });
	});

	it('needs the labels to hold on the glass as well as the danger text on the capsule', () => {
		// The Alert's light capsule: the red holds on it at once, but black
		// labels do not hold on the darker glass beside it without a veil.
		const capsules = { light: { rgb: [255, 255, 255] as Rgb, alpha: 0.8 }, dark: { rgb: [255, 255, 255] as Rgb, alpha: 0.08 } };
		const found = dangerVeil([grey(100)], capsules, RED, STRENGTH, { tone: 'light', veil: 0 })!;
		expect(found.veil).toBeGreaterThan(0);
		expect(toneVeil(found.tone, veilSurfaces(found.tone, [grey(100)], found.veil), capsules[found.tone])).toBe(0);
	});

	it('works without a row tint, on the glass alone', () => {
		const found = dangerVeil([grey(128)], {}, RED, STRENGTH, { tone: 'light', veil: 0 })!;
		expect(found).not.toBeNull();
		expect(dangerMix(found.tone, RED, veilSurfaces(found.tone, [grey(128)], found.veil), STRENGTH[found.tone])).toBeGreaterThanOrEqual(found.tone === 'light' ? 45 : 25);
	});
});
