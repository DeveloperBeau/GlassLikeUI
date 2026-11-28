import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { bodyDragIntent, BODY_DRAG_SLOP } from '../../src/lib/actions/sheetBodyDrag';
import * as actions from '../../src/lib/actions';

const FUZZ_SEED = 20261129;

describe('BODY_DRAG_SLOP', () => {
	it('is 8px: past a tap jitter, well short of a deliberate pull', () => {
		expect(BODY_DRAG_SLOP).toBe(8);
	});

	it('is exported from the actions barrel with the decision', () => {
		expect(actions.BODY_DRAG_SLOP).toBe(BODY_DRAG_SLOP);
		expect(actions.bodyDragIntent).toBe(bodyDragIntent);
	});
});

describe('bodyDragIntent', () => {
	describe('starts', () => {
		it.each([
			[0, 8],
			[0, 40],
			[5, 9],
			[-5, 9],
			[7.9, 8]
		])('a downward move (%s, %s) past the slop at the top', (dx, dy) => {
			expect(bodyDragIntent(dx, dy, 0)).toBe('start');
		});

		it('treats a negative scroll offset (iOS overscroll at the top) as the top', () => {
			expect(bodyDragIntent(0, 20, -12)).toBe('start');
		});

		it('defaults the slop to BODY_DRAG_SLOP', () => {
			expect(bodyDragIntent(0, BODY_DRAG_SLOP, 0)).toBe('start');
			expect(bodyDragIntent(0, BODY_DRAG_SLOP - 0.01, 0)).toBe('pending');
		});

		it('honours a custom slop', () => {
			expect(bodyDragIntent(0, 15, 0, 20)).toBe('pending');
			expect(bodyDragIntent(0, 20, 0, 20)).toBe('start');
			expect(bodyDragIntent(0, 1, 0, 0)).toBe('start');
		});
	});

	describe('waits', () => {
		it.each([
			[0, 0],
			[0, 7],
			[5, 5],
			[-7, 0],
			[0, -7]
		])('inside the slop (%s, %s), whatever the direction', (dx, dy) => {
			expect(bodyDragIntent(dx, dy, 0)).toBe('pending');
		});

		it('measures the slop as a distance, not per axis', () => {
			// 6 and 6 are each under 8, but together travel 8.49px.
			expect(bodyDragIntent(6, 6, 0)).toBe('reject');
		});
	});

	describe('rejects', () => {
		it('an upward move', () => {
			expect(bodyDragIntent(0, -20, 0)).toBe('reject');
		});

		it('a mostly horizontal move', () => {
			expect(bodyDragIntent(30, 10, 0)).toBe('reject');
			expect(bodyDragIntent(-30, 10, 0)).toBe('reject');
		});

		it('an exact diagonal, which is not mostly vertical', () => {
			expect(bodyDragIntent(20, 20, 0)).toBe('reject');
			expect(bodyDragIntent(-20, 20, 0)).toBe('reject');
		});

		it('a body that is scrolled down, even before the slop', () => {
			expect(bodyDragIntent(0, 40, 1)).toBe('reject');
			expect(bodyDragIntent(0, 0, 0.5)).toBe('reject');
		});

		it.each([
			[NaN, 20, 0, 8],
			[0, NaN, 0, 8],
			[0, 20, NaN, 8],
			[0, 20, 0, NaN],
			[0, Infinity, 0, 8],
			[-Infinity, 20, 0, 8],
			[0, 20, Infinity, 8],
			[0, 20, 0, Infinity]
		])('non-finite input (%s, %s, %s, %s)', (dx, dy, top, slop) => {
			expect(bodyDragIntent(dx, dy, top, slop)).toBe('reject');
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const coord = fc.double({ min: -500, max: 500, noNaN: true });
		const slop = fc.double({ min: 0, max: 30, noNaN: true });

		it('always starts a downward, mostly vertical move past the slop at the top', () => {
			fc.assert(
				fc.property(slop, fc.double({ min: -0.99, max: 0.99, noNaN: true }), fc.double({ min: 0, max: 400, noNaN: true }), fc.double({ min: -50, max: 0, noNaN: true }), (s, lean, extra, top) => {
					const dy = s + 1 + extra;
					const dx = dy * lean;
					expect(bodyDragIntent(dx, dy, top, s)).toBe('start');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never starts an upward or level move', () => {
			fc.assert(
				fc.property(coord, fc.double({ min: -500, max: 0, noNaN: true }), slop, (dx, dy, s) => {
					expect(bodyDragIntent(dx, dy, 0, s)).not.toBe('start');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never starts a move at least as horizontal as it is vertical', () => {
			fc.assert(
				fc.property(coord, coord, slop, (a, b, s) => {
					const dx = Math.max(Math.abs(a), Math.abs(b)) * (a < 0 ? -1 : 1);
					const dy = Math.min(Math.abs(a), Math.abs(b)) * (b < 0 ? -1 : 1);
					expect(bodyDragIntent(dx, dy, 0, s)).not.toBe('start');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never decides inside the slop, only waits', () => {
			fc.assert(
				fc.property(coord, coord, fc.double({ min: 0.001, max: 1, noNaN: true }), (dx, dy, k) => {
					const s = Math.hypot(dx, dy) / k + 1;
					expect(bodyDragIntent(dx, dy, 0, s)).toBe('pending');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never starts once the body is scrolled down', () => {
			fc.assert(
				fc.property(coord, coord, fc.double({ min: Number.MIN_VALUE, max: 5000, noNaN: true }), slop, (dx, dy, top, s) => {
					expect(bodyDragIntent(dx, dy, top, s)).toBe('reject');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('only ever answers pending, start or reject', () => {
			fc.assert(
				fc.property(fc.double(), fc.double(), fc.double(), fc.double(), (dx, dy, top, s) => {
					expect(['pending', 'start', 'reject']).toContain(bodyDragIntent(dx, dy, top, s));
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});
