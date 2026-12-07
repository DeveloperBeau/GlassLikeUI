import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	STEPPER_PAGE_STEPS,
	STEPPER_REPEAT_DELAY,
	STEPPER_REPEAT_INTERVAL,
	canStep,
	decimalsOf,
	stepperKey,
	stepperNext,
	stepperRange,
	stepperValue
} from '../../src/lib/actions/stepperLogic';

const FUZZ_SEED = 20261207;

describe('stepperRange', () => {
	it('keeps good bounds and step as they are', () => {
		expect(stepperRange(-5, 5, 0.5)).toEqual({ min: -5, max: 5, step: 0.5 });
	});

	it('uses 0 for a min that is not a finite number', () => {
		expect(stepperRange(Number.NaN, 10, 1).min).toBe(0);
		expect(stepperRange(Number.NEGATIVE_INFINITY, 10, 1).min).toBe(0);
	});

	it('uses 100 for a max that is not a finite number, or min when min is higher', () => {
		expect(stepperRange(0, Number.NaN, 1).max).toBe(100);
		expect(stepperRange(0, Number.POSITIVE_INFINITY, 1).max).toBe(100);
		expect(stepperRange(150, Number.NaN, 1).max).toBe(150);
	});

	it('raises a max below min to min', () => {
		expect(stepperRange(10, 2, 1)).toEqual({ min: 10, max: 10, step: 1 });
	});

	it('keeps a max equal to min', () => {
		expect(stepperRange(3, 3, 1)).toEqual({ min: 3, max: 3, step: 1 });
	});

	it('uses 1 for a step that is zero, negative or not a finite number', () => {
		expect(stepperRange(0, 10, 0).step).toBe(1);
		expect(stepperRange(0, 10, -2).step).toBe(1);
		expect(stepperRange(0, 10, Number.NaN).step).toBe(1);
		expect(stepperRange(0, 10, Number.POSITIVE_INFINITY).step).toBe(1);
	});
});

describe('decimalsOf', () => {
	it('counts the places after the point', () => {
		expect(decimalsOf(1)).toBe(0);
		expect(decimalsOf(0.5)).toBe(1);
		expect(decimalsOf(0.25)).toBe(2);
		expect(decimalsOf(-1.125)).toBe(3);
	});

	it('reads exponent notation', () => {
		expect(decimalsOf(2.5e-8)).toBe(9);
		expect(decimalsOf(1e-7)).toBe(7);
	});
});

describe('stepperValue', () => {
	const range = stepperRange(0, 10, 1);

	it('keeps a value inside the bounds', () => {
		expect(stepperValue(4, range)).toBe(4);
		expect(stepperValue(0, range)).toBe(0);
		expect(stepperValue(10, range)).toBe(10);
	});

	it('clamps a value outside the bounds to the nearest bound', () => {
		expect(stepperValue(-3, range)).toBe(0);
		expect(stepperValue(12, range)).toBe(10);
	});

	it('uses min for a value that is not a finite number', () => {
		expect(stepperValue(Number.NaN, stepperRange(2, 8, 1))).toBe(2);
		expect(stepperValue(Number.POSITIVE_INFINITY, stepperRange(2, 8, 1))).toBe(2);
	});

	it('does not snap a value off the step grid, as UIStepper does not', () => {
		expect(stepperValue(4.5, range)).toBe(4.5);
	});
});

describe('stepperNext', () => {
	const range = stepperRange(0, 10, 1);

	it('adds and takes away whole steps', () => {
		expect(stepperNext(4, 1, range, false)).toBe(5);
		expect(stepperNext(4, -1, range, false)).toBe(3);
		expect(stepperNext(4, 3, range, false)).toBe(7);
	});

	it('stops at the bounds without wrapping', () => {
		expect(stepperNext(10, 1, range, false)).toBe(10);
		expect(stepperNext(0, -1, range, false)).toBe(0);
		expect(stepperNext(8, 10, range, false)).toBe(10);
		expect(stepperNext(2, -10, range, false)).toBe(0);
	});

	it('wraps past max to min and past min to max when asked', () => {
		expect(stepperNext(10, 1, range, true)).toBe(0);
		expect(stepperNext(0, -1, range, true)).toBe(10);
	});

	it('does not wrap a step that lands on a bound', () => {
		expect(stepperNext(9, 1, range, true)).toBe(10);
		expect(stepperNext(1, -1, range, true)).toBe(0);
	});

	it('leaves no float noise', () => {
		const tenths = stepperRange(0, 1, 0.1);
		expect(stepperNext(0.2, 1, tenths, false)).toBe(0.3);
		expect(stepperNext(0.7, 1, tenths, false)).toBe(0.8);
		expect(stepperNext(0.3, -1, tenths, false)).toBe(0.2);
	});

	it('keeps the decimals of a value off the grid', () => {
		expect(stepperNext(0.15, 1, stepperRange(0, 1, 0.1), false)).toBe(0.25);
	});

	it('keeps the decimals of min', () => {
		expect(stepperNext(0.25, 1, stepperRange(0.25, 5, 1), false)).toBe(1.25);
	});

	it('steps from the clamped value when the value starts outside', () => {
		expect(stepperNext(50, -1, range, false)).toBe(9);
		expect(stepperNext(-50, 1, range, false)).toBe(1);
	});

	it('starts from min when the value is not a number', () => {
		expect(stepperNext(Number.NaN, 1, range, false)).toBe(1);
	});

	it('does nothing for zero steps, at the bounds too', () => {
		expect(stepperNext(4, 0, range, true)).toBe(4);
		expect(stepperNext(10, 0, range, true)).toBe(10);
		expect(stepperNext(0, 0, range, true)).toBe(0);
	});

	it('does not wrap down from max or up from min', () => {
		expect(stepperNext(10, -1, range, true)).toBe(9);
		expect(stepperNext(0, 1, range, true)).toBe(1);
	});
});

