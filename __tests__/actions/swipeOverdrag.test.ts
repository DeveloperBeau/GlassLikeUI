import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	swipeActions,
	clampSwipeOffset,
	revealedWidth,
	edgeSign,
	DEFAULT_SWIPE_RUBBER_BAND,
	type SwipeEdge,
	type SwipeGeometry
} from '../../src/lib/actions/swipeActions';

/**
 * Dragging a row past the width of its action strip used to leave an empty gap
 * between the row content and the strip: the content kept sliding while the
 * strip stayed at its natural width. These tests pin the three parts of the fix:
 * the travel is capped, the revealed distance is published as --swipe-reveal so
 * the strip can grow to meet the content, and the strip is measured only once
 * per gesture so that growth cannot raise its own limit.
 */

const FUZZ_SEED = 20260612;

function geo(over: Partial<SwipeGeometry> = {}): SwipeGeometry {
	return { edge: 'trailing', actionsWidth: 80, rowWidth: 320, allowsFullSwipe: false, ...over };
}

function makeNode(): HTMLElement {
	const el = document.createElement('div');
	document.body.appendChild(el);
	return el;
}

function fire(target: HTMLElement, type: string, init: Record<string, unknown>) {
	const ev = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(ev, { pointerId: 1, button: 0, clientX: 0, clientY: 0, ...init });
	target.dispatchEvent(ev);
}

const num = (el: HTMLElement, prop: string) => parseFloat(el.style.getPropertyValue(prop));

/**
 * A strip whose layout is simulated: its width is its natural width, unless a
 * min-width is set, exactly as `min-width: var(--swipe-reveal)` behaves in CSS.
 */
function makeStrip(natural: number, stylesheetMin: () => number = () => 0) {
	const strip = document.createElement('div');
	const reads: number[] = [];
	strip.getBoundingClientRect = () => {
		// An inline min-width beats the stylesheet's, as in a real browser.
		const inline = strip.style.minWidth;
		const min = inline === '' ? stylesheetMin() : parseFloat(inline) || 0;
		const width = Math.max(natural, min);
		reads.push(width);
		return { width } as DOMRect;
	};
	return { strip, reads };
}

/** The width the strip lays out at, mirroring the stylesheet's min-width rule. */
const stripWidth = (natural: number, stateEl: HTMLElement) =>
	Math.max(natural, num(stateEl, '--swipe-reveal'));

describe('revealedWidth', () => {
	it('is the unsigned distance', () => {
		expect(revealedWidth(-120)).toBe(120);
		expect(revealedWidth(120)).toBe(120);
		expect(revealedWidth(0)).toBe(0);
	});

	it('is never negative zero, so it never serialises as -0px', () => {
		expect(Object.is(revealedWidth(-0), 0)).toBe(true);
	});

	it.each([Number.NaN, Infinity, -Infinity])('treats %s as nothing revealed', (bad) => {
		expect(revealedWidth(bad)).toBe(0);
	});
});

