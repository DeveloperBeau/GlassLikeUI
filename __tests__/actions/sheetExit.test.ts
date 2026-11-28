import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	startSheetExit,
	prefersReducedMotion,
	browserMotionEnvironment,
	SHEET_CLOSED_Y,
	SHEET_EXIT_FALLBACK_MS,
	REDUCED_MOTION_QUERY,
	type MotionEnvironment
} from '../../src/lib/actions/sheetExit';
import { SHEET_TRANSITION } from '../../src/lib/actions/dragSnap';

const FUZZ_SEED = 20260615;

/** A motion environment double: no real matchMedia or document needed. */
function env(over: { media?: boolean; attr?: string | null; noMedia?: boolean; noRoot?: boolean } = {}): MotionEnvironment {
	return {
		matchMedia: over.noMedia ? undefined : (query) => ({ matches: query === REDUCED_MOTION_QUERY && !!over.media }),
		root: over.noRoot ? undefined : { getAttribute: (name) => (name === 'data-reduced-motion' ? (over.attr ?? null) : null) }
	};
}

function transitionEnd(el: HTMLElement, propertyName = 'transform', target: EventTarget = el) {
	const ev = new Event('transitionend', { bubbles: true });
	Object.assign(ev, { propertyName });
	Object.defineProperty(ev, 'target', { value: target });
	el.dispatchEvent(ev);
}

describe('constants', () => {
	it('closes to 100vh', () => {
		expect(SHEET_CLOSED_Y).toBe('100vh');
	});

	it('waits a little longer than the 0.4s spring before giving up on transitionend', () => {
		expect(SHEET_EXIT_FALLBACK_MS).toBeGreaterThan(400);
		expect(SHEET_EXIT_FALLBACK_MS).toBeLessThanOrEqual(1000);
	});

	it('asks the standard reduced-motion media query', () => {
		expect(REDUCED_MOTION_QUERY).toBe('(prefers-reduced-motion: reduce)');
	});
});

describe('prefersReducedMotion', () => {
	it('is false with no preference', () => {
		expect(prefersReducedMotion(env())).toBe(false);
	});

	it('is true when the media query matches', () => {
		expect(prefersReducedMotion(env({ media: true }))).toBe(true);
	});

	it('is true when the root carries data-reduced-motion="true"', () => {
		expect(prefersReducedMotion(env({ attr: 'true' }))).toBe(true);
	});

	it.each(['false', '', 'TRUE', '1', 'yes'])('ignores data-reduced-motion=%j', (value) => {
		expect(prefersReducedMotion(env({ attr: value }))).toBe(false);
	});

	it('survives a missing matchMedia (jsdom, old browsers)', () => {
		expect(prefersReducedMotion(env({ noMedia: true }))).toBe(false);
		expect(prefersReducedMotion(env({ noMedia: true, attr: 'true' }))).toBe(true);
	});

	it('survives a missing root', () => {
		expect(prefersReducedMotion(env({ noRoot: true }))).toBe(false);
		expect(prefersReducedMotion(env({ noRoot: true, media: true }))).toBe(true);
	});

	it('asks for the reduced-motion query and nothing else', () => {
		const matchMedia = vi.fn(() => ({ matches: false }));
		prefersReducedMotion({ matchMedia, root: null });
		expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
	});

	it('does not accept a truthy but non-boolean match', () => {
		const odd = { matchMedia: () => ({ matches: 'yes' as unknown as boolean }), root: null };
		expect(prefersReducedMotion(odd)).toBe(false);
	});

	it(`is true exactly when either signal is on (seed ${FUZZ_SEED})`, () => {
		fc.assert(
			fc.property(fc.boolean(), fc.constantFrom('true', 'false', '', null, 'TRUE'), (media, attr) => {
				expect(prefersReducedMotion(env({ media, attr }))).toBe(media || attr === 'true');
			}),
			{ seed: FUZZ_SEED, numRuns: 200 }
		);
	});

	describe('browserMotionEnvironment', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
			if (typeof document !== 'undefined') {
				document.documentElement.removeAttribute('data-reduced-motion');
			}
		});

		it('reads the real document root', () => {
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			expect(prefersReducedMotion(browserMotionEnvironment())).toBe(true);
			document.documentElement.removeAttribute('data-reduced-motion');
			expect(prefersReducedMotion(browserMotionEnvironment())).toBe(false);
		});

		it('delegates to window.matchMedia when it exists', () => {
			const matchMedia = vi.fn((q: string) => ({ matches: q === REDUCED_MOTION_QUERY }));
			vi.stubGlobal('matchMedia', matchMedia);
			Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true });
			expect(prefersReducedMotion(browserMotionEnvironment())).toBe(true);
			expect(matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_QUERY);
			// @ts-expect-error cleanup of the stub
			delete window.matchMedia;
		});

		it('has no matchMedia when the browser lacks it', () => {
			expect(browserMotionEnvironment().matchMedia).toBeUndefined();
		});

		it('has no matchMedia and no root when there is no window and no document', () => {
			vi.stubGlobal('window', undefined);
			vi.stubGlobal('document', undefined);
			const e = browserMotionEnvironment();
			expect(e.matchMedia).toBeUndefined();
			expect(e.root).toBeUndefined();
			expect(prefersReducedMotion(e)).toBe(false);
		});

		it('is safe with a window but no document', () => {
			vi.stubGlobal('document', undefined);
			expect(browserMotionEnvironment().root).toBeUndefined();
		});

		it('is safe with a document but no window', () => {
			const root = document.documentElement;
			vi.stubGlobal('window', undefined);
			const e = browserMotionEnvironment();
			expect(e.matchMedia).toBeUndefined();
			expect(e.root).toBe(root);
		});
	});
});

