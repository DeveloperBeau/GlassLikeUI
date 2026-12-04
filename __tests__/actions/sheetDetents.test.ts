import { describe, it, expect } from 'vitest';
import {
	DEFAULT_DETENT_FRACTIONS,
	DEFAULT_SHEET_LABELS,
	detentLabel,
	sheetLabels,
	isFullHeightFraction,
	resolveDetentFraction,
	detentKey,
	isDetentOffered,
	levelIndexOf,
	openingDetent,
	normalizeDetents,
	type SheetDetent
} from '../../src/lib/actions/dragSnapMath';

describe('resolveDetentFraction', () => {
	it('reads the named detents from the default table', () => {
		for (const [name, fraction] of Object.entries(DEFAULT_DETENT_FRACTIONS)) {
			expect(resolveDetentFraction(name as SheetDetent, 800)).toBe(fraction);
		}
	});

	it('is 0 for a name not in the table', () => {
		expect(resolveDetentFraction('huge' as SheetDetent, 800)).toBe(0);
	});

	it('takes a fraction as it is, clamped into 0..1', () => {
		expect(resolveDetentFraction({ fraction: 0.3 }, 800)).toBe(0.3);
		expect(resolveDetentFraction({ fraction: 1.5 }, 800)).toBe(1);
		expect(resolveDetentFraction({ fraction: -0.2 }, 800)).toBe(0);
		expect(resolveDetentFraction({ fraction: 0 }, 800)).toBe(0);
		expect(resolveDetentFraction({ fraction: 1 }, 800)).toBe(1);
	});

	it('treats a fraction that is not a finite number as 0', () => {
		expect(resolveDetentFraction({ fraction: Number.NaN }, 800)).toBe(0);
		expect(resolveDetentFraction({ fraction: Number.POSITIVE_INFINITY }, 800)).toBe(0);
	});

	it('divides a height by the viewport height, capped at the full viewport', () => {
		expect(resolveDetentFraction({ height: 200 }, 800)).toBe(0.25);
		expect(resolveDetentFraction({ height: 1600 }, 800)).toBe(1);
		expect(resolveDetentFraction({ height: -10 }, 800)).toBe(0);
	});

	it('is 0 for a height while the viewport height is unknown', () => {
		expect(resolveDetentFraction({ height: 200 }, 0)).toBe(0);
		expect(resolveDetentFraction({ height: 200 }, -1)).toBe(0);
	});

});

describe('detentLabel', () => {
	it('names the named detents', () => {
		expect(detentLabel('small')).toBe('Small');
		expect(detentLabel('medium')).toBe('Medium');
		expect(detentLabel('large')).toBe('Large');
		expect(detentLabel('fullscreen')).toBe('Full screen');
	});

	it('falls back to the raw name for a name not in the table', () => {
		expect(detentLabel('huge' as SheetDetent)).toBe('huge');
	});

	it('reads a fraction as a whole percentage, clamped', () => {
		expect(detentLabel({ fraction: 0.333 })).toBe('33%');
		expect(detentLabel({ fraction: 0.335 })).toBe('34%');
		expect(detentLabel({ fraction: 2 })).toBe('100%');
	});

	it('reads a height in whole pixels', () => {
		expect(detentLabel({ height: 320.4 })).toBe('320 pixels');
		expect(detentLabel({ height: 320.6 })).toBe('321 pixels');
	});
});

describe('isFullHeightFraction', () => {
	it('is true from the large detent up', () => {
		expect(isFullHeightFraction(DEFAULT_DETENT_FRACTIONS.large)).toBe(true);
		expect(isFullHeightFraction(1)).toBe(true);
	});

	it('is false below it', () => {
		expect(isFullHeightFraction(0.89)).toBe(false);
		expect(isFullHeightFraction(0.5)).toBe(false);
	});
});

const fractionsOf = (levels: { fraction: number }[]) => levels.map((l) => l.fraction);

describe('normalizeDetents', () => {
	it('keeps an ordered list as it is, with each detent beside its fraction', () => {
		expect(normalizeDetents(['small', { fraction: 0.4 }, { height: 600 }, 'large'], 1000)).toEqual([
			{ detent: 'small', fraction: 0.25 },
			{ detent: { fraction: 0.4 }, fraction: 0.4 },
			{ detent: { height: 600 }, fraction: 0.6 },
			{ detent: 'large', fraction: 0.9 }
		]);
	});

	it('sorts a list passed out of order, smallest first', () => {
		const levels = normalizeDetents([{ height: 600 }, 'small', 'large', { fraction: 0.4 }], 1000);
		expect(fractionsOf(levels)).toEqual([0.25, 0.4, 0.6, 0.9]);
		expect(levels.map((l) => l.detent)).toEqual(['small', { fraction: 0.4 }, { height: 600 }, 'large']);
	});

	it('collapses detents with the same fraction into the first one given', () => {
		const levels = normalizeDetents([{ fraction: 0.5 }, 'medium', 'large'], 1000);
		expect(levels).toEqual([
			{ detent: { fraction: 0.5 }, fraction: 0.5 },
			{ detent: 'large', fraction: 0.9 }
		]);
		expect(normalizeDetents(['medium', { fraction: 0.5 }], 1000)[0]!.detent).toBe('medium');
	});

	it('collapses a height capped at the viewport into fullscreen', () => {
		const levels = normalizeDetents(['medium', 'fullscreen', { height: 2000 }], 1000);
		expect(fractionsOf(levels)).toEqual([0.5, 1]);
		expect(levels[1]!.detent).toBe('fullscreen');
	});

	it('collapses two heights that a shorter viewport caps to the same size', () => {
		const detents = [{ height: 300 }, { height: 600 }, { height: 900 }];
		expect(fractionsOf(normalizeDetents(detents, 1000))).toEqual([0.3, 0.6, 0.9]);
		const short = normalizeDetents(detents, 600);
		expect(fractionsOf(short)).toEqual([0.5, 1]);
		expect(short[1]!.detent).toEqual({ height: 600 });
	});

	it('is empty for no detents', () => {
		expect(normalizeDetents([], 1000)).toEqual([]);
	});
});

