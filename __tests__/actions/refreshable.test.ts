import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import {
	refreshable,
	resistPull,
	refreshPhase,
	shouldTriggerRefresh,
	DEFAULT_REFRESH_THRESHOLD,
	DEFAULT_REFRESH_RESISTANCE,
	MAX_PULL_DISTANCE,
	canPullFrom,
	pullAxis,
	PULL_DEAD_ZONE,
	type RefreshPhase
} from '../../src/lib/actions/refreshable';

const FUZZ_SEED = 20261130;

function makeNode(scrollTop = 0): HTMLElement {
	const el = document.createElement('div');
	document.body.appendChild(el);
	Object.defineProperty(el, 'scrollTop', { value: scrollTop, writable: true });
	(el as unknown as { setPointerCapture: (id: number) => void }).setPointerCapture = vi.fn();
	(el as unknown as { releasePointerCapture: (id: number) => void }).releasePointerCapture =
		vi.fn();
	return el;
}

function firePointerEvent(target: HTMLElement, type: string, init: PointerEventInit) {
	const ev = new Event(type, { bubbles: true, cancelable: true }) as unknown as PointerEvent;
	Object.assign(ev, { pointerId: 1, button: 0, clientX: 0, clientY: 0, ...init });
	target.dispatchEvent(ev as unknown as Event);
}


/**
 * Records listener registration so teardown can be checked. A leaked listener
 * has no other observable symptom: the remaining handlers all guard on the
 * pointer id, so a stray one is silent -- and still retains the node.
 */
function trackListeners(el: HTMLElement) {
	const added: string[] = [];
	const removed: string[] = [];
	const origAdd = el.addEventListener.bind(el);
	const origRemove = el.removeEventListener.bind(el);
	el.addEventListener = (type: string, fn: never, opts?: never) => {
		added.push(type);
		origAdd(type, fn, opts);
	};
	el.removeEventListener = (type: string, fn: never, opts?: never) => {
		removed.push(type);
		origRemove(type, fn, opts);
	};
	return {
		added,
		removed,
		leaked: () => added.filter((t) => !removed.includes(t))
	};
}

const pullOf = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--refresh-pull') || '0');
const phaseOf = (el: HTMLElement) => el.getAttribute('data-refresh-phase');

describe('refresh defaults', () => {
	it('triggers at 64px of travel', () => {
		expect(DEFAULT_REFRESH_THRESHOLD).toBe(64);
	});

	it('halves the pointer travel', () => {
		expect(DEFAULT_REFRESH_RESISTANCE).toBe(0.5);
	});

	it('caps the pull well past the threshold', () => {
		expect(MAX_PULL_DISTANCE).toBeGreaterThan(DEFAULT_REFRESH_THRESHOLD);
	});

	it('damps rather than amplifies the pull', () => {
		expect(DEFAULT_REFRESH_RESISTANCE).toBeGreaterThan(0);
		expect(DEFAULT_REFRESH_RESISTANCE).toBeLessThanOrEqual(1);
	});
});

