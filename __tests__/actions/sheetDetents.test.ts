import { describe, it, expect } from 'vitest';
import {
	DEFAULT_DETENT_FRACTIONS,
	detentKey,
	detentLabel,
	isFullHeightFraction,
	resolveDetentFraction,
	resolveDetentFractions,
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

	it('resolves a list in order', () => {
		expect(resolveDetentFractions(['small', { fraction: 0.4 }, { height: 600 }, 'large'], 1000)).toEqual([
			0.25, 0.4, 0.6, 0.9
		]);
		expect(resolveDetentFractions([], 1000)).toEqual([]);
	});
});

describe('detentKey', () => {
	it('is the name for a named detent', () => {
		expect(detentKey('medium')).toBe('medium');
	});

	it('tells fractions and heights apart by kind and value', () => {
		expect(detentKey({ fraction: 0.3 })).toBe('fraction:0.3');
		expect(detentKey({ height: 300 })).toBe('height:300');
		expect(detentKey({ fraction: 0.3 })).toBe(detentKey({ fraction: 0.3 }));
		expect(detentKey({ fraction: 0.3 })).not.toBe(detentKey({ fraction: 0.4 }));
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