describe('levelIndexOf', () => {
	// Built inside each test, not at collection, so mutation coverage sees it per test.
	const sample = () =>
		normalizeDetents(['large', { fraction: 0.3 }, { height: 200 }, 'medium'], 1000);

	it('finds a detent by value, in sorted order', () => {
		const levels = sample();
		expect(levelIndexOf(levels, { height: 200 }, 1000)).toBe(0);
		expect(levelIndexOf(levels, { fraction: 0.3 }, 1000)).toBe(1);
		expect(levelIndexOf(levels, 'medium', 1000)).toBe(2);
		expect(levelIndexOf(levels, 'large', 1000)).toBe(3);
	});

	it('finds a detent that was collapsed through the level with its fraction', () => {
		const merged = normalizeDetents(['medium', { fraction: 0.5 }, 'large'], 1000);
		expect(levelIndexOf(merged, { fraction: 0.5 }, 1000)).toBe(0);
		expect(levelIndexOf(merged, { height: 900 }, 1000)).toBe(1);
	});

	it('falls back to the nearest level for a detent not offered, the smaller on a tie', () => {
		const levels = sample(); // 0.2, 0.3, 0.5, 0.9
		expect(levelIndexOf(levels, { fraction: 0.45 }, 1000)).toBe(2);
		expect(levelIndexOf(levels, { fraction: 0.35 }, 1000)).toBe(1);
		// 0.5 sits exactly halfway between 0.25 and 0.75: the smaller wins.
		expect(levelIndexOf(normalizeDetents(['small', { fraction: 0.75 }], 1000), 'medium', 1000)).toBe(0);
		expect(levelIndexOf(levels, 'fullscreen', 1000)).toBe(3);
		expect(levelIndexOf(levels, { fraction: 0 }, 1000)).toBe(0);
		expect(levelIndexOf(normalizeDetents(['small', 'medium'], 1000), 'large', 1000)).toBe(1);
		expect(levelIndexOf([], 'medium', 1000)).toBe(0);
	});
});

describe('sheetLabels', () => {
	it('is the English defaults with nothing given', () => {
		expect(sheetLabels()).toEqual(DEFAULT_SHEET_LABELS);
		expect(DEFAULT_SHEET_LABELS.size).toBe('Sheet size');
		expect(DEFAULT_SHEET_LABELS.pixels(320)).toBe('320 pixels');
	});

	it('lays the given labels over the defaults, leaving the rest', () => {
		const pixels = (n: number) => `${n} px`;
		const labels = sheetLabels({ size: 'Taille', medium: 'Moyen', pixels });
		expect(labels).toEqual({ ...DEFAULT_SHEET_LABELS, size: 'Taille', medium: 'Moyen', pixels });
		expect(DEFAULT_SHEET_LABELS.size).toBe('Sheet size');
	});

	it('reads detents in the given words', () => {
		const labels = sheetLabels({ fullscreen: 'Plein écran', pixels: (n) => `${n} px` });
		expect(detentLabel('fullscreen', labels)).toBe('Plein écran');
		expect(detentLabel('small', labels)).toBe('Small');
		expect(detentLabel({ height: 320.6 }, labels)).toBe('321 px');
		expect(detentLabel({ fraction: 0.5 }, labels)).toBe('50%');
	});
});

describe('isDetentOffered', () => {
	const levels = () => normalizeDetents(['medium', { fraction: 0.5 }, { height: 900 }], 1000);

	it('is true for a detent in the list, or one collapsed into a level', () => {
		expect(isDetentOffered(levels(), 'medium', 1000)).toBe(true);
		expect(isDetentOffered(levels(), { fraction: 0.5 }, 1000)).toBe(true);
		expect(isDetentOffered(levels(), 'large', 1000)).toBe(true);
	});

	it('is false for a size the list does not have', () => {
		expect(isDetentOffered(levels(), 'small', 1000)).toBe(false);
		expect(isDetentOffered(levels(), { height: 900 }, 500)).toBe(false);
		expect(isDetentOffered([], 'medium', 1000)).toBe(false);
	});
});

describe('openingDetent', () => {
	it('is the initial detent when offered, as given', () => {
		const initial = { height: 300 };
		expect(openingDetent(normalizeDetents([{ height: 300 }, 'large'], 1000), initial, 1000)).toBe(initial);
	});

	it('is the smallest level when the initial detent is not offered', () => {
		expect(openingDetent(normalizeDetents(['large', 'small'], 1000), 'medium', 1000)).toBe('small');
		expect(openingDetent(normalizeDetents(['small', 'medium'], 1000), 'large', 1000)).toBe('small');
	});

	it('is the initial detent when there are no levels', () => {
		expect(openingDetent([], 'medium', 1000)).toBe('medium');
	});
});

describe('detentKey', () => {
	it('is the name, or the kind and value of a custom detent', () => {
		expect(detentKey('medium')).toBe('medium');
		expect(detentKey({ fraction: 0.3 })).toBe('f:0.3');
		expect(detentKey({ height: 300 })).toBe('h:300');
	});

	it('is the same for two objects with the same value, and differs otherwise', () => {
		expect(detentKey({ height: 300 })).toBe(detentKey({ height: 300 }));
		expect(detentKey({ height: 300 })).not.toBe(detentKey({ height: 301 }));
		expect(detentKey({ fraction: 0.3 })).not.toBe(detentKey({ height: 0.3 }));
	});
});