describe('startSheetExit', () => {
	let el: HTMLElement;

	beforeEach(() => {
		vi.useFakeTimers();
		el = document.createElement('div');
		el.style.setProperty('--sheet-y', '50vh');
		document.body.appendChild(el);
	});

	afterEach(() => {
		vi.useRealTimers();
		document.body.innerHTML = '';
	});

	it('slides the sheet to 100vh with the reduced-motion aware transition', () => {
		startSheetExit({ element: el, onDone: vi.fn(), env: env() });
		expect(el.style.getPropertyValue('--sheet-y')).toBe('100vh');
		expect(el.style.transition).toBe(SHEET_TRANSITION);
	});

	it('does not finish before the transition ends', () => {
		const onDone = vi.fn();
		startSheetExit({ element: el, onDone, env: env() });
		vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS - 1);
		expect(onDone).not.toHaveBeenCalled();
	});

	it('finishes once on the transform transitionend', () => {
		const onDone = vi.fn();
		startSheetExit({ element: el, onDone, env: env() });
		transitionEnd(el);
		expect(onDone).toHaveBeenCalledTimes(1);
		// the fallback timer was cleared and the listener removed
		transitionEnd(el);
		vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS * 2);
		expect(onDone).toHaveBeenCalledTimes(1);
	});

	it('ignores transitionend for other properties', () => {
		const onDone = vi.fn();
		startSheetExit({ element: el, onDone, env: env() });
		transitionEnd(el, 'opacity');
		transitionEnd(el, 'visibility');
		expect(onDone).not.toHaveBeenCalled();
	});

	it('ignores a transitionend bubbling up from a child', () => {
		const onDone = vi.fn();
		const child = document.createElement('div');
		el.appendChild(child);
		startSheetExit({ element: el, onDone, env: env() });
		transitionEnd(el, 'transform', child);
		expect(onDone).not.toHaveBeenCalled();
	});

	it('falls back to a timer when transitionend never fires', () => {
		const onDone = vi.fn();
		startSheetExit({ element: el, onDone, env: env() });
		vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS);
		expect(onDone).toHaveBeenCalledTimes(1);
	});

	it('finishes once even if the event and the timer both fire', () => {
		const onDone = vi.fn();
		startSheetExit({ element: el, onDone, env: env() });
		vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS);
		transitionEnd(el);
		expect(onDone).toHaveBeenCalledTimes(1);
	});

	describe('reduced motion', () => {
		it.each([
			['the media query', { media: true }],
			['data-reduced-motion', { attr: 'true' }]
		])('finishes immediately, with no animation, for %s', (_label, over) => {
			const onDone = vi.fn();
			startSheetExit({ element: el, onDone, env: env(over) });
			expect(onDone).toHaveBeenCalledTimes(1);
			// untouched: nothing slid, nothing waits on a timer
			expect(el.style.getPropertyValue('--sheet-y')).toBe('50vh');
			expect(el.style.transition).toBe('');
			expect(vi.getTimerCount()).toBe(0);
		});

		it('returns a handle whose cancel is harmless', () => {
			const handle = startSheetExit({ element: el, onDone: vi.fn(), env: env({ media: true }) });
			expect(() => handle.cancel()).not.toThrow();
			expect(el.style.getPropertyValue('--sheet-y')).toBe('50vh');
		});
	});

	describe('cancel', () => {
		it('slides back to where the sheet was', () => {
			const onDone = vi.fn();
			const exit = startSheetExit({ element: el, onDone, env: env() });
			exit.cancel();
			expect(el.style.getPropertyValue('--sheet-y')).toBe('50vh');
			expect(el.style.transition).toBe(SHEET_TRANSITION);
			vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS * 2);
			transitionEnd(el);
			expect(onDone).not.toHaveBeenCalled();
		});

		it('slides back to restoreY when given one', () => {
			el.style.setProperty('--sheet-y', '100vh');
			const exit = startSheetExit({ element: el, onDone: vi.fn(), restoreY: '40vh', env: env() });
			exit.cancel();
			expect(el.style.getPropertyValue('--sheet-y')).toBe('40vh');
		});

		it('does nothing once the exit has finished', () => {
			const onDone = vi.fn();
			const exit = startSheetExit({ element: el, onDone, env: env() });
			transitionEnd(el);
			exit.cancel();
			expect(el.style.getPropertyValue('--sheet-y')).toBe('100vh');
		});

		it('clears the timer and listener', () => {
			const remove = vi.spyOn(el, 'removeEventListener');
			const exit = startSheetExit({ element: el, onDone: vi.fn(), env: env() });
			exit.cancel();
			expect(vi.getTimerCount()).toBe(0);
			expect(remove).toHaveBeenCalledWith('transitionend', expect.any(Function));
		});

		it('removes its listener when the exit finishes too', () => {
			const remove = vi.spyOn(el, 'removeEventListener');
			startSheetExit({ element: el, onDone: vi.fn(), env: env() });
			transitionEnd(el);
			expect(remove).toHaveBeenCalledWith('transitionend', expect.any(Function));
		});

		it('can be called twice', () => {
			const exit = startSheetExit({ element: el, onDone: vi.fn(), env: env() });
			exit.cancel();
			el.style.setProperty('--sheet-y', '70vh');
			exit.cancel();
			expect(el.style.getPropertyValue('--sheet-y')).toBe('70vh');
		});
	});

	it(`always finishes exactly once, whichever signal comes first (seed ${FUZZ_SEED})`, () => {
		fc.assert(
			fc.property(
				fc.array(fc.constantFrom('end', 'other', 'tick', 'late'), { minLength: 1, maxLength: 8 }),
				(events) => {
					const node = document.createElement('div');
					const onDone = vi.fn();
					startSheetExit({ element: node, onDone, env: env() });
					for (const e of events) {
						if (e === 'end') transitionEnd(node);
						else if (e === 'other') transitionEnd(node, 'opacity');
						else if (e === 'tick') vi.advanceTimersByTime(100);
						else vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS);
					}
					vi.advanceTimersByTime(SHEET_EXIT_FALLBACK_MS);
					expect(onDone).toHaveBeenCalledTimes(1);
				}
			),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
	});
});
