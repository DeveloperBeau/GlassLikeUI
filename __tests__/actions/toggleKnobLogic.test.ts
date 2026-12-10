import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	dragSide,
	isPressPointer,
	TOGGLE_DRAG_SLOP,
	TOGGLE_METRICS,
	isKnobDrag,
	isOnAtRelease,
	knobOffset,
	knobTravel,
	toggleAppearance,
	toggleKnob,
	towardOn
} from '../../src/lib/actions/toggleKnobLogic';

const FUZZ_SEED = 20261203;

// Hand written, not read back from the module: the iOS 26 UISwitch measured in
// the iOS 26.5 simulator, and the switch before it.
const GLASS_TRAVEL = 63 - 37 - 2 * 2;
const CLASSIC_TRAVEL = 51 - 27 - 2 * 2;

describe('toggle metrics', () => {
	it('sizes the glass switch as the iOS 26 UISwitch: a 63 by 28 track and a 37 by 24 capsule knob', () => {
		expect(TOGGLE_METRICS.glass).toEqual({
			trackWidth: 63,
			trackHeight: 28,
			knobWidth: 37,
			knobHeight: 24,
			inset: 2
		});
	});

	it('keeps the classic switch at 51 by 31 with a round 27px knob', () => {
		expect(TOGGLE_METRICS.classic).toEqual({
			trackWidth: 51,
			trackHeight: 31,
			knobWidth: 27,
			knobHeight: 27,
			inset: 2
		});
	});

	it('takes 4px of movement before a press is a drag', () => {
		expect(TOGGLE_DRAG_SLOP).toBe(4);
	});
});

describe('knobTravel', () => {
	it('travels 22px on the glass track and 20px on the classic one', () => {
		expect(knobTravel('glass')).toBe(GLASS_TRAVEL);
		expect(knobTravel('classic')).toBe(CLASSIC_TRAVEL);
		expect(GLASS_TRAVEL).toBe(22);
	});
});

describe('toggleAppearance', () => {
	it('is glass by default', () => {
		expect(toggleAppearance(undefined)).toBe('glass');
		expect(toggleAppearance('glass')).toBe('glass');
	});

	it('keeps the classic switch when asked for', () => {
		expect(toggleAppearance('classic')).toBe('classic');
	});

	it('falls back to glass for a value it does not know', () => {
		expect(toggleAppearance('Classic')).toBe('glass');
		expect(toggleAppearance('solid')).toBe('glass');
		expect(toggleAppearance(null)).toBe('glass');
		expect(toggleAppearance(1)).toBe('glass');
	});
});

describe('toggleKnob', () => {
	it('gives the glass switch a glass knob and the classic one a solid knob by default', () => {
		expect(toggleKnob(undefined, 'glass')).toBe('glass');
		expect(toggleKnob(undefined, 'classic')).toBe('solid');
	});

	it('honours a knob asked for on either switch', () => {
		expect(toggleKnob('solid', 'glass')).toBe('solid');
		expect(toggleKnob('glass', 'classic')).toBe('glass');
		expect(toggleKnob('glass', 'glass')).toBe('glass');
		expect(toggleKnob('solid', 'classic')).toBe('solid');
	});

	it('falls back to the default for a knob it does not know', () => {
		expect(toggleKnob('lens', 'glass')).toBe('glass');
		expect(toggleKnob('lens', 'classic')).toBe('solid');
		expect(toggleKnob(null, 'classic')).toBe('solid');
	});
});