describe('canStep', () => {
	const range = stepperRange(0, 10, 1);

	it('allows a step away from the bounds', () => {
		expect(canStep(5, 1, range, false)).toBe(true);
		expect(canStep(5, -1, range, false)).toBe(true);
	});

	it('refuses a step past max or min', () => {
		expect(canStep(10, 1, range, false)).toBe(false);
		expect(canStep(0, -1, range, false)).toBe(false);
		expect(canStep(0, 1, range, false)).toBe(true);
		expect(canStep(10, -1, range, false)).toBe(true);
	});

	it('reads a value outside the bounds at the nearest bound', () => {
		expect(canStep(40, 1, range, false)).toBe(false);
		expect(canStep(-40, -1, range, false)).toBe(false);
	});

	it('always allows a step when it wraps and the bounds differ', () => {
		expect(canStep(10, 1, range, true)).toBe(true);
		expect(canStep(0, -1, range, true)).toBe(true);
	});

	it('refuses every step when the bounds meet', () => {
		const single = stepperRange(3, 3, 1);
		expect(canStep(3, 1, single, true)).toBe(false);
		expect(canStep(3, -1, single, true)).toBe(false);
		expect(canStep(3, 1, single, false)).toBe(false);
	});

	it('refuses every step for a range whose max is below min, built by hand', () => {
		expect(canStep(4, 1, { min: 5, max: 3, step: 1 }, true)).toBe(false);
		expect(canStep(4, -1, { min: 5, max: 3, step: 1 }, false)).toBe(false);
	});

	it('refuses a direction of zero', () => {
		expect(canStep(5, 0, range, false)).toBe(false);
		expect(canStep(5, 0, range, true)).toBe(false);
	});
});

describe('stepperKey', () => {
	it('maps the spin button keys of the WAI-ARIA pattern', () => {
		expect(stepperKey('ArrowUp')).toEqual({ kind: 'step', by: 1 });
		expect(stepperKey('ArrowDown')).toEqual({ kind: 'step', by: -1 });
		expect(stepperKey('PageUp')).toEqual({ kind: 'step', by: STEPPER_PAGE_STEPS });
		expect(stepperKey('PageDown')).toEqual({ kind: 'step', by: -STEPPER_PAGE_STEPS });
		expect(stepperKey('Home')).toEqual({ kind: 'min' });
		expect(stepperKey('End')).toEqual({ kind: 'max' });
	});

	it('ignores every other key, Left and Right included', () => {
		for (const key of ['ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Tab', 'a', '']) {
			expect(stepperKey(key)).toBeNull();
		}
	});

	it('pages by ten steps', () => {
		expect(STEPPER_PAGE_STEPS).toBe(10);
	});
});

describe('repeat timing', () => {
	it('waits before repeating, then repeats faster', () => {
		expect(STEPPER_REPEAT_DELAY).toBe(400);
		expect(STEPPER_REPEAT_INTERVAL).toBe(100);
	});
});

describe(`stepper fuzz (seed ${FUZZ_SEED})`, () => {
	const bounds = fc
		.tuple(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 0, max: 2000 }), fc.constantFrom(1, 2, 5, 0.5, 0.1, 0.25))
		.map(([min, span, step]) => stepperRange(min, min + span, step));

	it('never steps outside the bounds, wrapping or not', () => {
		fc.assert(
			fc.property(bounds, fc.double({ noNaN: false }), fc.integer({ min: -30, max: 30 }), fc.boolean(), (range, value, by, wraps) => {
				const next = stepperNext(value, by, range, wraps);
				return next >= range.min && next <= range.max;
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});

	it('moves by exactly one step whenever canStep allows it and no wrap is needed', () => {
		fc.assert(
			fc.property(bounds, fc.integer({ min: 0, max: 400 }), fc.constantFrom(1, -1), (range, index, direction) => {
				const value = Number(Math.min(range.max, range.min + index * range.step).toFixed(2));
				const next = stepperNext(value, direction, range, false);
				const moved = Math.abs(next - value);
				if (!canStep(value, direction, range, false)) return next === stepperValue(value, range);
				// A step that would pass the bound stops on it; otherwise it moves one step.
				return moved <= range.step + 1e-9 && moved > 0 && Math.sign(next - value) === direction;
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});

	it('agrees with canStep: a step it allows changes the value, one it refuses does not', () => {
		fc.assert(
			fc.property(bounds, fc.double({ min: -3000, max: 3000, noNaN: true }), fc.constantFrom(1, -1), fc.boolean(), (range, value, direction, wraps) => {
				const start = stepperValue(value, range);
				const next = stepperNext(value, direction, range, wraps);
				return canStep(value, direction, range, wraps) ? next !== start : next === start;
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});
});
