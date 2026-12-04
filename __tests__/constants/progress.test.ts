import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	PROGRESS_VIEW_STYLES,
	DEFAULT_PROGRESS_VIEW_STYLE,
	DEFAULT_PROGRESS_LABEL,
	PROGRESS_SIZES,
	PROGRESS_SIZE_PX,
	SPINNER_SPOKES,
	isDeterminate,
	progressTotal,
	progressFraction,
	resolveProgressStyle,
	progressAria,
	ringDash,
	spinnerSpokeOpacities
} from '../../src/lib/constants/progress';

const FUZZ_SEED = 20261130;

describe('progress', () => {
	it('lists the SwiftUI styles, automatic by default', () => {
		expect(PROGRESS_VIEW_STYLES).toEqual(['automatic', 'linear', 'circular']);
		expect(DEFAULT_PROGRESS_VIEW_STYLE).toBe('automatic');
	});

	it('names an unlabelled view Loading', () => {
		expect(DEFAULT_PROGRESS_LABEL).toBe('Loading');
	});

	it('sizes the spinner like the iOS activity indicators', () => {
		expect(PROGRESS_SIZES).toEqual(['sm', 'md', 'lg']);
		expect(PROGRESS_SIZE_PX).toEqual({
			sm: { diameter: 16, track: 3 },
			md: { diameter: 20, track: 4 },
			lg: { diameter: 37, track: 6 }
		});
	});

	describe('isDeterminate', () => {
		it.each([0, 0.5, 1, -3, 42])('is true for %s', (v) => expect(isDeterminate(v)).toBe(true));
		it.each([null, undefined, NaN, Infinity, -Infinity])('is false for %s', (v) =>
			expect(isDeterminate(v)).toBe(false)
		);
		it('is false for a numeric string', () => {
			expect(isDeterminate('0.5' as unknown as number)).toBe(false);
		});
	});

	describe('progressTotal', () => {
		it('keeps a positive finite total', () => {
			expect(progressTotal(10)).toBe(10);
			expect(progressTotal(0.25)).toBe(0.25);
		});
		it.each([0, -1, NaN, Infinity, null, undefined])('falls back to 1 for %s', (t) =>
			expect(progressTotal(t)).toBe(1)
		);
		it('rejects a numeric string', () => {
			expect(progressTotal('5' as unknown as number)).toBe(1);
		});
	});

	describe('progressFraction', () => {
		it('is null while indeterminate', () => {
			expect(progressFraction(undefined, 1)).toBeNull();
			expect(progressFraction(NaN, 1)).toBeNull();
		});
		it('divides by the total', () => {
			expect(progressFraction(3, 4)).toBe(0.75);
			expect(progressFraction(0.4, undefined)).toBe(0.4);
		});
		it('clamps below 0 and above 1', () => {
			expect(progressFraction(-2, 4)).toBe(0);
			expect(progressFraction(9, 4)).toBe(1);
		});
		it('keeps the ends', () => {
			expect(progressFraction(0, 4)).toBe(0);
			expect(progressFraction(4, 4)).toBe(1);
		});
		it('always lands in 0..1 for any finite input', () => {
			fc.assert(
				fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.double(), (v, t) => {
					const f = progressFraction(v, t)!;
					return f >= 0 && f <= 1;
				}),
				{ seed: FUZZ_SEED }
			);
		});
	});

	describe('resolveProgressStyle', () => {
		it('draws automatic as a bar when determinate and a spinner when not', () => {
			expect(resolveProgressStyle('automatic', true)).toBe('linear');
			expect(resolveProgressStyle('automatic', false)).toBe('circular');
		});
		it.each([true, false])('keeps an explicit style (determinate %s)', (d) => {
			expect(resolveProgressStyle('linear', d)).toBe('linear');
			expect(resolveProgressStyle('circular', d)).toBe('circular');
		});
	});

	describe('progressAria', () => {
		it('marks an indeterminate view busy, with no value', () => {
			expect(progressAria(undefined, 1)).toEqual({ 'aria-busy': 'true' });
			expect(progressAria(null, 1, 'Loading')).toEqual({ 'aria-busy': 'true' });
		});
		it('gives a determinate view its range and value', () => {
			expect(progressAria(3, 10)).toEqual({
				'aria-valuemin': 0,
				'aria-valuemax': 10,
				'aria-valuenow': 3
			});
		});
		it('clamps the value into the range', () => {
			expect(progressAria(12, 10)['aria-valuenow']).toBe(10);
			expect(progressAria(-1, 10)['aria-valuenow']).toBe(0);
		});
		it('uses the fallback total', () => {
			expect(progressAria(0.5, 0)['aria-valuemax']).toBe(1);
		});
		it('adds the value text only when given', () => {
			expect(progressAria(0.4, 1, '40%')['aria-valuetext']).toBe('40%');
			expect('aria-valuetext' in progressAria(0.4, 1, '')).toBe(false);
			expect('aria-valuetext' in progressAria(0.4, 1, null)).toBe(false);
		});
	});

	describe('ringDash', () => {
		it('is the circumference long', () => {
			expect(ringDash(0.5, 10).length).toBeCloseTo(2 * Math.PI * 10);
		});
		it('hides the whole ring at 0 and none at 1', () => {
			expect(ringDash(0, 10).offset).toBeCloseTo(2 * Math.PI * 10);
			expect(ringDash(1, 10).offset).toBe(0);
			expect(ringDash(0.25, 10).offset).toBeCloseTo(0.75 * 2 * Math.PI * 10);
		});
	});

	describe('spinnerSpokeOpacities', () => {
		it('has eight spokes by default, as iOS', () => {
			expect(SPINNER_SPOKES).toBe(8);
			expect(spinnerSpokeOpacities()).toHaveLength(8);
		});
		it('fades from 1 down to a quarter', () => {
			const o = spinnerSpokeOpacities(4);
			expect(o).toEqual([1, 0.8125, 0.625, 0.4375]);
		});
	});
});
