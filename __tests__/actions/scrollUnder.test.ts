import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { isScrolledUnder, watchScrollUnder } from '../../src/lib/actions/scrollUnder';

/**
 * The navigation bar shows its scroll edge effect only while content sits
 * under it. These are the decisions behind that, kept out of the component so
 * Stryker can mutate them.
 */

const FUZZ_SEED = 20261204;

/** A window stand-in: a scroll position and real event dispatch. */
function fakeWindow(scrollY = 0) {
	const target = new EventTarget() as EventTarget & { scrollY: number };
	target.scrollY = scrollY;
	const add = vi.spyOn(target, 'addEventListener');
	const remove = vi.spyOn(target, 'removeEventListener');
	const scrollTo = (y: number) => {
		target.scrollY = y;
		target.dispatchEvent(new Event('scroll'));
	};
	return { target, add, remove, scrollTo };
}

describe('isScrolledUnder', () => {
	it('is false at the top of the page', () => {
		expect(isScrolledUnder(0)).toBe(false);
	});

	it('is true once the page has moved by a single pixel', () => {
		expect(isScrolledUnder(1)).toBe(true);
	});

	it('is true for a fractional scroll, as zoomed pages report', () => {
		expect(isScrolledUnder(0.5)).toBe(true);
	});

	// Safari reports a negative position while the page rubber bands past the top.
	it('is false while the page overscrolls past the top', () => {
		expect(isScrolledUnder(-40)).toBe(false);
	});

	it('is false for a position that is not a number', () => {
		expect(isScrolledUnder(Number.NaN)).toBe(false);
	});

	describe(`fuzz (seed ${FUZZ_SEED})`, () => {
		it('never reports content under the bar at or above the top', () => {
			fc.assert(
				fc.property(fc.double({ max: 0, noNaN: true }), (y) => !isScrolledUnder(y)),
				{ seed: FUZZ_SEED }
			);
		});

		it('always reports content under the bar below the top', () => {
			fc.assert(
				fc.property(fc.double({ min: Number.MIN_VALUE, noNaN: true }), (y) => isScrolledUnder(y)),
				{ seed: FUZZ_SEED }
			);
		});
	});
});

describe('watchScrollUnder', () => {
	it('reports the starting state straight away', () => {
		const { target } = fakeWindow(120);
		const seen: boolean[] = [];
		watchScrollUnder(target, (under) => seen.push(under));
		expect(seen).toEqual([true]);
	});

	it('reports false straight away at the top', () => {
		const { target } = fakeWindow(0);
		const seen: boolean[] = [];
		watchScrollUnder(target, (under) => seen.push(under));
		expect(seen).toEqual([false]);
	});

	it('reports each change as the page scrolls', () => {
		const { target, scrollTo } = fakeWindow(0);
		const seen: boolean[] = [];
		watchScrollUnder(target, (under) => seen.push(under));
		scrollTo(30);
		scrollTo(0);
		expect(seen).toEqual([false, true, false]);
	});

	// A scroll event fires on every frame; the component should not re-render on each.
	it('stays quiet while the answer does not change', () => {
		const { target, scrollTo } = fakeWindow(0);
		const seen: boolean[] = [];
		watchScrollUnder(target, (under) => seen.push(under));
		scrollTo(10);
		scrollTo(20);
		scrollTo(400);
		expect(seen).toEqual([false, true]);
	});

	it('listens passively, so it never holds up scrolling', () => {
		const { target, add } = fakeWindow();
		watchScrollUnder(target, () => {});
		expect(add).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true });
	});

	it('stops listening when stopped', () => {
		const { target, add, remove, scrollTo } = fakeWindow(0);
		const seen: boolean[] = [];
		const stop = watchScrollUnder(target, (under) => seen.push(under));
		stop();
		scrollTo(50);
		expect(seen).toEqual([false]);
		expect(remove).toHaveBeenCalledWith('scroll', add.mock.calls[0]![1]);
	});
});
