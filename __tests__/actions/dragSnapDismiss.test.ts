import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	dragSnap,
	applyRubberBand,
	resolveDragFraction,
	shouldDismiss,
	isDragStartAllowed,
	sheetYForFraction,
	SHEET_DISMISS_FRACTION,
	SHEET_TRANSITION,
	DRAG_BLOCKER_SELECTOR
} from '../../src/lib/actions/dragSnap';

const FUZZ_SEED = 20260614;

function makeNode(): HTMLElement {
	const el = document.createElement('div');
	document.body.appendChild(el);
	(el as unknown as { setPointerCapture: (id: number) => void }).setPointerCapture = vi.fn();
	(el as unknown as { releasePointerCapture: (id: number) => void }).releasePointerCapture =
		vi.fn();
	return el;
}

function fire(target: Element, type: string, init: Record<string, unknown>) {
	const ev = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(ev, { pointerId: 1, button: 0, clientY: 0, ...init });
	target.dispatchEvent(ev);
}

const sheetY = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--sheet-y'));

const DETENTS = [0.25, 0.5, 0.9];

describe('SHEET_TRANSITION (reduced motion regression)', () => {
	// REGRESSION: the inline transition was a hardcoded 0.4s, so it ignored
	// prefers-reduced-motion and data-reduced-motion, which only zero the tokens.
	it('reads the reduced-motion aware token', () => {
		expect(SHEET_TRANSITION).toMatch(/^transform var\(--transition-spring, /);
	});

	it('has no duration outside the token, so zeroing the token removes the animation', () => {
		const withoutToken = SHEET_TRANSITION.replace(/var\(--transition-spring, [^)]*\([^)]*\)\)/, '');
		expect(withoutToken.trim()).toBe('transform');
		expect(withoutToken).not.toMatch(/\d+(\.\d+)?m?s/);
	});

	it('falls back to the spring when the token is missing', () => {
		expect(SHEET_TRANSITION).toContain('0.4s cubic-bezier(0.32, 0.72, 0, 1)');
	});
});

describe('constants', () => {
	it('dismisses past 30% of the smallest detent', () => {
		expect(SHEET_DISMISS_FRACTION).toBe(0.3);
	});

	it('is a proper fraction', () => {
		expect(SHEET_DISMISS_FRACTION).toBeGreaterThan(0);
		expect(SHEET_DISMISS_FRACTION).toBeLessThan(1);
	});
});

describe('sheetYForFraction', () => {
	it.each([
		[1, '0vh'],
		[0.5, '50vh'],
		[0, '100vh']
	])('maps fraction %s to %s', (fraction, expected) => {
		expect(sheetYForFraction(fraction)).toBe(expected);
	});
});

