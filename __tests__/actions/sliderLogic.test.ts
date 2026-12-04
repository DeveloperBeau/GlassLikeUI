import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { sliderFraction, sliderRange, sliderValue, stepDecimals } from '../../src/lib/actions/sliderLogic';

const FUZZ_SEED = 20261203;

describe('sliderRange', () => {
	it('keeps sound bounds and step as given', () => {
		expect(sliderRange(-5, 5, 0.5)).toEqual({ min: -5, max: 5, step: 0.5 });
	});

	it('falls back to 0 and 100 for non-finite bounds, as a native input does', () => {
		expect(sliderRange(NaN, NaN, 1)).toEqual({ min: 0, max: 100, step: 1 });
		expect(sliderRange(-Infinity, Infinity, 1)).toEqual({ min: 0, max: 100, step: 1 });
	});

	it('raises a max below min to min', () => {
		expect(sliderRange(10, 2, 1)).toEqual({ min: 10, max: 10, step: 1 });
	});

	it('raises the default max to a min above it', () => {
		expect(sliderRange(150, NaN, 1)).toEqual({ min: 150, max: 150, step: 1 });
	});

	it('keeps a max equal to min', () => {
		expect(sliderRange(3, 3, 1)).toEqual({ min: 3, max: 3, step: 1 });
	});

	it('replaces a zero, negative or non-finite step with 1', () => {
		expect(sliderRange(0, 10, 0).step).toBe(1);
		expect(sliderRange(0, 10, -2).step).toBe(1);
		expect(sliderRange(0, 10, NaN).step).toBe(1);
		expect(sliderRange(0, 10, Infinity).step).toBe(1);
	});
});

describe('stepDecimals', () => {
	it('counts the decimal places of a step', () => {
		expect(stepDecimals(1)).toBe(0);
		expect(stepDecimals(0.5)).toBe(1);
		expect(stepDecimals(0.25)).toBe(2);
		expect(stepDecimals(10)).toBe(0);
	});

	it('reads a step written in exponent form', () => {
		expect(stepDecimals(1e-7)).toBe(7);
		expect(stepDecimals(1e-12)).toBe(12);
		expect(stepDecimals(2.5e-8)).toBe(9);
	});
});

describe('sliderValue', () => {
	const percent = sliderRange(0, 100, 1);

	it('keeps a value already on a step', () => {
		expect(sliderValue(42, percent)).toBe(42);
	});

	it('clamps below min and above max', () => {
		expect(sliderValue(-10, percent)).toBe(0);
		expect(sliderValue(130, percent)).toBe(100);
	});

	it('rounds to the nearest step from min', () => {
		expect(sliderValue(7, sliderRange(1, 21, 5))).toBe(6);
		expect(sliderValue(9, sliderRange(1, 21, 5))).toBe(11);
	});

	it('rounds a half step up', () => {
		expect(sliderValue(2.5, sliderRange(0, 10, 5))).toBe(5);
	});

	it('never lands a step past max', () => {
		expect(sliderValue(10, sliderRange(0, 10, 6))).toBe(6);
	});

	it('leaves no float noise on a decimal step', () => {
		expect(sliderValue(0.3, sliderRange(0, 1, 0.1))).toBe(0.3);
		expect(sliderValue(0.7000001, sliderRange(0, 1, 0.1))).toBe(0.7);
	});

	it('reaches a max that is a whole number of decimal steps from min', () => {
		expect(sliderValue(0.3, sliderRange(0, 0.3, 0.1))).toBe(0.3);
		expect(sliderValue(0.7, sliderRange(0, 0.7, 0.1))).toBe(0.7);
		expect(sliderValue(0.6, sliderRange(0, 0.6, 0.2))).toBe(0.6);
		expect(sliderValue(5, sliderRange(0, 0.3, 0.1))).toBe(0.3);
	});

	it('still stops a step short of a max that is off the decimal steps', () => {
		expect(sliderValue(0.35, sliderRange(0, 0.35, 0.1))).toBe(0.3);
	});

	it('keeps the decimals of a fractional min', () => {
		expect(sliderValue(1, sliderRange(0.25, 3, 1))).toBe(1.25);
	});

	it('uses the midpoint for a value that is not a number', () => {
		expect(sliderValue(NaN, percent)).toBe(50);
		expect(sliderValue(Infinity, sliderRange(0, 10, 1))).toBe(5);
		expect(sliderValue(NaN, sliderRange(10, 20, 1))).toBe(15);
	});

	it('is min when the bounds meet', () => {
		expect(sliderValue(99, sliderRange(4, 4, 1))).toBe(4);
	});
});

describe('sliderFraction', () => {
	it('is 0 at min, 1 at max and in between along the track', () => {
		const range = sliderRange(-50, 50, 1);
		expect(sliderFraction(-50, range)).toBe(0);
		expect(sliderFraction(50, range)).toBe(1);
		expect(sliderFraction(0, range)).toBe(0.5);
		expect(sliderFraction(25, range)).toBe(0.75);
	});

	it('is 0 when the bounds meet', () => {
		expect(sliderFraction(4, sliderRange(4, 4, 1))).toBe(0);
	});

	it('stays within the track for a value outside the bounds', () => {
		const range = sliderRange(0, 10, 1);
		expect(sliderFraction(-5, range)).toBe(0);
		expect(sliderFraction(15, range)).toBe(1);
	});
});

describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
	const number = fc.oneof(
		fc.double({ min: -1e6, max: 1e6, noNaN: true }),
		fc.constantFrom(NaN, Infinity, -Infinity, 0)
	);
	const step = fc.oneof(fc.constantFrom(1, 0.1, 0.25, 5, 0, -1, NaN), fc.double({ min: 0.001, max: 1000, noNaN: true }));

	it('never settles outside the bounds or off a step (no false positive)', () => {
		fc.assert(
			fc.property(number, number, step, number, (min, max, size, value) => {
				const range = sliderRange(min, max, size);
				const settled = sliderValue(value, range);
				const steps = (settled - range.min) / range.step;
				return (
					settled >= range.min &&
					settled <= range.max &&
					Math.abs(steps - Math.round(steps)) < 1e-6 &&
					sliderFraction(settled, range) >= 0 &&
					sliderFraction(settled, range) <= 1
				);
			}),
			{ seed: FUZZ_SEED, numRuns: 2000 }
		);
	});

	it('always reaches max when max is a whole number of steps from min (no false negative)', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: -1000, max: 1000 }),
				fc.constantFrom(1, 2, 5, 10, 20, 25, 50, 100, 500),
				fc.integer({ min: 0, max: 60 }),
				(minCents, stepCents, k) => {
					// Built in whole hundredths, so the expected max is exact by hand.
					const maxCents = minCents + k * stepCents;
					const range = sliderRange(minCents / 100, maxCents / 100, stepCents / 100);
					return sliderValue(maxCents / 100, range) === maxCents / 100 && sliderValue(1e9, range) === maxCents / 100;
				}
			),
			{ seed: FUZZ_SEED, numRuns: 2000 }
		);
	});

	it('keeps every whole value of a whole step range as it is (no false negative)', () => {
		fc.assert(
			fc.property(fc.integer({ min: -500, max: 500 }), fc.integer({ min: 0, max: 500 }), fc.nat(), (min, span, raw) => {
				const range = sliderRange(min, min + span, 1);
				const value = min + (span === 0 ? 0 : raw % (span + 1));
				return sliderValue(value, range) === value;
			}),
			{ seed: FUZZ_SEED, numRuns: 1000 }
		);
	});
});