describe('clampSwipeOffset caps travel at the action width and the row width', () => {
	it('is one-to-one up to the action width, then damped by the rubber band', () => {
		expect(clampSwipeOffset(-80, geo())).toBe(-80);
		expect(clampSwipeOffset(-180, geo())).toBeCloseTo(-(80 + 100 * DEFAULT_SWIPE_RUBBER_BAND), 9);
	});

	it('never travels past the row width, even with a long rubber band', () => {
		expect(clampSwipeOffset(-100000, geo())).toBe(-320);
		expect(clampSwipeOffset(100000, geo({ edge: 'leading' }))).toBe(320);
		expect(clampSwipeOffset(-100000, geo({ allowsFullSwipe: true }))).toBe(-320);
	});

	it('caps at a row narrower than the strip', () => {
		expect(clampSwipeOffset(-500, geo({ actionsWidth: 200, rowWidth: 90 }))).toBe(-90);
	});

	it('does not cap against an unmeasured row', () => {
		expect(clampSwipeOffset(-100000, geo({ rowWidth: 0 }))).toBeLessThan(-1000);
	});

	it('still refuses the opposite direction', () => {
		expect(clampSwipeOffset(500, geo())).toBe(0);
		expect(clampSwipeOffset(-500, geo({ edge: 'leading' }))).toBe(0);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const edges = fc.constantFrom<SwipeEdge>('leading', 'trailing');
		const cfg = fc.record({
			edge: edges,
			actionsWidth: fc.double({ min: 1, max: 400, noNaN: true }),
			rowWidth: fc.double({ min: 1, max: 1200, noNaN: true }),
			allowsFullSwipe: fc.boolean()
		});
		const pull = fc.double({ min: 0, max: 20000, noNaN: true });

		// Bad input never accepted: no drag, however long, leaves the row.
		it('never travels further than the row is wide', () => {
			fc.assert(
				fc.property(pull, cfg, (m, c) => {
					const out = clampSwipeOffset(m * edgeSign(c.edge), c);
					expect(Math.abs(out)).toBeLessThanOrEqual(c.rowWidth + 1e-9);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never moves against the configured edge', () => {
			fc.assert(
				fc.property(pull, cfg, (m, c) => {
					const out = clampSwipeOffset(-m * edgeSign(c.edge), c);
					expect(out === 0).toBe(true);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		// Good input never rejected: a drag inside the limits tracks the finger exactly.
		it('tracks one-to-one anywhere inside the action width and the row', () => {
			fc.assert(
				fc.property(cfg, fc.double({ min: 0, max: 1, noNaN: true }), (c, f) => {
					const inside = f * Math.min(c.actionsWidth, c.rowWidth);
					const out = clampSwipeOffset(inside * edgeSign(c.edge), c);
					expect(Math.abs(out)).toBeCloseTo(inside, 9);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('keeps moving outward as the drag grows, until the cap', () => {
			fc.assert(
				fc.property(pull, pull, cfg, (a, b, c) => {
					const lo = Math.min(a, b);
					const hi = Math.max(a, b);
					const s = edgeSign(c.edge);
					expect(Math.abs(clampSwipeOffset(lo * s, c))).toBeLessThanOrEqual(
						Math.abs(clampSwipeOffset(hi * s, c)) + 1e-9
					);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('swipeActions strip attachment', () => {
	let node: HTMLElement;
	let stateEl: HTMLElement;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['performance'] });
		node = makeNode();
		stateEl = makeNode();
	});

	afterEach(() => {
		vi.useRealTimers();
		document.body.innerHTML = '';
	});

	it('mirrors --swipe-x, --swipe-reveal and data-swipe-state onto the state element', () => {
		const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });

		expect(stateEl.getAttribute('data-swipe-state')).toBe('closed');
		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 250 });

		for (const el of [node, stateEl]) {
			expect(num(el, '--swipe-x')).toBe(-50);
			expect(num(el, '--swipe-reveal')).toBe(50);
		}
		handle.destroy();
	});

	it('writes nothing to an element it was not given', () => {
		const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320 });
		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 250 });
		expect(stateEl.getAttribute('data-swipe-state')).toBeNull();
		expect(stateEl.style.getPropertyValue('--swipe-x')).toBe('');
		handle.destroy();
	});

	// REGRESSION: past the action width the content kept sliding but the strip did
	// not grow, so a gap opened between them.
	it('leaves no gap when dragged far past the action width', () => {
		const natural = 80;
		const handle = swipeActions(node, {
			actionsWidth: natural,
			rowWidth: 320,
			stateElement: stateEl
		});

		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 250 });
		fire(node, 'pointermove', { clientX: 100 });

		const travelled = Math.abs(num(stateEl, '--swipe-x'));
		expect(travelled).toBeGreaterThan(natural);
		// The strip's edge sits where the content's edge is: no gap either way.
		expect(stripWidth(natural, stateEl)).toBe(travelled);
		handle.destroy();
	});

	it('keeps the strip at its natural width while the drag is inside it', () => {
		const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 260 });
		expect(stripWidth(80, stateEl)).toBe(80);
		handle.destroy();
	});

	it('mirrors for the leading edge', () => {
		const handle = swipeActions(node, {
			edge: 'leading',
			actionsWidth: 80,
			rowWidth: 320,
			stateElement: stateEl
		});
		fire(node, 'pointerdown', { clientX: 20 });
		fire(node, 'pointermove', { clientX: 300 });
		expect(num(stateEl, '--swipe-x')).toBeGreaterThan(80);
		expect(stripWidth(80, stateEl)).toBe(Math.abs(num(stateEl, '--swipe-x')));
		handle.destroy();
	});

	it('stays attached for every drag distance and both edges (seed ' + FUZZ_SEED + ')', () => {
		fc.assert(
			fc.property(
				fc.constantFrom<SwipeEdge>('leading', 'trailing'),
				fc.integer({ min: 20, max: 300 }),
				fc.integer({ min: 100, max: 900 }),
				fc.integer({ min: 0, max: 3000 }),
				fc.boolean(),
				(edge, natural, row, pull, full) => {
					const a = makeNode();
					const s = makeNode();
					const handle = swipeActions(a, {
						edge,
						actionsWidth: natural,
						rowWidth: row,
						allowsFullSwipe: full,
						stateElement: s
					});
					const sign = edgeSign(edge);
					fire(a, 'pointerdown', { clientX: 5000 });
					fire(a, 'pointermove', { clientX: 5000 + sign * pull });
					const travelled = Math.abs(num(s, '--swipe-x'));
					const width = stripWidth(natural, s);
					handle.destroy();
					// The strip is never narrower than the revealed space (no gap) ...
					expect(width).toBeGreaterThanOrEqual(travelled - 1e-9);
					// ... and never wider than it needs to be once past its natural width.
					if (travelled >= natural) expect(width).toBeCloseTo(travelled, 9);
					else expect(width).toBe(natural);
				}
			),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
		// Each pointerdown reads the computed direction, which jsdom works out
		// from every stylesheet: slow here, cheap in a browser.
	}, 30_000);

	it('still opens, closes and full-swipes', () => {
		const onFullSwipe = vi.fn();
		const handle = swipeActions(node, {
			actionsWidth: 80,
			rowWidth: 320,
			allowsFullSwipe: true,
			onFullSwipe,
			stateElement: stateEl
		});
		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 230 });
		fire(node, 'pointerup', { clientX: 230 });
		expect(stateEl.getAttribute('data-swipe-state')).toBe('open');
		expect(num(stateEl, '--swipe-reveal')).toBe(80);

		fire(node, 'pointerdown', { clientX: 300 });
		fire(node, 'pointermove', { clientX: 20 });
		fire(node, 'pointerup', { clientX: 20 });
		expect(onFullSwipe).toHaveBeenCalledTimes(1);
		expect(stateEl.getAttribute('data-swipe-state')).toBe('fullSwipe');
		expect(num(stateEl, '--swipe-reveal')).toBe(320);
		handle.destroy();
	});

	it('clamps an opposite drag to zero reveal', () => {
		const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
		fire(node, 'pointerdown', { clientX: 100 });
		fire(node, 'pointermove', { clientX: 300 });
		expect(num(stateEl, '--swipe-x')).toBe(0);
		expect(num(stateEl, '--swipe-reveal')).toBe(0);
		handle.destroy();
	});

	describe('dragging marker', () => {
		it('is set while a drag is claimed and cleared on release', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300 });
			expect(stateEl.hasAttribute('data-swipe-dragging')).toBe(false);
			fire(node, 'pointermove', { clientX: 250 });
			expect(stateEl.getAttribute('data-swipe-dragging')).toBe('true');
			expect(node.getAttribute('data-swipe-dragging')).toBe('true');
			fire(node, 'pointerup', { clientX: 250 });
			expect(stateEl.hasAttribute('data-swipe-dragging')).toBe(false);
			expect(node.hasAttribute('data-swipe-dragging')).toBe(false);
			handle.destroy();
		});

		it('is cleared when the gesture is cancelled', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 250 });
			fire(node, 'pointercancel', {});
			expect(stateEl.hasAttribute('data-swipe-dragging')).toBe(false);
			expect(stateEl.getAttribute('data-swipe-state')).toBe('closed');
			handle.destroy();
		});

		it('is never set for a vertical scroll', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300, clientY: 100 });
			fire(node, 'pointermove', { clientX: 298, clientY: 200 });
			expect(stateEl.hasAttribute('data-swipe-dragging')).toBe(false);
			handle.destroy();
		});

		it('is not set below the movement slop', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 299 });
			expect(stateEl.hasAttribute('data-swipe-dragging')).toBe(false);
			handle.destroy();
		});
	});

	describe('measuring the strip', () => {
		it('reads the natural width once per gesture, not on every move', () => {
			const { strip, reads } = makeStrip(80);
			const handle = swipeActions(node, {
				rowWidth: 320,
				actionsElement: strip,
				stateElement: stateEl
			});
			fire(node, 'pointerdown', { clientX: 300 });
			const afterDown = reads.length;
			expect(afterDown).toBeGreaterThanOrEqual(1);
			for (const x of [280, 250, 200, 150, 100, 60]) fire(node, 'pointermove', { clientX: x });
			expect(reads.length).toBe(afterDown);
			handle.destroy();
		});

		// If the grown strip were re-measured, its own width would become the limit
		// and the rubber band would never engage.
		it('does not let the growing strip raise its own limit', () => {
			const { strip } = makeStrip(80);
			const handle = swipeActions(node, {
				rowWidth: 320,
				actionsElement: strip,
				stateElement: stateEl
			});
			fire(node, 'pointerdown', { clientX: 300 });
			for (const x of [250, 200, 150, 100, 50]) {
				fire(node, 'pointermove', { clientX: x });
				// Simulate the stylesheet: the strip's min-width follows the reveal.
				strip.style.minWidth = `${num(stateEl, '--swipe-reveal')}px`;
			}
			// 80 + (250 - 80) * 0.35, not the 250 a self-raised limit would allow.
			expect(Math.abs(num(stateEl, '--swipe-x'))).toBeCloseTo(80 + 170 * DEFAULT_SWIPE_RUBBER_BAND, 5);
			handle.destroy();
		});

		it('measures the natural width, not a stretched one, on the next gesture', () => {
			const { strip } = makeStrip(80);
			const handle = swipeActions(node, {
				rowWidth: 320,
				actionsElement: strip,
				stateElement: stateEl
			});
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 100 });
			strip.style.minWidth = `${num(stateEl, '--swipe-reveal')}px`;
			fire(node, 'pointerup', { clientX: 100 });
			// Released and settled open at the natural width.
			expect(num(stateEl, '--swipe-reveal')).toBe(80);
			// A stale min-width from the stretched drag must not leak into the measure.
			strip.style.minWidth = '260px';
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 100 });
			expect(Math.abs(num(stateEl, '--swipe-x'))).toBeLessThan(260);
			// and the strip's own min-width is put back after the read
			expect(strip.style.minWidth).toBe('260px');
			handle.destroy();
		});

		it('reads the natural width even while the stylesheet has stretched the strip', () => {
			let reveal = 0;
			const { strip } = makeStrip(80, () => reveal);
			const handle = swipeActions(node, { rowWidth: 320, actionsElement: strip, stateElement: stateEl });
			reveal = 200; // left stretched by an earlier drag
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 100 });
			// limit is the natural 80, not the stretched 200: 80 + 120 * 0.35
			expect(Math.abs(num(stateEl, '--swipe-x'))).toBeCloseTo(80 + 120 * DEFAULT_SWIPE_RUBBER_BAND, 5);
			handle.destroy();
		});

		it('picks up a strip that lays out in the middle of a gesture', () => {
			let natural = 0;
			const strip = document.createElement('div');
			strip.getBoundingClientRect = () => ({ width: natural }) as DOMRect;
			const handle = swipeActions(node, { rowWidth: 320, actionsElement: strip, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 250 });
			expect(num(stateEl, '--swipe-x')).toBe(0);
			natural = 80;
			fire(node, 'pointermove', { clientX: 250 });
			expect(num(stateEl, '--swipe-x')).toBe(-50);
			handle.destroy();
		});

		it('does not remember a strip that has not laid out yet', () => {
			let natural = 0;
			const strip = document.createElement('div');
			strip.getBoundingClientRect = () => ({ width: natural }) as DOMRect;
			const handle = swipeActions(node, {
				rowWidth: 320,
				actionsElement: strip,
				stateElement: stateEl
			});
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 250 });
			expect(num(stateEl, '--swipe-x')).toBe(0);
			natural = 80;
			fire(node, 'pointercancel', {});
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 250 });
			expect(num(stateEl, '--swipe-x')).toBe(-50);
			handle.destroy();
		});

		it('prefers an explicit actionsWidth and never touches the strip', () => {
			const { strip, reads } = makeStrip(500);
			const handle = swipeActions(node, {
				actionsWidth: 80,
				rowWidth: 320,
				actionsElement: strip,
				stateElement: stateEl
			});
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 200 });
			expect(reads).toEqual([]);
			handle.destroy();
		});
	});

	describe('teardown', () => {
		it('removes every property it set from both elements on destroy', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			fire(node, 'pointerdown', { clientX: 300 });
			fire(node, 'pointermove', { clientX: 250 });
			handle.destroy();
			for (const el of [node, stateEl]) {
				expect(el.style.getPropertyValue('--swipe-x')).toBe('');
				expect(el.style.getPropertyValue('--swipe-reveal')).toBe('');
				expect(el.hasAttribute('data-swipe-state')).toBe(false);
				expect(el.hasAttribute('data-swipe-dragging')).toBe(false);
			}
		});

		it('leaves a replaced state element clean', () => {
			const other = makeNode();
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			handle.update({ actionsWidth: 80, rowWidth: 320, stateElement: other });
			expect(stateEl.getAttribute('data-swipe-state')).toBeNull();
			expect(stateEl.style.getPropertyValue('--swipe-x')).toBe('');
			expect(other.getAttribute('data-swipe-state')).toBe('closed');
			handle.destroy();
		});

		it('adopts a state element supplied only on update', () => {
			const handle = swipeActions(node, { actionsWidth: 80, rowWidth: 320 });
			handle.update({ actionsWidth: 80, rowWidth: 320, stateElement: stateEl });
			expect(stateEl.getAttribute('data-swipe-state')).toBe('closed');
			handle.destroy();
		});
	});
});
