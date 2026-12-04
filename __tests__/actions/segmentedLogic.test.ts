import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	isSegmentSelectable,
	segmentAtPoint,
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

describe('segmentAtPoint', () => {
	// Three 100px segments side by side, from 10 to 310.
	const spans = [
		{ left: 10, right: 110 },
		{ left: 110, right: 210 },
		{ left: 210, right: 310 }
	];

	it('finds the segment under the pointer', () => {
		expect(segmentAtPoint(60, spans, abc, false)).toBe(0);
		expect(segmentAtPoint(150, spans, abc, false)).toBe(1);
		expect(segmentAtPoint(309, spans, abc, false)).toBe(2);
	});

	it('takes the start edge of a segment as inside it, and the earlier one on a shared edge', () => {
		expect(segmentAtPoint(10, spans, abc, false)).toBe(0);
		expect(segmentAtPoint(110, spans, abc, false)).toBe(0);
		expect(segmentAtPoint(110.5, spans, abc, false)).toBe(1);
	});

	it('keeps to the nearest end segment once the pointer leaves the control', () => {
		expect(segmentAtPoint(-500, spans, abc, false)).toBe(0);
		expect(segmentAtPoint(9, spans, abc, false)).toBe(0);
		expect(segmentAtPoint(311, spans, abc, false)).toBe(2);
		expect(segmentAtPoint(5000, spans, abc, false)).toBe(2);
	});

	it('works in a right to left layout, where the first segment is on the right', () => {
		const rtl = [...spans].reverse();
		expect(segmentAtPoint(60, rtl, abc, false)).toBe(2);
		expect(segmentAtPoint(5000, rtl, abc, false)).toBe(0);
	});

	it('gives null over a disabled segment or in a disabled control', () => {
		expect(segmentAtPoint(150, spans, bDisabled, false)).toBeNull();
		expect(segmentAtPoint(60, spans, abc, true)).toBeNull();
	});

	it('gives null with no segments, or more spans than segments', () => {
		expect(segmentAtPoint(60, [], [], false)).toBeNull();
		expect(segmentAtPoint(60, [], abc, false)).toBeNull();
		expect(segmentAtPoint(250, spans, [{ value: 'a' }, { value: 'b' }], false)).toBeNull();
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const layout = fc
			.array(fc.record({ width: fc.integer({ min: 1, max: 200 }), disabled: fc.boolean() }), {
				minLength: 1,
				maxLength: 8
			})
			.map((parts) => {
				let left = 0;
				const spans = parts.map(({ width }) => {
					const span = { left, right: left + width };
					left += width;
					return span;
				});
				const segments = parts.map(({ disabled }, i) => ({ value: String(i), disabled }));
				return { spans, segments };
			});

		it('never picks a segment that cannot be chosen', () => {
			fc.assert(
				fc.property(layout, fc.double({ min: -1000, max: 3000, noNaN: true }), fc.boolean(), ({ spans, segments }, x, off) => {
					const index = segmentAtPoint(x, spans, segments, off);
					return index === null || isSegmentSelectable(segments[index], off);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always picks the selectable segment the pointer is strictly inside', () => {
			fc.assert(
				fc.property(layout, fc.nat(), fc.double({ min: 0.01, max: 0.99, noNaN: true }), ({ spans, segments }, raw, t) => {
					const i = raw % spans.length;
					const span = spans[i]!;
					const x = span.left + t * (span.right - span.left);
					const index = segmentAtPoint(x, spans, segments, false);
					return segments[i]!.disabled ? index === null : index === i;
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});
