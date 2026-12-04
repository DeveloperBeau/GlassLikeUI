import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	isPressPointer,
	TOGGLE_DRAG_SLOP,
	TOGGLE_KNOB_TRAVEL,
	isKnobDrag,
	isOnAtRelease,
	knobOffset
} from '../../src/lib/actions/toggleKnobLogic';

const FUZZ_SEED = 20261203;

describe('toggle knob constants', () => {
	it('travels 20px, the 51px track less the 27px knob and two 2px insets', () => {
		expect(TOGGLE_KNOB_TRAVEL).toBe(51 - 27 - 2 * 2);
	});

	it('takes 4px of movement before a press is a drag', () => {
		expect(TOGGLE_DRAG_SLOP).toBe(4);
	});
});

describe('isKnobDrag', () => {
	it('treats a move within the slop as a tap', () => {
		expect(isKnobDrag(0)).toBe(false);
		expect(isKnobDrag(4)).toBe(false);
		expect(isKnobDrag(-4)).toBe(false);
	});

	it('treats a move past the slop either way as a drag', () => {
		expect(isKnobDrag(4.5)).toBe(true);
		expect(isKnobDrag(-5)).toBe(true);
	});

	it('does not treat a move that is not a number as a drag', () => {
		expect(isKnobDrag(NaN)).toBe(false);
	});
});

describe('knobOffset', () => {
	it('starts at the off end of an off switch and the on end of an on one', () => {
		expect(knobOffset(false, 0)).toBe(0);
		expect(knobOffset(true, 0)).toBe(20);
	});

	it('follows the pointer along the track', () => {
		expect(knobOffset(false, 7)).toBe(7);
		expect(knobOffset(true, -12)).toBe(8);
	});

	it('stops at both ends', () => {
		expect(knobOffset(false, -30)).toBe(0);
		expect(knobOffset(false, 300)).toBe(20);
		expect(knobOffset(true, 5)).toBe(20);
		expect(knobOffset(true, -300)).toBe(0);
	});

	it('stays put for a move that is not a number', () => {
		expect(knobOffset(false, NaN)).toBe(0);
		expect(knobOffset(true, Infinity)).toBe(20);
	});
});

describe('isPressPointer', () => {
	it('matches the pointer that pressed the knob', () => {
		expect(isPressPointer(3, { pointerId: 3 })).toBe(true);
	});

	it('refuses any other pointer', () => {
		expect(isPressPointer(3, { pointerId: 4 })).toBe(false);
		expect(isPressPointer(0, { pointerId: 1 })).toBe(false);
	});
});

describe('isOnAtRelease', () => {
	it('is on past the middle and off before it', () => {
		expect(isOnAtRelease(11)).toBe(true);
		expect(isOnAtRelease(20)).toBe(true);
		expect(isOnAtRelease(9)).toBe(false);
		expect(isOnAtRelease(0)).toBe(false);
	});

	it('is off exactly at the middle', () => {
		expect(isOnAtRelease(10)).toBe(false);
	});
});

describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
	it('never puts the knob off the track (no false positive)', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.oneof(fc.double({ noNaN: false }), fc.integer()), (on, dx) => {
				const offset = knobOffset(on, dx);
				return offset >= 0 && offset <= TOGGLE_KNOB_TRAVEL;
			}),
			{ seed: FUZZ_SEED, numRuns: 2000 }
		);
	});

	it('always lands on the side the knob was dragged to (no false negative)', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.integer({ min: -100, max: 100 }), (on, dx) => {
				// Off starts at 0 and on at 20, so the middle (10) is crossed at dx 10 or -10.
				const expected = on ? dx > -10 : dx > 10;
				return isOnAtRelease(knobOffset(on, dx)) === expected;
			}),
			{ seed: FUZZ_SEED, numRuns: 1000 }
		);
	});

	it('flips an off switch dragged fully right and an on switch dragged fully left', () => {
		fc.assert(
			fc.property(fc.integer({ min: 11, max: 500 }), (distance) => {
				return isOnAtRelease(knobOffset(false, distance)) && !isOnAtRelease(knobOffset(true, -distance));
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});
});