describe('towardOn', () => {
	it('is the pointer move itself left to right', () => {
		expect(towardOn(7, false)).toBe(7);
		expect(towardOn(-3, false)).toBe(-3);
	});

	it('is the pointer move turned round right to left, where on is at the left', () => {
		expect(towardOn(7, true)).toBe(-7);
		expect(towardOn(-3, true)).toBe(3);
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
		expect(knobOffset(false, 0, 22)).toBe(0);
		expect(knobOffset(true, 0, 22)).toBe(22);
		expect(knobOffset(true, 0, 20)).toBe(20);
	});

	it('follows the pointer along the track', () => {
		expect(knobOffset(false, 7, 22)).toBe(7);
		expect(knobOffset(true, -12, 22)).toBe(10);
	});

	it('stops at both ends of the track it is given', () => {
		expect(knobOffset(false, -30, 22)).toBe(0);
		expect(knobOffset(false, 300, 22)).toBe(22);
		expect(knobOffset(false, 300, 20)).toBe(20);
		expect(knobOffset(true, 5, 22)).toBe(22);
		expect(knobOffset(true, -300, 22)).toBe(0);
	});

	it('stays put for a move that is not a number', () => {
		expect(knobOffset(false, NaN, 22)).toBe(0);
		expect(knobOffset(true, Infinity, 22)).toBe(22);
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
		expect(isOnAtRelease(12, 22)).toBe(true);
		expect(isOnAtRelease(22, 22)).toBe(true);
		expect(isOnAtRelease(10, 22)).toBe(false);
		expect(isOnAtRelease(0, 22)).toBe(false);
	});

	it('is off exactly at the middle', () => {
		expect(isOnAtRelease(11, 22)).toBe(false);
		expect(isOnAtRelease(10, 20)).toBe(false);
	});

	it('finds the middle of the track it is given', () => {
		expect(isOnAtRelease(10.5, 20)).toBe(true);
		expect(isOnAtRelease(10.5, 22)).toBe(false);
	});
});

describe('dragSide', () => {
	it('is undefined while the knob is not dragged, so the track shows the value', () => {
		expect(dragSide(null, 22)).toBeUndefined();
	});

	it('is the side the dragged knob is on', () => {
		expect(dragSide(0, 22)).toBe('off');
		expect(dragSide(10, 22)).toBe('off');
		expect(dragSide(12, 22)).toBe('on');
		expect(dragSide(22, 22)).toBe('on');
	});

	it('is off exactly at the middle, where a release also stays off', () => {
		expect(dragSide(11, 22)).toBe('off');
		expect(dragSide(10, 20)).toBe('off');
	});

	it('finds the middle of the travel it is given', () => {
		expect(dragSide(10.5, 20)).toBe('on');
		expect(dragSide(10.5, 22)).toBe('off');
	});
});

describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
	const travel = fc.constantFrom(GLASS_TRAVEL, CLASSIC_TRAVEL);

	it('never puts the knob off the track (no false positive)', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.oneof(fc.double({ noNaN: false }), fc.integer()), travel, (on, dx, t) => {
				const offset = knobOffset(on, dx, t);
				return offset >= 0 && offset <= t;
			}),
			{ seed: FUZZ_SEED, numRuns: 2000 }
		);
	});

	it('always lands on the side the knob was dragged to (no false negative)', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.integer({ min: -100, max: 100 }), travel, (on, dx, t) => {
				// The middle is half the travel from either end.
				const expected = on ? dx > -t / 2 : dx > t / 2;
				return isOnAtRelease(knobOffset(on, dx, t), t) === expected;
			}),
			{ seed: FUZZ_SEED, numRuns: 1000 }
		);
	});

	it('shows the track of the side a release would commit to, at every point of a drag', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.integer({ min: -100, max: 100 }), travel, (on, dx, t) => {
				const offset = knobOffset(on, dx, t);
				return dragSide(offset, t) === (isOnAtRelease(offset, t) ? 'on' : 'off');
			}),
			{ seed: FUZZ_SEED, numRuns: 1000 }
		);
	});

	it('mirrors a drag under right to left', () => {
		fc.assert(
			fc.property(fc.boolean(), fc.integer({ min: -100, max: 100 }), (on, dx) => {
				return knobOffset(on, towardOn(dx, true), GLASS_TRAVEL) === knobOffset(on, -dx, GLASS_TRAVEL);
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});

	it('only ever resolves to a known appearance and knob', () => {
		fc.assert(
			fc.property(fc.anything(), fc.anything(), (a, k) => {
				const appearance = toggleAppearance(a);
				return (
					['glass', 'classic'].includes(appearance) && ['glass', 'solid'].includes(toggleKnob(k, appearance))
				);
			}),
			{ seed: FUZZ_SEED, numRuns: 500 }
		);
	});
});