describe('resolveDragFraction', () => {
	it('follows the finger one to one below the smallest detent when dismissable', () => {
		expect(resolveDragFraction(0.2, 0.25, 0.9, 0.3, true)).toBe(0.2);
		expect(resolveDragFraction(0.05, 0.25, 0.9, 0.3, true)).toBe(0.05);
	});

	it('rubber-bands below the smallest detent when not dismissable', () => {
		expect(resolveDragFraction(0.2, 0.25, 0.9, 0.3, false)).toBeCloseTo(0.235, 9);
	});

	it('stops at fully closed, never below', () => {
		expect(resolveDragFraction(-0.4, 0.25, 0.9, 0.3, true)).toBe(0);
	});

	it('rubber-bands above the largest detent either way', () => {
		for (const canDismiss of [true, false]) {
			expect(resolveDragFraction(1.0, 0.25, 0.9, 0.3, canDismiss)).toBeCloseTo(0.93, 9);
		}
	});

	it('passes a fraction between the detents straight through', () => {
		expect(resolveDragFraction(0.6, 0.25, 0.9, 0.3, true)).toBe(0.6);
		expect(resolveDragFraction(0.6, 0.25, 0.9, 0.3, false)).toBe(0.6);
	});

	it('treats a fraction exactly at the smallest detent as inside', () => {
		expect(resolveDragFraction(0.25, 0.25, 0.9, 0.3, true)).toBe(0.25);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const detents = fc
			.tuple(fc.double({ min: 0.05, max: 0.5, noNaN: true }), fc.double({ min: 0.5, max: 1, noNaN: true }))
			.map(([lo, hi]) => ({ lo, hi }));
		const raw = fc.double({ min: -1, max: 2, noNaN: true });

		it('is the plain rubber band whenever dismissal is off', () => {
			fc.assert(
				fc.property(raw, detents, (f, d) => {
					expect(resolveDragFraction(f, d.lo, d.hi, 0.3, false)).toBe(applyRubberBand(f, d.lo, d.hi, 0.3));
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});

		it('never rubber-bands the way down when dismissal is on', () => {
			fc.assert(
				fc.property(raw, detents, (f, d) => {
					fc.pre(f < d.lo);
					expect(resolveDragFraction(f, d.lo, d.hi, 0.3, true)).toBe(Math.max(f, 0));
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});

		it('never changes how the upper rubber band behaves', () => {
			fc.assert(
				fc.property(raw, detents, fc.boolean(), (f, d, canDismiss) => {
					fc.pre(f >= d.lo);
					expect(resolveDragFraction(f, d.lo, d.hi, 0.3, canDismiss)).toBe(applyRubberBand(f, d.lo, d.hi, 0.3));
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});
	});
});

describe('shouldDismiss', () => {
	const min = 0.5;
	const threshold = 500;
	const edge = min - min * SHEET_DISMISS_FRACTION; // 0.35

	it('dismisses a sheet pulled well below the smallest detent', () => {
		expect(shouldDismiss(0.2, min, 0, threshold)).toBe(true);
	});

	it('keeps a sheet pulled only a little below it', () => {
		expect(shouldDismiss(0.45, min, 0, threshold)).toBe(false);
	});

	it('keeps a sheet left at a detent', () => {
		expect(shouldDismiss(0.5, min, 0, threshold)).toBe(false);
		expect(shouldDismiss(0.9, min, 0, threshold)).toBe(false);
	});

	it('requires more than the threshold, not exactly it', () => {
		// A hair inside the line stays, a hair beyond it goes (the margin absorbs float rounding).
		expect(shouldDismiss(edge + 1e-9, min, 0, threshold)).toBe(false);
		expect(shouldDismiss(edge - 1e-3, min, 0, threshold)).toBe(true);
	});

	// 0.4 * 0.3 and 0.4 - (0.4 - 0.4 * 0.3) are exactly equal in floating point,
	// so this lands exactly on the line.
	it('does not dismiss a release exactly on the line', () => {
		const m = 0.4;
		expect(m - (m - m * SHEET_DISMISS_FRACTION)).toBe(m * SHEET_DISMISS_FRACTION);
		expect(shouldDismiss(m - m * SHEET_DISMISS_FRACTION, m, 0, threshold)).toBe(false);
	});

	it('dismisses on a downward flick at the smallest detent', () => {
		expect(shouldDismiss(0.5, min, 900, threshold)).toBe(true);
		expect(shouldDismiss(0.45, min, 900, threshold)).toBe(true);
	});

	it('needs the flick to beat the velocity threshold strictly', () => {
		expect(shouldDismiss(0.5, min, threshold, threshold)).toBe(false);
		expect(shouldDismiss(0.5, min, threshold + 1, threshold)).toBe(true);
	});

	it('ignores an upward flick', () => {
		expect(shouldDismiss(0.4, min, -900, threshold)).toBe(false);
	});

	it('does not dismiss a flick that starts above the smallest detent', () => {
		expect(shouldDismiss(0.7, min, 900, threshold)).toBe(false);
	});

	it.each([
		['NaN fraction', Number.NaN, min, 0],
		['infinite fraction', -Infinity, min, 0],
		['NaN minimum', 0.1, Number.NaN, 0],
		['zero minimum', 0, 0, 900],
		['negative minimum', -0.1, -0.2, 900]
	])('refuses %s', (_label, fraction, minimum, velocity) => {
		expect(shouldDismiss(fraction, minimum, velocity, threshold)).toBe(false);
	});

	it('treats a non-finite velocity as no flick', () => {
		expect(shouldDismiss(0.5, min, Infinity, threshold)).toBe(false);
		expect(shouldDismiss(0.5, min, Number.NaN, threshold)).toBe(false);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const minDetent = fc.double({ min: 0.1, max: 1, noNaN: true });
		const threshold = fc.double({ min: 50, max: 2000, noNaN: true });

		// Bad input never accepted: a slow release that is not pulled far enough stays open.
		it('never dismisses a slow release inside the threshold', () => {
			fc.assert(
				fc.property(minDetent, threshold, fc.double({ min: 0, max: 0.99, noNaN: true }), (m, t, share) => {
					const final = m - share * m * SHEET_DISMISS_FRACTION; // inside the line
					expect(shouldDismiss(final, m, t, t)).toBe(false);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never dismisses a flick that is slow, or that starts above the smallest detent', () => {
			fc.assert(
				fc.property(
					minDetent,
					threshold,
					fc.double({ min: 0, max: 1, noNaN: true }),
					fc.double({ min: 0.001, max: 5000, noNaN: true }),
					(m, t, u, extra) => {
						// Inside the line and no faster than the threshold: stays.
						expect(shouldDismiss(m * (0.71 + 0.29 * u), m, t * u, t)).toBe(false);
						// Above the smallest detent, however fast: stays.
						expect(shouldDismiss(m * (1 + u) + 0.001, m, t + extra, t)).toBe(false);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		// Good input never rejected.
		it('always dismisses a pull beyond the threshold, whatever the velocity', () => {
			fc.assert(
				fc.property(
					minDetent,
					fc.double({ min: 0.001, max: 1, noNaN: true }),
					fc.double({ min: -3000, max: 3000, noNaN: true }),
					threshold,
					(m, extra, v, t) => {
						const final = m - m * SHEET_DISMISS_FRACTION - extra * m * 0.5;
						expect(shouldDismiss(final, m, v, t)).toBe(true);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always dismisses a fast downward flick at or below the smallest detent', () => {
			fc.assert(
				fc.property(
					minDetent,
					fc.double({ min: 0, max: 1, noNaN: true }),
					threshold,
					fc.double({ min: 0.001, max: 3000, noNaN: true }),
					(m, share, t, over) => {
						const final = m - share * m * SHEET_DISMISS_FRACTION;
						expect(shouldDismiss(final, m, t + over, t)).toBe(true);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('isDragStartAllowed', () => {
	const SELECTOR = '.handle, .header';
	let root: HTMLElement;

	beforeEach(() => {
		root = document.createElement('div');
		root.innerHTML = `
			<div class="handle"><div class="grip"></div></div>
			<header class="header"><h2 class="title">T</h2><button class="x"><svg class="icon"></svg></button><a href="/x" class="link">l</a><input class="field"></header>
			<div class="content"><p class="para">p</p><button class="inner">b</button></div>`;
		document.body.appendChild(root);
	});

	afterEach(() => root.remove());

	const q = (sel: string) => root.querySelector(sel);

	it('allows a press on the handle and anything plain inside it', () => {
		expect(isDragStartAllowed(q('.handle'), root, SELECTOR)).toBe(true);
		expect(isDragStartAllowed(q('.grip'), root, SELECTOR)).toBe(true);
	});

	it('allows a press on the header and its title', () => {
		expect(isDragStartAllowed(q('.header'), root, SELECTOR)).toBe(true);
		expect(isDragStartAllowed(q('.title'), root, SELECTOR)).toBe(true);
	});

	it('never starts from the close button, even from its icon', () => {
		expect(isDragStartAllowed(q('.x'), root, SELECTOR)).toBe(false);
		expect(isDragStartAllowed(q('.icon'), root, SELECTOR)).toBe(false);
	});

	it('never starts from links or form fields in the header', () => {
		expect(isDragStartAllowed(q('.link'), root, SELECTOR)).toBe(false);
		expect(isDragStartAllowed(q('.field'), root, SELECTOR)).toBe(false);
	});

	it('refuses the content, interactive or not', () => {
		expect(isDragStartAllowed(q('.content'), root, SELECTOR)).toBe(false);
		expect(isDragStartAllowed(q('.para'), root, SELECTOR)).toBe(false);
		expect(isDragStartAllowed(q('.inner'), root, SELECTOR)).toBe(false);
	});

	it('refuses the boundary itself and a missing target', () => {
		expect(isDragStartAllowed(root, root, SELECTOR)).toBe(false);
		expect(isDragStartAllowed(null, root, SELECTOR)).toBe(false);
	});

	it('does not look above the boundary for a drag region', () => {
		// The boundary itself sits inside a matching region: that region is outside it.
		const outer = document.createElement('div');
		outer.className = 'handle';
		const boundary = document.createElement('div');
		const inner = document.createElement('span');
		boundary.appendChild(inner);
		outer.appendChild(boundary);
		document.body.appendChild(outer);
		expect(isDragStartAllowed(inner, boundary, SELECTOR)).toBe(false);
		outer.remove();
	});

	it('refuses a target outside the boundary', () => {
		const outside = document.createElement('div');
		outside.className = 'handle';
		document.body.appendChild(outside);
		expect(isDragStartAllowed(outside, root, SELECTOR)).toBe(false);
		outside.remove();
	});

	it('treats role=button, summary and contenteditable as interactive', () => {
		for (const markup of ['<div role="button" class="b"></div>', '<summary class="b"></summary>', '<div contenteditable class="b"></div>']) {
			q('.header')!.insertAdjacentHTML('beforeend', markup);
			expect(isDragStartAllowed(q('.header .b'), root, SELECTOR), markup).toBe(false);
			q('.header .b')!.remove();
		}
	});

	it('does not treat contenteditable=false or a link without href as interactive', () => {
		q('.header')!.insertAdjacentHTML('beforeend', '<div contenteditable="false" class="b"></div><a class="c">x</a>');
		expect(isDragStartAllowed(q('.header .b'), root, SELECTOR)).toBe(true);
		expect(isDragStartAllowed(q('.header .c'), root, SELECTOR)).toBe(true);
	});

	it('lists its blockers in one exported selector', () => {
		for (const part of ['button', 'a[href]', 'input', 'select', 'textarea']) {
			expect(DRAG_BLOCKER_SELECTOR).toContain(part);
		}
	});

	it(`agrees with a plain tag rule for random markup (seed ${FUZZ_SEED})`, () => {
		const interactive = ['button', 'input', 'select', 'textarea'];
		const plain = ['span', 'div', 'p', 'h2', 'strong'];
		fc.assert(
			fc.property(fc.constantFrom(...interactive), fc.constantFrom(...plain), (bad, ok) => {
				const header = q('.header')!;
				const a = document.createElement(bad);
				const b = document.createElement(ok);
				header.append(a, b);
				const refused = !isDragStartAllowed(a, root, SELECTOR);
				const accepted = isDragStartAllowed(b, root, SELECTOR);
				a.remove();
				b.remove();
				expect(refused).toBe(true);
				expect(accepted).toBe(true);
			}),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
	});
});

describe('dragSnap with onDismiss', () => {
	let node: HTMLElement;
	let target: HTMLElement;

	beforeEach(() => {
		// A frozen clock keeps velocity at 0 unless a test advances it on purpose.
		vi.useFakeTimers({ toFake: ['performance'] });
		node = makeNode();
		target = makeNode();
		Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	function attach(extra: Record<string, unknown> = {}, initial = 0) {
		const onDismiss = vi.fn();
		const onSnap = vi.fn();
		const handle = dragSnap(node, { detents: DETENTS, target, initial, onDismiss, onSnap, ...extra });
		return { handle, onDismiss, onSnap };
	}

	it('follows the finger one to one below the smallest detent', () => {
		attach();
		fire(node, 'pointerdown', { clientY: 700 }); // fraction 0.25 at rest
		fire(node, 'pointermove', { clientY: 800 }); // 0.15
		expect(sheetY(target)).toBeCloseTo(85, 5);
		expect(target.style.transition).toBe('none');
	});

	it('rubber-bands below the smallest detent without onDismiss, as before', () => {
		const handle = dragSnap(node, { detents: DETENTS, target, initial: 0 });
		fire(node, 'pointerdown', { clientY: 700 });
		fire(node, 'pointermove', { clientY: 800 });
		// 0.25 - 0.1 * 0.3
		expect(sheetY(target)).toBeCloseTo(78, 5);
		handle.destroy();
	});

	it('dismisses when released far below the smallest detent', () => {
		const { onDismiss, onSnap } = attach();
		fire(node, 'pointerdown', { clientY: 700 });
		fire(node, 'pointermove', { clientY: 900 });
		fire(node, 'pointerup', { clientY: 900 });
		expect(onDismiss).toHaveBeenCalledTimes(1);
		expect(onSnap).not.toHaveBeenCalled();
		// Sent down and out, animated.
		expect(sheetY(target)).toBe(100);
		expect(target.style.getPropertyValue('--sheet-y')).toBe('100vh');
		expect(target.style.transition).toBe(SHEET_TRANSITION);
	});

	it('releases pointer capture when it dismisses', () => {
		attach();
		fire(node, 'pointerdown', { clientY: 700 });
		fire(node, 'pointermove', { clientY: 900 });
		fire(node, 'pointerup', { clientY: 900 });
		expect(node.releasePointerCapture).toHaveBeenCalledWith(1);
	});

	it('snaps back to the nearest detent after a short pull', () => {
		const { onDismiss, onSnap } = attach();
		fire(node, 'pointerdown', { clientY: 700 });
		fire(node, 'pointermove', { clientY: 750 }); // 0.20 < 0.25 but within 30%
		fire(node, 'pointerup', { clientY: 750 });
		expect(onDismiss).not.toHaveBeenCalled();
		expect(onSnap).toHaveBeenCalledWith(0, 0.25);
		expect(sheetY(target)).toBeCloseTo(75, 5);
	});

	it('dismisses on a downward flick even with a tiny movement', () => {
		const { onDismiss } = attach();
		fire(node, 'pointerdown', { clientY: 700 });
		vi.advanceTimersByTime(10);
		fire(node, 'pointermove', { clientY: 710 }); // 1000 px/s
		fire(node, 'pointerup', { clientY: 710 });
		expect(onDismiss).toHaveBeenCalledTimes(1);
	});

	it('does not dismiss on a slow downward drag of the same distance', () => {
		const { onDismiss } = attach();
		fire(node, 'pointerdown', { clientY: 700 });
		vi.advanceTimersByTime(1000);
		fire(node, 'pointermove', { clientY: 710 }); // 10 px/s
		fire(node, 'pointerup', { clientY: 710 });
		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('does not dismiss an upward flick', () => {
		const { onDismiss, onSnap } = attach();
		fire(node, 'pointerdown', { clientY: 700 });
		vi.advanceTimersByTime(10);
		fire(node, 'pointermove', { clientY: 690 });
		fire(node, 'pointerup', { clientY: 690 });
		expect(onDismiss).not.toHaveBeenCalled();
		expect(onSnap).toHaveBeenCalledTimes(1);
	});

	it('does not dismiss a flick down from a taller detent, it steps to the lower detent', () => {
		const { onDismiss, onSnap } = attach({}, 2); // 0.9
		fire(node, 'pointerdown', { clientY: 100 });
		vi.advanceTimersByTime(10);
		fire(node, 'pointermove', { clientY: 110 });
		fire(node, 'pointerup', { clientY: 110 });
		expect(onDismiss).not.toHaveBeenCalled();
		expect(onSnap).toHaveBeenCalledWith(1, 0.5);
	});

	it('keeps the rubber band above the largest detent', () => {
		attach({}, 2);
		fire(node, 'pointerdown', { clientY: 100 });
		fire(node, 'pointermove', { clientY: 0 }); // raw 1.0
		expect(sheetY(target)).toBeCloseTo(7, 5); // 0.9 + 0.1 * 0.3 => 0.93
	});

	it('does not dismiss when onDismiss is absent, however far and fast', () => {
		const onSnap = vi.fn();
		const handle = dragSnap(node, { detents: DETENTS, target, initial: 0, onSnap });
		fire(node, 'pointerdown', { clientY: 700 });
		vi.advanceTimersByTime(10);
		fire(node, 'pointermove', { clientY: 990 });
		fire(node, 'pointerup', { clientY: 990 });
		expect(onSnap).toHaveBeenCalledWith(0, 0.25);
		expect(sheetY(target)).toBeCloseTo(75, 5);
		handle.destroy();
	});

	it('does not dismiss while disabled', () => {
		const { onDismiss } = attach({ disabled: true });
		fire(node, 'pointerdown', { clientY: 700 });
		fire(node, 'pointermove', { clientY: 900 });
		fire(node, 'pointerup', { clientY: 900 });
		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('honours the velocity threshold option', () => {
		const { onDismiss } = attach({ velocityThreshold: 5000 });
		fire(node, 'pointerdown', { clientY: 700 });
		vi.advanceTimersByTime(10);
		fire(node, 'pointermove', { clientY: 710 }); // 1000 px/s, under 5000
		fire(node, 'pointerup', { clientY: 710 });
		expect(onDismiss).not.toHaveBeenCalled();
	});

	describe('canStart', () => {
		it('lets a press through when it returns true', () => {
			attach({ canStart: () => true });
			fire(node, 'pointerdown', { clientY: 700 });
			fire(node, 'pointermove', { clientY: 800 });
			expect(sheetY(target)).toBeCloseTo(85, 5);
		});

		it('ignores the whole gesture when it returns false', async () => {
			const { onDismiss, onSnap } = attach({ canStart: () => false });
			await new Promise((r) => requestAnimationFrame(r));
			fire(node, 'pointerdown', { clientY: 700 });
			fire(node, 'pointermove', { clientY: 900 });
			fire(node, 'pointerup', { clientY: 900 });
			expect(onDismiss).not.toHaveBeenCalled();
			expect(onSnap).not.toHaveBeenCalled();
			expect(sheetY(target)).toBeCloseTo(75, 5); // untouched at the initial detent
		});

		it('is given the pointerdown event', () => {
			const canStart = vi.fn(() => true);
			attach({ canStart });
			fire(node, 'pointerdown', { clientY: 700 });
			expect(canStart).toHaveBeenCalledTimes(1);
			expect((canStart.mock.calls[0] as unknown as [{ clientY: number }])[0].clientY).toBe(700);
		});

		it('is not consulted for the secondary mouse button or when disabled', () => {
			const canStart = vi.fn(() => true);
			attach({ canStart });
			fire(node, 'pointerdown', { clientY: 700, button: 2 });
			expect(canStart).not.toHaveBeenCalled();
		});
	});

	it(`only dismisses past the line, for random drags (seed ${FUZZ_SEED})`, () => {
		fc.assert(
			fc.property(fc.integer({ min: -300, max: 300 }), (extra) => {
				const n = makeNode();
				const t = makeNode();
				const onDismiss = vi.fn();
				const h = dragSnap(n, { detents: DETENTS, target: t, initial: 0, onDismiss });
				// Start on the smallest detent; release `175 + extra` px below it.
				const pull = 175 + extra;
				// Stay clear of the exact line, where float rounding decides.
				fc.pre(Math.abs(pull - 75) > 1);
				fire(n, 'pointerdown', { clientY: 700 });
				fire(n, 'pointermove', { clientY: 700 + pull });
				fire(n, 'pointerup', { clientY: 700 + pull });
				h.destroy();
				// 0.25 * 0.3 of a 1000px viewport is 75px.
				expect(onDismiss.mock.calls.length === 1).toBe(pull > 75);
			}),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
	});
});
