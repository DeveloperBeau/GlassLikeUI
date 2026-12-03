import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	isSegmentSelectable,
	segmentKeyTarget,
	segmentTabStop,
	type SegmentState
} from '../../src/lib/actions/segmentedLogic';

const FUZZ_SEED = 20261203;

const abc: SegmentState[] = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
const bDisabled: SegmentState[] = [{ value: 'a' }, { value: 'b', disabled: true }, { value: 'c' }];

describe('isSegmentSelectable', () => {
	it('lets an enabled segment in an enabled control be chosen', () => {
		expect(isSegmentSelectable({ value: 'a' }, false)).toBe(true);
		expect(isSegmentSelectable({ value: 'a', disabled: false }, false)).toBe(true);
	});

	it('refuses a disabled segment', () => {
		expect(isSegmentSelectable({ value: 'a', disabled: true }, false)).toBe(false);
	});

	it('refuses every segment of a disabled control', () => {
		expect(isSegmentSelectable({ value: 'a' }, true)).toBe(false);
	});

	it('refuses a segment that does not exist', () => {
		expect(isSegmentSelectable(undefined, false)).toBe(false);
	});
});

describe('segmentTabStop', () => {
	it('puts the tab stop on the selected segment', () => {
		expect(segmentTabStop(abc, 'c', false)).toBe(2);
	});

	it('falls back to the first segment when nothing is selected', () => {
		expect(segmentTabStop(abc, undefined, false)).toBe(0);
		expect(segmentTabStop(abc, 'zzz', false)).toBe(0);
	});

	it('skips a disabled first segment when nothing is selected', () => {
		expect(segmentTabStop([{ value: 'a', disabled: true }, { value: 'b' }], undefined, false)).toBe(1);
	});

	it('moves off a selected segment that is disabled', () => {
		expect(segmentTabStop(bDisabled, 'b', false)).toBe(0);
	});

	it('takes the control out of the tab order when it is disabled', () => {
		expect(segmentTabStop(abc, 'a', true)).toBe(-1);
	});

	it('takes the control out of the tab order when every segment is disabled', () => {
		expect(segmentTabStop([{ value: 'a', disabled: true }], 'a', false)).toBe(-1);
	});

	it('has no tab stop with no segments', () => {
		expect(segmentTabStop([], 'a', false)).toBe(-1);
	});
});

describe('segmentKeyTarget', () => {
	it('moves to the next segment on ArrowRight and ArrowDown', () => {
		expect(segmentKeyTarget('ArrowRight', abc, 0, false, false)).toBe(1);
		expect(segmentKeyTarget('ArrowDown', abc, 0, false, false)).toBe(1);
	});

	it('moves to the previous segment on ArrowLeft and ArrowUp', () => {
		expect(segmentKeyTarget('ArrowLeft', abc, 2, false, false)).toBe(1);
		expect(segmentKeyTarget('ArrowUp', abc, 2, false, false)).toBe(1);
	});

	it('wraps at both ends', () => {
		expect(segmentKeyTarget('ArrowRight', abc, 2, false, false)).toBe(0);
		expect(segmentKeyTarget('ArrowLeft', abc, 0, false, false)).toBe(2);
	});

	it('skips a disabled segment', () => {
		expect(segmentKeyTarget('ArrowRight', bDisabled, 0, false, false)).toBe(2);
		expect(segmentKeyTarget('ArrowLeft', bDisabled, 2, false, false)).toBe(0);
	});

	it('swaps Left and Right in a right to left layout', () => {
		expect(segmentKeyTarget('ArrowLeft', abc, 0, false, true)).toBe(1);
		expect(segmentKeyTarget('ArrowRight', abc, 0, false, true)).toBe(2);
	});

	it('ignores Home and End, which a radio group does not take', () => {
		expect(segmentKeyTarget('Home', abc, 2, false, false)).toBeNull();
		expect(segmentKeyTarget('End', abc, 0, false, false)).toBeNull();
	});

	it('ignores keys that are not arrows', () => {
		expect(segmentKeyTarget('Enter', abc, 0, false, false)).toBeNull();
		expect(segmentKeyTarget(' ', abc, 0, false, false)).toBeNull();
	});

	it('does nothing in a disabled control', () => {
		expect(segmentKeyTarget('ArrowRight', abc, 0, true, false)).toBeNull();
	});

	it('starts from the first selectable segment when focus is on none of them', () => {
		expect(segmentKeyTarget('ArrowRight', bDisabled, 1, false, false)).toBe(0);
		expect(segmentKeyTarget('ArrowLeft', bDisabled, 1, false, false)).toBe(2);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const segments = fc.array(fc.record({ value: fc.string(), disabled: fc.boolean() }), { maxLength: 8 });
		const keys = fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'Tab', ' ');

		it('never lands on a segment that cannot be chosen (no false positive)', () => {
			fc.assert(
				fc.property(segments, keys, fc.integer({ min: -1, max: 9 }), fc.boolean(), fc.boolean(), (list, key, focused, off, rtl) => {
					const target = segmentKeyTarget(key, list, focused, off, rtl);
					return target === null || (list[target] !== undefined && !off && list[target]!.disabled !== true);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always answers an arrow while any segment can be chosen (no false negative)', () => {
			fc.assert(
				fc.property(segments, fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'), fc.nat(), fc.boolean(), (list, key, raw, rtl) => {
					const any = list.some((s) => !s.disabled);
					const focused = list.length ? raw % list.length : 0;
					const target = segmentKeyTarget(key, list, focused, false, rtl);
					return any ? target !== null : target === null;
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('puts the tab stop only on a segment that can be chosen', () => {
			fc.assert(
				fc.property(segments, fc.option(fc.string()), fc.boolean(), (list, value, off) => {
					const stop = segmentTabStop(list, value ?? undefined, off);
					const any = !off && list.some((s) => !s.disabled);
					return any ? list[stop] !== undefined && !list[stop]!.disabled : stop === -1;
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});
