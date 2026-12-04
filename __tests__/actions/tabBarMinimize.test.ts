import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	minimizeStep,
	scrollRunAt,
	MINIMIZE_SCROLL_THRESHOLD,
	MINIMIZE_TOP_ZONE,
	type ScrollRun,
	type TabBarMinimizeBehavior
} from '../../src/lib/actions/tabBarMinimize';

const FUZZ_SEED = 20261203;

/** Feeds positions in order and returns the minimised state after each. */
function run(behavior: TabBarMinimizeBehavior, start: number, ys: number[]): boolean[] {
	let minimized = false;
	let r: ScrollRun = scrollRunAt(start);
	return ys.map((y) => {
		const step = minimizeStep(behavior, minimized, r, y);
		minimized = step.minimized;
		r = step.run;
		return minimized;
	});
}

describe('minimizeStep', () => {
	it('has a 24px threshold and an 8px top zone', () => {
		expect(MINIMIZE_SCROLL_THRESHOLD).toBe(24);
		expect(MINIMIZE_TOP_ZONE).toBe(8);
	});

	it('minimises on a 24px run down under onScrollDown', () => {
		expect(run('onScrollDown', 0, [10, 23, 24])).toEqual([false, false, true]);
	});

	it('expands on a 24px run up under onScrollDown', () => {
		expect(run('onScrollDown', 100, [200, 190, 177, 176])).toEqual([true, true, true, false]);
	});

	it('minimises on a run up and expands on a run down under onScrollUp', () => {
		// Up 24 from 300 minimises; down 23 from the turn at 276 does not expand; 24 does.
		expect(run('onScrollUp', 300, [276, 299, 300])).toEqual([true, true, false]);
		expect(run('onScrollUp', 300, [277])).toEqual([false]);
	});

	it('ignores jitter shorter than the threshold (hysteresis)', () => {
		expect(run('onScrollDown', 100, [120, 110, 125, 112, 130])).toEqual([
			false,
			false,
			false,
			false,
			false
		]);
	});

	it('measures a run from the last turn, not from where scrolling started', () => {
		// Down 50 minimises; up 20 is not enough; down again from the turn at 130.
		expect(run('onScrollDown', 100, [150, 130, 106])).toEqual([true, true, false]);
	});

	it('keeps the run anchor while the direction holds', () => {
		const a = minimizeStep('onScrollDown', false, scrollRunAt(100), 110);
		expect(a.run).toEqual({ anchor: 100, last: 110 });
		const b = minimizeStep('onScrollDown', a.minimized, a.run, 120);
		expect(b.run).toEqual({ anchor: 100, last: 120 });
	});

	it('moves the anchor to the turning point when the direction flips', () => {
		expect(minimizeStep('onScrollDown', false, { anchor: 100, last: 140 }, 130).run).toEqual({
			anchor: 140,
			last: 130
		});
		expect(minimizeStep('onScrollDown', false, { anchor: 140, last: 100 }, 110).run).toEqual({
			anchor: 100,
			last: 110
		});
	});

	it('does not treat a still position as a turn', () => {
		expect(minimizeStep('onScrollDown', false, { anchor: 100, last: 140 }, 140).run).toEqual({
			anchor: 100,
			last: 140
		});
		expect(minimizeStep('onScrollDown', false, { anchor: 140, last: 100 }, 100).run).toEqual({
			anchor: 140,
			last: 100
		});
	});

	it('is always expanded within 8px of the top', () => {
		expect(minimizeStep('onScrollDown', true, scrollRunAt(400), 8).minimized).toBe(false);
		expect(minimizeStep('onScrollUp', true, scrollRunAt(400), 0).minimized).toBe(false);
		expect(minimizeStep('onScrollDown', true, scrollRunAt(9), 9).minimized).toBe(true);
	});

	it('is never minimised under never', () => {
		expect(run('never', 0, [100, 500, 1000])).toEqual([false, false, false]);
		expect(minimizeStep('never', true, scrollRunAt(0), 500).minimized).toBe(false);
		// Even a bar left minimised by an earlier behaviour expands on a small move.
		expect(minimizeStep('never', true, scrollRunAt(400), 405).minimized).toBe(false);
	});

	it('ignores a position that is not a finite number', () => {
		const r = { anchor: 100, last: 200 };
		expect(minimizeStep('onScrollDown', true, r, Number.NaN)).toEqual({ minimized: true, run: r });
		expect(minimizeStep('onScrollDown', false, r, Infinity)).toEqual({ minimized: false, run: r });
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const behaviors = fc.constantFrom<TabBarMinimizeBehavior>('never', 'onScrollDown', 'onScrollUp');
		const ys = fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 1, maxLength: 40 });

		it('changes state only after a whole run or at the top', () => {
			fc.assert(
				fc.property(behaviors, fc.integer({ min: 0, max: 5000 }), ys, (b, start, positions) => {
					let minimized = false;
					let r = scrollRunAt(start);
					for (const y of positions) {
						const step = minimizeStep(b, minimized, r, y);
						if (step.minimized !== minimized) {
							// No false positive: a change needs a full run, or the top zone.
							const travelled = Math.abs(y - step.run.anchor);
							const atTop = y <= MINIMIZE_TOP_ZONE;
							if (!(atTop || travelled >= MINIMIZE_SCROLL_THRESHOLD)) return false;
						}
						if (b === 'never' && step.minimized) return false;
						if (y <= MINIMIZE_TOP_ZONE && step.minimized) return false;
						minimized = step.minimized;
						r = step.run;
					}
					return true;
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always minimises after a long enough run in the minimising direction', () => {
			fc.assert(
				fc.property(
					fc.integer({ min: 100, max: 5000 }),
					fc.integer({ min: MINIMIZE_SCROLL_THRESHOLD, max: 2000 }),
					(start, distance) => {
						// No false negative: a full run the right way is never ignored.
						const down = minimizeStep('onScrollDown', false, scrollRunAt(start), start + distance);
						const up = minimizeStep('onScrollUp', false, scrollRunAt(start + distance), start);
						return down.minimized && up.minimized;
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});