describe('resistPull', () => {
	it('halves a downward drag by default', () => {
		expect(resistPull(100)).toBe(50);
	});

	it('honours a custom resistance', () => {
		expect(resistPull(100, 0.25)).toBe(25);
	});

	// Pulling up is scrolling, not refreshing.
	it('ignores an upward drag', () => {
		expect(resistPull(-100)).toBe(0);
	});

	it('is zero at rest', () => {
		expect(resistPull(0)).toBe(0);
	});

	it('caps a very long pull', () => {
		expect(resistPull(100000)).toBe(MAX_PULL_DISTANCE);
	});

	it('returns zero for NaN', () => {
		expect(resistPull(Number.NaN)).toBe(0);
	});

	it('caps rather than returning Infinity', () => {
		expect(resistPull(Infinity)).toBe(MAX_PULL_DISTANCE);
	});

	it('treats a non-finite resistance as the default', () => {
		expect(resistPull(100, Number.NaN)).toBe(50);
	});

	// A negative or zero resistance would freeze or invert the indicator.
	it('treats a non-positive resistance as the default', () => {
		expect(resistPull(100, 0)).toBe(50);
		expect(resistPull(100, -2)).toBe(50);
	});

	describe('pullAxis', () => {
		it('waits while the pointer has not moved', () => {
			expect(pullAxis(0, 0)).toBeNull();
		});

		it('waits until the pointer has moved PULL_DEAD_ZONE in all, so a jitter decides nothing', () => {
			expect(PULL_DEAD_ZONE).toBe(10);
			expect(pullAxis(1, 1)).toBeNull();
			expect(pullAxis(2, 1)).toBeNull();
			expect(pullAxis(-6, 7)).toBeNull();
			expect(pullAxis(0, 9.9)).toBeNull();
			expect(pullAxis(0, -9)).toBeNull();
			expect(pullAxis(6, 8)).toBe('pull');
			expect(pullAxis(8, 6)).toBe('pass');
		});

		it('pulls when the first move is mostly down', () => {
			expect(pullAxis(0, 10)).toBe('pull');
			expect(pullAxis(3, 10)).toBe('pull');
			expect(pullAxis(-3, 10)).toBe('pull');
		});

		it('counts a coordinate that is not a number as unmoved', () => {
			expect(pullAxis(Number.NaN, 10)).toBe('pull');
			expect(pullAxis(10, Number.NaN)).toBe('pass');
			expect(pullAxis(Number.NaN, Number.NaN)).toBeNull();
		});

		it('passes a sideways, diagonal or upward first move to the browser', () => {
			expect(pullAxis(10, 10)).toBe('pass');
			expect(pullAxis(-20, 10)).toBe('pass');
			expect(pullAxis(20, 0)).toBe('pass');
			expect(pullAxis(0, -10)).toBe('pass');
		});
	});

	describe('canPullFrom', () => {
		const scroller = (props: Record<string, number>, overflowX = 'visible') => {
			const el = document.createElement('div');
			for (const [k, v] of Object.entries(props)) Object.defineProperty(el, k, { value: v });
			el.style.overflowX = overflowX;
			return el;
		};

		it('allows a pull from the node at its top, or from plain content in it', () => {
			const node = makeNode();
			const child = document.createElement('p');
			node.append(child);
			expect(canPullFrom(node, node)).toBe(true);
			expect(canPullFrom(child, node)).toBe(true);
			expect(canPullFrom(null, node)).toBe(true);
		});

		it('refuses once the node is scrolled down', () => {
			const node = makeNode(10);
			expect(canPullFrom(node, node)).toBe(false);
		});

		it('refuses from inside a scroller that is scrolled down', () => {
			const node = makeNode();
			const inner = scroller({ scrollTop: 1 });
			const leaf = document.createElement('p');
			inner.append(leaf);
			node.append(inner);
			expect(canPullFrom(leaf, node)).toBe(false);
		});

		it('allows a pull from inside a sideways scroller, such as a carousel: the first move decides', () => {
			const node = makeNode();
			const carousel = scroller({ scrollWidth: 800, clientWidth: 300, scrollLeft: 200 }, 'auto');
			node.append(carousel);
			expect(canPullFrom(carousel, node)).toBe(true);
		});

		it('does not look past the node', () => {
			const outer = scroller({ scrollTop: 40 });
			const node = makeNode();
			outer.append(node);
			expect(canPullFrom(node, node)).toBe(true);
		});
	});

	describe('pointer pulls around other scrollers', () => {
		it('ignores a press inside a scroller that is scrolled down', () => {
			const node = makeNode();
			const inner = document.createElement('div');
			Object.defineProperty(inner, 'scrollTop', { value: 30 });
			node.append(inner);
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(inner, 'pointerdown', { clientY: 0 });
			firePointerEvent(inner, 'pointermove', { clientY: 300 });
			expect(pullOf(node)).toBe(0);
			handle.destroy();
		});

		it('measures the first move from where the press started', () => {
			const node = makeNode();
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(node, 'pointerdown', { clientX: 200, clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientX: 200, clientY: 160 });
			expect(pullOf(node)).toBeGreaterThan(0);
			handle.destroy();
			const up = makeNode();
			const other = refreshable(up, { onRefresh: vi.fn() });
			firePointerEvent(up, 'pointerdown', { clientX: 200, clientY: 100 });
			// An upward first move leaves the drag to the scroller, even if it comes back down.
			firePointerEvent(up, 'pointermove', { clientX: 200, clientY: 90 });
			firePointerEvent(up, 'pointermove', { clientX: 200, clientY: 300 });
			expect(pullOf(up)).toBe(0);
			other.destroy();
		});

		it('stops claiming the drag once it is pulled back to where it started', () => {
			const node = makeNode();
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 200 });
			const back = new Event('pointermove', { bubbles: true, cancelable: true });
			Object.assign(back, { pointerId: 1, clientX: 0, clientY: 100 });
			node.dispatchEvent(back);
			expect(back.defaultPrevented).toBe(false);
			handle.destroy();
		});

		it('does not let a pixel of jitter decide a mouse drag', () => {
			const node = makeNode();
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(node, 'pointerdown', { clientX: 200, clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientX: 202, clientY: 101 });
			firePointerEvent(node, 'pointermove', { clientX: 202, clientY: 300 });
			expect(pullOf(node)).toBeGreaterThan(0);
			handle.destroy();
		});

		it('drops a drag whose first move is sideways', () => {
			const node = makeNode();
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(node, 'pointerdown', { clientX: 200, clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientX: 150, clientY: 5 });
			firePointerEvent(node, 'pointermove', { clientX: 150, clientY: 300 });
			expect(pullOf(node)).toBe(0);
			handle.destroy();
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const dy = fc.double({ min: -10000, max: 10000, noNaN: true });

		// FALSE POSITIVE validation: never report travel the user did not make,
		// which would arm a refresh from an upward scroll.
		it('never returns a positive pull for a non-downward drag', () => {
			fc.assert(
				fc.property(fc.double({ min: -10000, max: 0, noNaN: true }), (d) => {
					expect(resistPull(d)).toBe(0);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		// FALSE NEGATIVE validation: any real downward drag must register.
		it('always returns a positive pull for a downward drag', () => {
			fc.assert(
				fc.property(fc.double({ min: 1, max: 10000, noNaN: true }), (d) => {
					expect(resistPull(d)).toBeGreaterThan(0);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('stays within 0 and the cap', () => {
			fc.assert(
				fc.property(dy, fc.double({ min: 0.01, max: 1, noNaN: true }), (d, r) => {
					const out = resistPull(d, r);
					expect(out).toBeGreaterThanOrEqual(0);
					expect(out).toBeLessThanOrEqual(MAX_PULL_DISTANCE);
					expect(Number.isFinite(out)).toBe(true);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never travels further than the pointer did', () => {
			fc.assert(
				fc.property(dy, fc.double({ min: 0.01, max: 1, noNaN: true }), (d, r) => {
					expect(resistPull(d, r)).toBeLessThanOrEqual(Math.max(0, d) + 1e-9);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('is monotonic in the drag distance', () => {
			fc.assert(
				fc.property(
					fc.double({ min: 0, max: 5000, noNaN: true }),
					fc.double({ min: 0, max: 5000, noNaN: true }),
					(a, b) => {
						const [lo, hi] = a <= b ? [a, b] : [b, a];
						expect(resistPull(lo)).toBeLessThanOrEqual(resistPull(hi) + 1e-9);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('shouldTriggerRefresh', () => {
	it('triggers exactly at the threshold', () => {
		expect(shouldTriggerRefresh(64, 64)).toBe(true);
	});

	it('triggers past the threshold', () => {
		expect(shouldTriggerRefresh(100, 64)).toBe(true);
	});

	it('does not trigger short of the threshold', () => {
		expect(shouldTriggerRefresh(63.9, 64)).toBe(false);
	});

	it('does not trigger at rest', () => {
		expect(shouldTriggerRefresh(0, 64)).toBe(false);
	});

	// A zero threshold would fire a network request on every touch.
	it('does not trigger against a zero threshold', () => {
		expect(shouldTriggerRefresh(0, 0)).toBe(false);
		expect(shouldTriggerRefresh(10, 0)).toBe(false);
	});

	it('does not trigger against a negative threshold', () => {
		expect(shouldTriggerRefresh(10, -5)).toBe(false);
	});

	it('does not trigger on NaN', () => {
		expect(shouldTriggerRefresh(Number.NaN, 64)).toBe(false);
		expect(shouldTriggerRefresh(100, Number.NaN)).toBe(false);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// FALSE POSITIVE validation: refresh usually means a network call, so it
		// must be impossible below the threshold.
		it('never triggers below the threshold', () => {
			fc.assert(
				fc.property(
					fc.double({ min: 0, max: 1000, noNaN: true }),
					fc.double({ min: 1, max: 1000, noNaN: true }),
					(d, t) => {
						if (d < t) expect(shouldTriggerRefresh(d, t)).toBe(false);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 2000 }
			);
		});

		// FALSE NEGATIVE validation: a completed pull must always be honoured.
		it('always triggers at or above a positive threshold', () => {
			fc.assert(
				fc.property(
					fc.double({ min: 1, max: 1000, noNaN: true }),
					fc.double({ min: 0, max: 1000, noNaN: true }),
					(t, extra) => {
						expect(shouldTriggerRefresh(t + extra, t)).toBe(true);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 2000 }
			);
		});

		it('returns a boolean for any input', () => {
			fc.assert(
				fc.property(
					fc.double({ noDefaultInfinity: false }),
					fc.double({ noDefaultInfinity: false }),
					(d, t) => {
						expect(typeof shouldTriggerRefresh(d, t)).toBe('boolean');
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('refreshPhase', () => {
	it('is idle at rest', () => {
		expect(refreshPhase(0, 64, false)).toBe('idle');
	});

	it('is pulling part way', () => {
		expect(refreshPhase(30, 64, false)).toBe('pulling');
	});

	it('is ready at the threshold', () => {
		expect(refreshPhase(64, 64, false)).toBe('ready');
	});

	it('is ready past the threshold', () => {
		expect(refreshPhase(120, 64, false)).toBe('ready');
	});

	// The in-flight state outranks the gesture: releasing must not read as idle
	// while the request is still running.
	it('is refreshing whatever the distance', () => {
		expect(refreshPhase(0, 64, true)).toBe('refreshing');
		expect(refreshPhase(200, 64, true)).toBe('refreshing');
	});

	it('is idle for a negative distance', () => {
		expect(refreshPhase(-50, 64, false)).toBe('idle');
	});

	it('is idle for NaN', () => {
		expect(refreshPhase(Number.NaN, 64, false)).toBe('idle');
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const dist = fc.double({ min: -500, max: 500, noNaN: true });
		const thr = fc.double({ min: 1, max: 300, noNaN: true });

		// FALSE NEGATIVE validation: the indicator always has a phase to render.
		it('always returns a known phase', () => {
			fc.assert(
				fc.property(dist, thr, fc.boolean(), (d, t, r) => {
					expect(['idle', 'pulling', 'ready', 'refreshing']).toContain(refreshPhase(d, t, r));
				}),
				{ seed: FUZZ_SEED, numRuns: 2000 }
			);
		});

		// FALSE POSITIVE validation: 'ready' promises the user a refresh on
		// release, so it must never appear below the threshold.
		it('never reports ready below the threshold', () => {
			fc.assert(
				fc.property(dist, thr, (d, t) => {
					if (refreshPhase(d, t, false) === 'ready') {
						expect(shouldTriggerRefresh(d, t)).toBe(true);
					}
				}),
				{ seed: FUZZ_SEED, numRuns: 2000 }
			);
		});

		it('agrees with shouldTriggerRefresh in both directions', () => {
			fc.assert(
				fc.property(dist, thr, (d, t) => {
					expect(refreshPhase(d, t, false) === 'ready').toBe(shouldTriggerRefresh(d, t));
				}),
				{ seed: FUZZ_SEED, numRuns: 2000 }
			);
		});

		it('always reports refreshing while a refresh is in flight', () => {
			fc.assert(
				fc.property(dist, thr, (d, t) => {
					expect(refreshPhase(d, t, true)).toBe('refreshing');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('refreshable action', () => {
	let node: HTMLElement;

	beforeEach(() => {
		node = makeNode(0);
	});

	it('returns update and destroy lifecycle hooks', () => {
		const handle = refreshable(node, { onRefresh: vi.fn() });

		expect(typeof handle.update).toBe('function');
		expect(typeof handle.destroy).toBe('function');
		handle.destroy();
	});

	it('starts idle with no pull', () => {
		const handle = refreshable(node, { onRefresh: vi.fn() });

		expect(phaseOf(node)).toBe('idle');
		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	it('tracks a downward pull at the resisted rate', () => {
		const handle = refreshable(node, { onRefresh: vi.fn() });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 160 });

		expect(pullOf(node)).toBe(30);
		expect(phaseOf(node)).toBe('pulling');
		handle.destroy();
	});

	it('reports ready once the threshold is crossed', () => {
		const handle = refreshable(node, { onRefresh: vi.fn() });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 300 });

		expect(phaseOf(node)).toBe('ready');
		handle.destroy();
	});

	it('calls onRefresh when released past the threshold', async () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 300 });
		firePointerEvent(node, 'pointerup', { clientY: 300 });

		expect(onRefresh).toHaveBeenCalledTimes(1);
		handle.destroy();
	});

	it('does not call onRefresh when released short of the threshold', () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 140 });
		firePointerEvent(node, 'pointerup', { clientY: 140 });

		expect(onRefresh).not.toHaveBeenCalled();
		expect(phaseOf(node)).toBe('idle');
		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	// Pull-to-refresh belongs to the top of the list; mid-scroll it would fight
	// the scroller.
	it('ignores a pull when the container is scrolled', () => {
		const scrolled = makeNode(120);
		const onRefresh = vi.fn();
		const handle = refreshable(scrolled, { onRefresh });

		firePointerEvent(scrolled, 'pointerdown', { clientY: 100 });
		firePointerEvent(scrolled, 'pointermove', { clientY: 300 });
		firePointerEvent(scrolled, 'pointerup', { clientY: 300 });

		expect(onRefresh).not.toHaveBeenCalled();
		expect(pullOf(scrolled)).toBe(0);
		handle.destroy();
	});

	it('ignores an upward drag', () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh });

		firePointerEvent(node, 'pointerdown', { clientY: 300 });
		firePointerEvent(node, 'pointermove', { clientY: 100 });
		firePointerEvent(node, 'pointerup', { clientY: 100 });

		expect(onRefresh).not.toHaveBeenCalled();
		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	it('does nothing when disabled', () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh, disabled: true });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 300 });
		firePointerEvent(node, 'pointerup', { clientY: 300 });

		expect(onRefresh).not.toHaveBeenCalled();
		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	it('honours a custom threshold', () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh, threshold: 10 });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 130 });
		firePointerEvent(node, 'pointerup', { clientY: 130 });

		expect(onRefresh).toHaveBeenCalledTimes(1);
		handle.destroy();
	});

	it('resets to idle when the gesture is cancelled', () => {
		const onRefresh = vi.fn();
		const handle = refreshable(node, { onRefresh });

		firePointerEvent(node, 'pointerdown', { clientY: 100 });
		firePointerEvent(node, 'pointermove', { clientY: 300 });
		firePointerEvent(node, 'pointercancel', { clientY: 300 });

		expect(onRefresh).not.toHaveBeenCalled();
		expect(phaseOf(node)).toBe('idle');
		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	it('ignores a second pointer mid-gesture', () => {
		const handle = refreshable(node, { onRefresh: vi.fn() });

		firePointerEvent(node, 'pointerdown', { clientY: 100, pointerId: 1 });
		firePointerEvent(node, 'pointermove', { clientY: 300, pointerId: 2 });

		expect(pullOf(node)).toBe(0);
		handle.destroy();
	});

	describe('the in-flight refresh', () => {
		it('stays in the refreshing phase until the promise settles', async () => {
			let release!: () => void;
			const pending = new Promise<void>((r) => (release = r));
			const handle = refreshable(node, { onRefresh: () => pending });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(phaseOf(node)).toBe('refreshing');

			release();
			await pending;
			await Promise.resolve();

			expect(phaseOf(node)).toBe('idle');
			expect(pullOf(node)).toBe(0);
			handle.destroy();
		});

		// A failed refresh must not strand the spinner on screen forever.
		it('returns to idle when the refresh rejects', async () => {
			const handle = refreshable(node, {
				onRefresh: () => Promise.reject(new Error('network down'))
			});

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			await vi.waitFor(() => expect(phaseOf(node)).toBe('idle'));
			handle.destroy();
		});

		// A handler that throws before returning a promise must not strand the
		// indicator either.
		it('returns to idle when the handler throws synchronously', () => {
			const handle = refreshable(node, {
				onRefresh: () => {
					throw new Error('boom');
				}
			});

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			expect(() => firePointerEvent(node, 'pointerup', { clientY: 300 })).not.toThrow();

			expect(phaseOf(node)).toBe('idle');
			expect(pullOf(node)).toBe(0);
			handle.destroy();
		});

		it('allows a retry after the handler throws', () => {
			const onRefresh = vi.fn(() => {
				throw new Error('boom');
			});
			const handle = refreshable(node, { onRefresh });

			for (let i = 0; i < 2; i++) {
				firePointerEvent(node, 'pointerdown', { clientY: 100 });
				firePointerEvent(node, 'pointermove', { clientY: 300 });
				firePointerEvent(node, 'pointerup', { clientY: 300 });
			}

			expect(onRefresh).toHaveBeenCalledTimes(2);
			handle.destroy();
		});

		it('returns to idle after a synchronous handler', () => {
			const handle = refreshable(node, { onRefresh: () => {} });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(phaseOf(node)).toBe('idle');
			handle.destroy();
		});

		// Two overlapping requests would race and can double-charge an API.
		it('refuses to start a second refresh while one is in flight', async () => {
			let release!: () => void;
			const pending = new Promise<void>((r) => (release = r));
			const onRefresh = vi.fn(() => pending);
			const handle = refreshable(node, { onRefresh });

			for (let i = 0; i < 3; i++) {
				firePointerEvent(node, 'pointerdown', { clientY: 100 });
				firePointerEvent(node, 'pointermove', { clientY: 300 });
				firePointerEvent(node, 'pointerup', { clientY: 300 });
			}

			expect(onRefresh).toHaveBeenCalledTimes(1);

			release();
			await pending;
			await Promise.resolve();
			handle.destroy();
		});

		it('does not track a pull while refreshing', async () => {
			let release!: () => void;
			const pending = new Promise<void>((r) => (release = r));
			const handle = refreshable(node, { onRefresh: () => pending });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 400 });

			expect(phaseOf(node)).toBe('refreshing');

			release();
			await pending;
			await Promise.resolve();
			handle.destroy();
		});

		it('allows another refresh once the first has settled', async () => {
			const onRefresh = vi.fn(() => Promise.resolve());
			const handle = refreshable(node, { onRefresh });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });
			await vi.waitFor(() => expect(phaseOf(node)).toBe('idle'));

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(onRefresh).toHaveBeenCalledTimes(2);
			handle.destroy();
		});

		// The node may be torn down while the request is still running.
		it('does not touch the node after destroy', async () => {
			let release!: () => void;
			const pending = new Promise<void>((r) => (release = r));
			const handle = refreshable(node, { onRefresh: () => pending });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });
			handle.destroy();

			release();
			await pending;
			await Promise.resolve();

			expect(node.getAttribute('data-refresh-phase')).toBeNull();
			expect(node.style.getPropertyValue('--refresh-pull')).toBe('');
		});
	});

	describe('phase reporting', () => {
		it('reports each phase transition to the caller', () => {
			const onPhaseChange = vi.fn();
			const handle = refreshable(node, { onRefresh: () => {}, onPhaseChange });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 140 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(onPhaseChange.mock.calls.map((c) => c[0])).toEqual([
				'pulling',
				'ready',
				'refreshing',
				'idle'
			]);
			handle.destroy();
		});

		// Every pointermove would otherwise re-report the same phase.
		it('does not report the same phase twice in a row', () => {
			const onPhaseChange = vi.fn();
			const handle = refreshable(node, { onRefresh: () => {}, onPhaseChange });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			for (const y of [110, 120, 130, 140]) {
				firePointerEvent(node, 'pointermove', { clientY: y });
			}

			expect(onPhaseChange.mock.calls.map((c) => c[0])).toEqual(['pulling']);
			handle.destroy();
		});
	});

	describe('lifecycle', () => {
		it('removes every listener it added', () => {
			const tracked = trackListeners(node);
			const handle = refreshable(node, { onRefresh: vi.fn() });
			expect(tracked.added).toEqual([
				'pointerdown',
				'touchstart',
				'touchend',
				'touchcancel',
				'pointermove',
				'pointerup',
				'pointercancel'
			]);

			handle.destroy();

			expect(tracked.leaked()).toEqual([]);
			// The active touchmove listener, added only while a pull can start,
			// is taken off as well, in case a touch was under way.
			expect(tracked.removed.slice().sort()).toEqual([...tracked.added, 'touchmove'].sort());
		});

		it('removes its phase attribute on destroy', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });
			expect(node.getAttribute('data-refresh-phase')).toBe('idle');

			handle.destroy();

			expect(node.getAttribute('data-refresh-phase')).toBeNull();
			expect(node.getAttributeNames().filter((n) => n.startsWith('data-'))).toEqual([]);
		});

		// Without this the browser scrolls while the indicator is being pulled.
		it('claims the gesture from the scroller once pulling', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			const move = new Event('pointermove', { bubbles: true, cancelable: true });
			Object.assign(move, { pointerId: 1, clientY: 200 });
			node.dispatchEvent(move);

			expect(move.defaultPrevented).toBe(true);
			handle.destroy();
		});

		it('leaves an upward drag to the scroller', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });

			firePointerEvent(node, 'pointerdown', { clientY: 300 });
			const move = new Event('pointermove', { bubbles: true, cancelable: true });
			Object.assign(move, { pointerId: 1, clientY: 100 });
			node.dispatchEvent(move);

			expect(move.defaultPrevented).toBe(false);
			handle.destroy();
		});

		describe('touch', () => {
			/** A touch event with one finger at `y`. jsdom has no TouchEvent, so a plain event carries the touches. */
			function touch(target: HTMLElement, type: string, y: number | null, cancelable = true, x = 0) {
				const ev = new Event(type, { bubbles: true, cancelable });
				Object.assign(ev, { touches: y === null ? [] : [{ clientX: x, clientY: y }] });
				target.dispatchEvent(ev);
				return ev;
			}

			// The browser pans a touch whose first move it is not stopped from
			// taking, and then sends pointercancel, which ends the pull.
			it('keeps a finger pulling down at the top from becoming a pan', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				expect(touch(node, 'touchmove', 130).defaultPrevented).toBe(true);
				handle.destroy();
			});

			it('leaves a finger moving up at the top to the scroller', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 300);
				expect(touch(node, 'touchmove', 250).defaultPrevented).toBe(false);
				expect(touch(node, 'touchmove', 300).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('leaves the touch to the scroller once it is scrolled down', () => {
				const scrolled = makeNode(40);
				const handle = refreshable(scrolled, { onRefresh: vi.fn() });
				touch(scrolled, 'touchstart', 100);
				expect(touch(scrolled, 'touchmove', 200).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('leaves the touch alone while disabled or refreshing', async () => {
				const disabled = refreshable(node, { onRefresh: vi.fn(), disabled: true });
				touch(node, 'touchstart', 100);
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(false);
				disabled.destroy();

				let settle!: () => void;
				const handle = refreshable(node, { onRefresh: () => new Promise<void>((r) => (settle = r)) });
				firePointerEvent(node, 'pointerdown', { clientY: 0 });
				firePointerEvent(node, 'pointermove', { clientY: 400 });
				firePointerEvent(node, 'pointerup', { clientY: 400 });
				expect(phaseOf(node)).toBe('refreshing');
				touch(node, 'touchstart', 100);
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(false);
				settle();
				handle.destroy();
			});

			it('ignores a second finger and a move with no start', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(false);
				const two = new Event('touchstart', { bubbles: true, cancelable: true });
				Object.assign(two, { touches: [{ clientY: 100 }, { clientY: 120 }] });
				node.dispatchEvent(two);
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(false);
				// The gesture ends with the last finger, and the next one starts afresh.
				touch(node, 'touchend', null);
				expect(touch(node, 'touchmove', 300).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('keeps the start while a finger is still down, and forgets it once the last one lifts', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				// A touchend that leaves a finger on the screen keeps the gesture.
				touch(node, 'touchend', 120);
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(true);
				touch(node, 'touchend', null);
				expect(touch(node, 'touchmove', 300).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('listens for touchstart passively, since it never cancels it', () => {
				const el = makeNode();
				const spy = vi.spyOn(el, 'addEventListener');
				const handle = refreshable(el, { onRefresh: vi.fn() });
				expect(spy.mock.calls.find(([type]) => type === 'touchstart')?.[2]).toEqual({ passive: true });
				handle.destroy();
			});

			it('leaves a gesture whose first move is sideways to the browser, even if it drifts down later', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100, true, 200);
				expect(touch(node, 'touchmove', 105, true, 180).defaultPrevented).toBe(false);
				expect(touch(node, 'touchmove', 200, true, 180).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('keeps a gesture that started as a pull, even if it drifts sideways later', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100, true, 200);
				expect(touch(node, 'touchmove', 110, true, 202).defaultPrevented).toBe(true);
				expect(touch(node, 'touchmove', 115, true, 260).defaultPrevented).toBe(true);
				handle.destroy();
			});

			it('does not let a pixel of jitter decide the touch', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100, true, 200);
				expect(touch(node, 'touchmove', 101, true, 201).defaultPrevented).toBe(false);
				expect(touch(node, 'touchmove', 103, true, 202).defaultPrevented).toBe(false);
				expect(touch(node, 'touchmove', 140, true, 201).defaultPrevented).toBe(true);
				handle.destroy();
			});

			it('waits for a move that goes somewhere before deciding', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100, true, 200);
				expect(touch(node, 'touchmove', 100, true, 200).defaultPrevented).toBe(false);
				expect(touch(node, 'touchmove', 140, true, 200).defaultPrevented).toBe(true);
				handle.destroy();
			});

			it('leaves a touch on an inner scroller that is scrolled down to that scroller', () => {
				const inner = document.createElement('div');
				Object.defineProperty(inner, 'scrollTop', { value: 120 });
				node.append(inner);
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(inner, 'touchstart', 100);
				expect(touch(inner, 'touchmove', 200).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('only listens actively for moves while a pull can start, and stops when the finger lifts', () => {
				const el = makeNode();
				const inner = document.createElement('div');
				Object.defineProperty(inner, 'scrollTop', { value: 50 });
				el.append(inner);
				const added = vi.spyOn(el, 'addEventListener');
				const removed = vi.spyOn(el, 'removeEventListener');
				const handle = refreshable(el, { onRefresh: vi.fn() });
				const active = () => added.mock.calls.filter(([type, , o]) => type === 'touchmove' && (o as AddEventListenerOptions)?.passive === false).length;
				expect(active()).toBe(0);
				touch(inner, 'touchstart', 100);
				expect(active()).toBe(0);
				touch(inner, 'touchend', null);
				touch(el, 'touchstart', 100);
				expect(active()).toBe(1);
				removed.mockClear();
				touch(el, 'touchend', null);
				expect(removed.mock.calls.some(([type]) => type === 'touchmove')).toBe(true);
				handle.destroy();
			});

			it('drops the active listener when a touch that cannot pull starts without the last one ending', () => {
				const inner = document.createElement('div');
				Object.defineProperty(inner, 'scrollTop', { value: 50 });
				node.append(inner);
				const removed = vi.spyOn(node, 'removeEventListener');
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				removed.mockClear();
				touch(inner, 'touchstart', 100);
				expect(removed.mock.calls.some(([type]) => type === 'touchmove')).toBe(true);
				handle.destroy();
			});

			it('leaves a move alone once the action is disabled mid touch', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				handle.update({ onRefresh: vi.fn(), disabled: true });
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('ignores a move that carries no finger', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				expect(() => touch(node, 'touchmove', null)).not.toThrow();
				expect(touch(node, 'touchmove', 200).defaultPrevented).toBe(true);
				handle.destroy();
			});

			it('does not cancel a move the browser has already made uncancelable', () => {
				const handle = refreshable(node, { onRefresh: vi.fn() });
				touch(node, 'touchstart', 100);
				expect(touch(node, 'touchmove', 200, false).defaultPrevented).toBe(false);
				handle.destroy();
			});

			it('listens for moves actively once a pull can start, so it may cancel them, and stops on destroy', () => {
				const el = makeNode();
				const spy = vi.spyOn(el, 'addEventListener');
				const handle = refreshable(el, { onRefresh: vi.fn() });
				touch(el, 'touchstart', 100);
				const call = spy.mock.calls.find(([type]) => type === 'touchmove');
				expect(call?.[2]).toEqual({ passive: false });
				handle.destroy();
				touch(el, 'touchstart', 100);
				expect(touch(el, 'touchmove', 200).defaultPrevented).toBe(false);
			});
		});

		// Synthetic and legacy pointer events may carry no `button` at all; the
		// guard must treat that as the primary button, not reject the gesture.
		it('accepts a pointer event with no button property', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });

			const down = new Event('pointerdown', { bubbles: true, cancelable: true });
			Object.assign(down, { pointerId: 1, clientY: 0 });
			node.dispatchEvent(down);
			firePointerEvent(node, 'pointermove', { clientY: 60 });

			expect(pullOf(node)).toBe(30);
			handle.destroy();
		});

		it('ignores a non-primary button', () => {
			const onRefresh = vi.fn();
			const handle = refreshable(node, { onRefresh });

			firePointerEvent(node, 'pointerdown', { clientY: 100, button: 2 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(onRefresh).not.toHaveBeenCalled();
			expect(pullOf(node)).toBe(0);
			handle.destroy();
		});

		// The indicator parks at the threshold while the request runs, rather
		// than wherever the finger happened to stop.
		it('parks the indicator at the threshold while refreshing', async () => {
			let release!: () => void;
			const pending = new Promise<void>((r) => (release = r));
			const handle = refreshable(node, { onRefresh: () => pending, threshold: 40 });

			firePointerEvent(node, 'pointerdown', { clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientY: 400 });
			expect(pullOf(node)).toBe(150);

			firePointerEvent(node, 'pointerup', { clientY: 400 });

			expect(pullOf(node)).toBe(40);

			release();
			await pending;
			await Promise.resolve();
			handle.destroy();
		});

		it('uses the default threshold when none is given', () => {
			const onRefresh = vi.fn();
			const handle = refreshable(node, { onRefresh });

			// 126px of travel resists to 63px, one short of the 64px default.
			firePointerEvent(node, 'pointerdown', { clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientY: 126 });
			firePointerEvent(node, 'pointerup', { clientY: 126 });
			expect(onRefresh).not.toHaveBeenCalled();

			firePointerEvent(node, 'pointerdown', { clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientY: 128 });
			firePointerEvent(node, 'pointerup', { clientY: 128 });
			expect(onRefresh).toHaveBeenCalledTimes(1);
			handle.destroy();
		});

		it('honours a custom resistance', () => {
			const handle = refreshable(node, { onRefresh: vi.fn(), resistance: 0.25 });

			firePointerEvent(node, 'pointerdown', { clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientY: 100 });

			expect(pullOf(node)).toBe(25);
			handle.destroy();
		});

		it('ignores a pointermove with no preceding pointerdown', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });

			firePointerEvent(node, 'pointermove', { clientY: 400 });

			expect(pullOf(node)).toBe(0);
			expect(phaseOf(node)).toBe('idle');
			handle.destroy();
		});

		it('ignores a pointerup from a second finger', () => {
			const onRefresh = vi.fn();
			const handle = refreshable(node, { onRefresh });

			firePointerEvent(node, 'pointerdown', { clientY: 0, pointerId: 1 });
			firePointerEvent(node, 'pointermove', { clientY: 300, pointerId: 1 });
			firePointerEvent(node, 'pointerup', { clientY: 300, pointerId: 2 });

			expect(onRefresh).not.toHaveBeenCalled();
			expect(phaseOf(node)).toBe('ready');
			handle.destroy();
		});

		it('ignores a pointercancel from a second finger', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });

			firePointerEvent(node, 'pointerdown', { clientY: 0, pointerId: 1 });
			firePointerEvent(node, 'pointermove', { clientY: 300, pointerId: 1 });
			firePointerEvent(node, 'pointercancel', { clientY: 300, pointerId: 2 });

			// Still mid-pull, so the stray cancel must not collapse the indicator.
			expect(phaseOf(node)).toBe('ready');
			expect(pullOf(node)).toBe(150);
			handle.destroy();
		});

		// update() re-derives the phase, so a threshold change mid-pull is
		// reflected immediately rather than at the next pointer event.
		it('re-renders the phase when options change mid-pull', () => {
			const handle = refreshable(node, { onRefresh: vi.fn(), threshold: 200 });

			firePointerEvent(node, 'pointerdown', { clientY: 0 });
			firePointerEvent(node, 'pointermove', { clientY: 100 });
			expect(phaseOf(node)).toBe('pulling');

			handle.update({ onRefresh: vi.fn(), threshold: 10 });

			expect(phaseOf(node)).toBe('ready');
			handle.destroy();
		});

		it('applies new options on update', () => {
			const first = vi.fn();
			const second = vi.fn();
			const handle = refreshable(node, { onRefresh: first });

			handle.update({ onRefresh: second });
			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(first).not.toHaveBeenCalled();
			expect(second).toHaveBeenCalledTimes(1);
			handle.destroy();
		});

		it('stops responding after destroy', () => {
			const onRefresh = vi.fn();
			const handle = refreshable(node, { onRefresh });
			handle.destroy();

			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 300 });
			firePointerEvent(node, 'pointerup', { clientY: 300 });

			expect(onRefresh).not.toHaveBeenCalled();
		});

		it('clears its state on destroy', () => {
			const handle = refreshable(node, { onRefresh: vi.fn() });
			firePointerEvent(node, 'pointerdown', { clientY: 100 });
			firePointerEvent(node, 'pointermove', { clientY: 200 });

			handle.destroy();

			expect(node.style.getPropertyValue('--refresh-pull')).toBe('');
			expect(node.getAttribute('data-refresh-phase')).toBeNull();
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// FALSE POSITIVE validation: a refresh is a side effect, so no gesture
		// short of the threshold may cause one.
		it('never refreshes from a pull below the threshold', () => {
			fc.assert(
				fc.property(fc.double({ min: 0, max: 127, noNaN: true }), (dy) => {
					const el = makeNode(0);
					const onRefresh = vi.fn();
					const handle = refreshable(el, { onRefresh });

					firePointerEvent(el, 'pointerdown', { clientY: 0 });
					firePointerEvent(el, 'pointermove', { clientY: dy });
					firePointerEvent(el, 'pointerup', { clientY: dy });

					expect(onRefresh).not.toHaveBeenCalled();
					handle.destroy();
					el.remove();
				}),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});

		// FALSE NEGATIVE validation: a completed pull must always refresh.
		it('always refreshes from a pull past the threshold', () => {
			fc.assert(
				fc.property(fc.double({ min: 129, max: 5000, noNaN: true }), (dy) => {
					const el = makeNode(0);
					const onRefresh = vi.fn();
					const handle = refreshable(el, { onRefresh });

					firePointerEvent(el, 'pointerdown', { clientY: 0 });
					firePointerEvent(el, 'pointermove', { clientY: dy });
					firePointerEvent(el, 'pointerup', { clientY: dy });

					expect(onRefresh).toHaveBeenCalledTimes(1);
					handle.destroy();
					el.remove();
				}),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});

		it('never renders a pull outside the allowed range', () => {
			fc.assert(
				fc.property(fc.double({ min: -5000, max: 5000, noNaN: true }), (dy) => {
					const el = makeNode(0);
					const handle = refreshable(el, { onRefresh: vi.fn() });

					firePointerEvent(el, 'pointerdown', { clientY: 0 });
					firePointerEvent(el, 'pointermove', { clientY: dy });

					const pull = pullOf(el);
					expect(pull).toBeGreaterThanOrEqual(0);
					expect(pull).toBeLessThanOrEqual(MAX_PULL_DISTANCE);
					handle.destroy();
					el.remove();
				}),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});

		it('always ends on a declared phase', () => {
			fc.assert(
				fc.property(fc.double({ min: -5000, max: 5000, noNaN: true }), (dy) => {
					const el = makeNode(0);
					const handle = refreshable(el, { onRefresh: () => {} });

					firePointerEvent(el, 'pointerdown', { clientY: 0 });
					firePointerEvent(el, 'pointermove', { clientY: dy });
					firePointerEvent(el, 'pointerup', { clientY: dy });

					expect(['idle', 'pulling', 'ready', 'refreshing']).toContain(
						phaseOf(el) as RefreshPhase
					);
					handle.destroy();
					el.remove();
				}),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});
	});
});
