import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dragSurface, type DragSurfaceOptions } from '../../src/lib/actions/dragSurface';
import { SHEET_TRANSITION } from '../../src/lib/actions/dragSnapMath';
import { BODY_DRAG_SLOP } from '../../src/lib/actions/sheetBodyDrag';
import { REDUCED_MOTION_QUERY, type MotionEnvironment } from '../../src/lib/actions/reducedMotion';

/**
 * Deferred (body) drags: a press accepted by canStartAfterSlop arms a candidate
 * that only becomes a drag once it moves down past the slop with its scroller at
 * the top. Driven through dispatched pointer events against a 1000px viewport.
 */

let now = 0;

beforeEach(() => {
	now = 0;
	vi.spyOn(performance, 'now').mockImplementation(() => now);
	// Run the entry frame at once, so --sheet-y sits at its detent after mount.
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
		cb(0);
		return 0;
	});
	Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('data-reduced-motion');
	document.body.innerHTML = '';
});

interface Fixture {
	sheet: HTMLElement;
	handle: HTMLElement;
	body: HTMLElement;
	field: HTMLInputElement;
	capture: ReturnType<typeof vi.fn>;
	release: ReturnType<typeof vi.fn>;
	onDismiss: ReturnType<typeof vi.fn>;
	onSnap: ReturnType<typeof vi.fn>;
	action: ReturnType<typeof dragSurface>;
}

/** A sheet with a handle (immediate drags) and a body (deferred drags) containing a field. */
/** Options to override; `undefined` removes a default, which exact optional types would refuse. */
type Overrides = { [K in keyof DragSurfaceOptions]?: DragSurfaceOptions[K] | undefined };

function mount(over: Overrides = {}): Fixture {
	const sheet = document.createElement('div');
	const handle = document.createElement('div');
	handle.className = 'handle';
	const body = document.createElement('div');
	body.className = 'body';
	const field = document.createElement('input');
	body.appendChild(field);
	sheet.append(handle, body);
	document.body.appendChild(sheet);
	const capture = vi.fn();
	const release = vi.fn();
	Object.assign(sheet, { setPointerCapture: capture, releasePointerCapture: release });
	const onDismiss = vi.fn();
	const onSnap = vi.fn();
	const action = dragSurface(sheet, {
		detents: [0.5, 0.9],
		initial: 0,
		onDismiss,
		onSnap,
		canStart: (e) => (e.target as Element).closest('.handle') !== null,
		canStartAfterSlop: (e) => {
			const t = e.target as Element;
			return t.closest('.body') !== null && t.closest('input') === null;
		},
		...over
	} as DragSurfaceOptions);
	return { sheet, handle, body, field, capture, release, onDismiss, onSnap, action };
}

function fire(target: Element, type: string, init: { x?: number; y: number; id?: number }) {
	const ev = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(ev, { pointerId: init.id ?? 1, button: 0, clientX: init.x ?? 0, clientY: init.y });
	target.dispatchEvent(ev);
}

const y = (el: HTMLElement) => el.style.getPropertyValue('--sheet-y');

/** Make `el` a vertical scroller with the given offset. */
function scrolled(el: HTMLElement, top: number) {
	el.style.overflowY = 'auto';
	Object.defineProperty(el, 'scrollHeight', { value: 2000, configurable: true });
	Object.defineProperty(el, 'clientHeight', { value: 500, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: top, configurable: true, writable: true });
}

function reducedEnv(on: boolean): MotionEnvironment {
	return { matchMedia: (q) => ({ matches: on && q === REDUCED_MOTION_QUERY }), root: null };
}

describe('dragSurface body candidate', () => {
	it('neither captures the pointer nor moves the sheet inside the slop', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 500 + BODY_DRAG_SLOP - 1 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('leaves a plain tap alone: no capture, no move, no callbacks', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointerup', { y: 500 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(f.release).not.toHaveBeenCalled();
		expect(f.onSnap).not.toHaveBeenCalled();
		expect(f.onDismiss).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('captures the pointer once it has moved down past the slop', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 500 + BODY_DRAG_SLOP });
		expect(f.capture).toHaveBeenCalledTimes(1);
		expect(f.capture).toHaveBeenCalledWith(1);
	});

	it('measures from where the drag started, so the sheet does not jump by the slop', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 510 });
		expect(y(f.sheet)).toBe('50vh');
		fire(f.body, 'pointermove', { y: 610 });
		expect(y(f.sheet)).toBe('60vh');
		expect(f.sheet.style.transition).toBe('none');
	});

	it('dismisses once when a started body drag is released past the threshold', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 400 });
		fire(f.body, 'pointermove', { y: 410 });
		now = 1000;
		fire(f.body, 'pointermove', { y: 710 });
		fire(f.body, 'pointerup', { y: 710 });
		expect(f.onDismiss).toHaveBeenCalledTimes(1);
		expect(f.onSnap).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('100vh');
		expect(f.release).toHaveBeenCalledWith(1);
	});

	it('dismisses on a downward flick from the body', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 400 });
		fire(f.body, 'pointermove', { y: 410 });
		now = 10;
		fire(f.body, 'pointermove', { y: 430 });
		fire(f.body, 'pointerup', { y: 430 });
		expect(f.onDismiss).toHaveBeenCalledTimes(1);
	});

	it('snaps back without dismissing after a short, slow body drag', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 400 });
		fire(f.body, 'pointermove', { y: 410 });
		now = 1000;
		fire(f.body, 'pointermove', { y: 460 });
		fire(f.body, 'pointerup', { y: 460 });
		expect(f.onDismiss).not.toHaveBeenCalled();
		expect(f.onSnap).toHaveBeenCalledWith(0, 0.5);
		expect(y(f.sheet)).toBe('50vh');
		expect(f.sheet.style.transition).toBe(SHEET_TRANSITION);
	});

	it('rejects an upward first move for the rest of the gesture', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 480 });
		fire(f.body, 'pointermove', { y: 900 });
		fire(f.body, 'pointerup', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(f.onDismiss).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('rejects a mostly horizontal first move for the rest of the gesture', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { x: 100, y: 500 });
		fire(f.body, 'pointermove', { x: 130, y: 510 });
		fire(f.body, 'pointermove', { x: 130, y: 900 });
		fire(f.body, 'pointerup', { x: 130, y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(f.onDismiss).not.toHaveBeenCalled();
	});

	it('rejects when the body is scrolled down', () => {
		const f = mount();
		scrolled(f.body, 120);
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		fire(f.body, 'pointerup', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(f.onDismiss).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('reads the scroll offset when it decides, not on the press', () => {
		const f = mount();
		scrolled(f.body, 0);
		fire(f.body, 'pointerdown', { y: 500 });
		f.body.scrollTop = 40;
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});

	it('starts when the scrollable body is at the top', () => {
		const f = mount();
		scrolled(f.body, 0);
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 520 });
		expect(f.capture).toHaveBeenCalledTimes(1);
	});

	it('rejects inside a nested scroller at its top when an outer one is scrolled', () => {
		const f = mount();
		const inner = document.createElement('div');
		f.body.appendChild(inner);
		scrolled(f.body, 200);
		scrolled(inner, 0);
		fire(inner, 'pointerdown', { y: 500 });
		fire(inner, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});

	it('never arms on a press canStartAfterSlop refuses', () => {
		const f = mount();
		fire(f.field, 'pointerdown', { y: 500 });
		fire(f.field, 'pointermove', { y: 900 });
		fire(f.field, 'pointerup', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(f.onDismiss).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('ignores moves from another pointer while a candidate waits', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500, id: 1 });
		fire(f.body, 'pointermove', { y: 900, id: 2 });
		expect(f.capture).not.toHaveBeenCalled();
		fire(f.body, 'pointermove', { y: 520, id: 1 });
		expect(f.capture).toHaveBeenCalledWith(1);
	});

	it('forgets the candidate on release, so a later move cannot start a drag', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointerup', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});

	it('forgets the candidate on pointercancel without moving the sheet', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointercancel', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('snaps back and stays open on pointercancel mid body drag', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 400 });
		fire(f.body, 'pointermove', { y: 410 });
		fire(f.body, 'pointermove', { y: 800 });
		expect(y(f.sheet)).toBe('89vh');
		fire(f.body, 'pointercancel', { y: 800 });
		expect(y(f.sheet)).toBe('50vh');
		expect(f.onDismiss).not.toHaveBeenCalled();
		fire(f.body, 'pointerup', { y: 800 });
		expect(f.onDismiss).not.toHaveBeenCalled();
	});

	it('does not arm when the action is disabled', () => {
		const f = mount({ disabled: true });
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});

	it('does not arm for a secondary button', () => {
		const f = mount();
		const ev = new Event('pointerdown', { bubbles: true });
		Object.assign(ev, { pointerId: 1, button: 2, clientX: 0, clientY: 500 });
		f.body.dispatchEvent(ev);
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});

	it('does not arm without canStartAfterSlop: the body stays inert as before', () => {
		const f = mount({ canStartAfterSlop: undefined });
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('honours a custom dragSlop', () => {
		const f = mount({ dragSlop: 30 });
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 520 });
		expect(f.capture).not.toHaveBeenCalled();
		fire(f.body, 'pointermove', { y: 530 });
		expect(f.capture).toHaveBeenCalledTimes(1);
	});

	it('keeps an immediate handle drag starting on the press, in both directions', () => {
		const f = mount();
		fire(f.handle, 'pointerdown', { y: 500 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		fire(f.handle, 'pointermove', { y: 400 });
		expect(y(f.sheet)).toBe('40vh');
	});

	it('does not arm a body candidate while a handle drag is in progress', () => {
		const f = mount();
		fire(f.handle, 'pointerdown', { y: 500, id: 1 });
		fire(f.body, 'pointerdown', { y: 500, id: 2 });
		fire(f.body, 'pointermove', { y: 900, id: 2 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		expect(f.capture).toHaveBeenCalledWith(1);
	});

	it('moves between detents downward when it cannot dismiss', () => {
		const f = mount({ onDismiss: undefined, initial: 1 });
		fire(f.body, 'pointerdown', { y: 200 });
		fire(f.body, 'pointermove', { y: 210 });
		now = 1000;
		fire(f.body, 'pointermove', { y: 560 });
		fire(f.body, 'pointerup', { y: 560 });
		expect(f.onSnap).toHaveBeenLastCalledWith(0, 0.5);
	});

	it('stops listening once destroyed', () => {
		const f = mount();
		f.action.destroy();
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 900 });
		expect(f.capture).not.toHaveBeenCalled();
	});
});

describe('dragSurface reduced motion', () => {
	it('writes transition none for the snap back under the media query', () => {
		const f = mount({ env: reducedEnv(true) });
		fire(f.handle, 'pointerdown', { y: 500 });
		now = 1000;
		fire(f.handle, 'pointermove', { y: 550 });
		fire(f.handle, 'pointerup', { y: 550 });
		expect(y(f.sheet)).toBe('50vh');
		expect(f.sheet.style.transition).toBe('none');
	});

	it('writes transition none for a body drag snap back and a cancel', () => {
		const f = mount({ env: reducedEnv(true) });
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 520 });
		fire(f.body, 'pointermove', { y: 560 });
		fire(f.body, 'pointercancel', { y: 560 });
		expect(y(f.sheet)).toBe('50vh');
		expect(f.sheet.style.transition).toBe('none');
	});

	it('writes transition none for the dismiss move', () => {
		const f = mount({ env: reducedEnv(true) });
		fire(f.handle, 'pointerdown', { y: 400 });
		fire(f.handle, 'pointerup', { y: 900 });
		expect(f.onDismiss).toHaveBeenCalledTimes(1);
		expect(f.sheet.style.transition).toBe('none');
	});

	it('writes transition none for the entry frame and for update()', () => {
		const f = mount({ env: reducedEnv(true) });
		expect(f.sheet.style.transition).toBe('none');
		f.action.update({ detents: [0.5, 0.9], initial: 1, env: reducedEnv(true) });
		expect(parseFloat(y(f.sheet))).toBeCloseTo(10, 9);
		expect(f.sheet.style.transition).toBe('none');
	});

	it('honours data-reduced-motion="true" on the root of the running page by default', () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		const f = mount();
		fire(f.handle, 'pointerdown', { y: 500 });
		fire(f.handle, 'pointerup', { y: 550 });
		expect(f.sheet.style.transition).toBe('none');
	});

	it('animates when neither signal is on', () => {
		const f = mount({ env: reducedEnv(false) });
		expect(f.sheet.style.transition).toBe(SHEET_TRANSITION);
		fire(f.handle, 'pointerdown', { y: 500 });
		fire(f.handle, 'pointerup', { y: 550 });
		expect(f.sheet.style.transition).toBe(SHEET_TRANSITION);
	});

	it('follows a preference that changes after the action was attached', () => {
		let reduced = false;
		const env: MotionEnvironment = { matchMedia: () => ({ matches: reduced }), root: null };
		const f = mount({ env });
		expect(f.sheet.style.transition).toBe(SHEET_TRANSITION);
		reduced = true;
		fire(f.handle, 'pointerdown', { y: 500 });
		fire(f.handle, 'pointerup', { y: 550 });
		expect(f.sheet.style.transition).toBe('none');
	});
});

describe('dragSurface body candidate horizontal travel', () => {
	it('rejects a press that moves mostly sideways, and never captures or moves the sheet', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { x: 200, y: 500 });
		fire(f.body, 'pointermove', { x: 260, y: 520 });
		// The gesture is given back for good, so a later downward move does not start it.
		fire(f.body, 'pointermove', { x: 260, y: 600 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});

	it('starts when the move is down 30 with only 5px of sideways drift', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { x: 200, y: 500 });
		fire(f.body, 'pointermove', { x: 205, y: 530 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		fire(f.body, 'pointermove', { x: 205, y: 630 });
		expect(y(f.sheet)).toBe('60vh');
	});

	it('starts at down 30 and sideways 29', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { x: 200, y: 500 });
		fire(f.body, 'pointermove', { x: 229, y: 530 });
		expect(f.capture).toHaveBeenCalledTimes(1);
	});

	it('rejects at down 30 and sideways 31', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { x: 200, y: 500 });
		fire(f.body, 'pointermove', { x: 231, y: 530 });
		expect(f.capture).not.toHaveBeenCalled();
		expect(y(f.sheet)).toBe('50vh');
	});
});

describe('dragSurface body candidate hand-off', () => {
	it('does not report the starting move as a drag, then measures from it', () => {
		const onDrag = vi.fn();
		const f = mount({ onDrag });
		fire(f.body, 'pointerdown', { y: 500 });
		fire(f.body, 'pointermove', { y: 510 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		expect(onDrag).not.toHaveBeenCalled();
		fire(f.body, 'pointermove', { y: 610 });
		expect(onDrag).toHaveBeenCalledTimes(1);
		expect(onDrag.mock.calls[0]![0]).toBe(100);
		expect(onDrag.mock.calls[0]![1]).toBeCloseTo(0.4, 10);
	});
});

describe('dragSurface body candidate and other pointers', () => {
	it('keeps an armed candidate when another pointer lifts', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500, id: 1 });
		fire(f.body, 'pointerup', { y: 500, id: 2 });
		fire(f.body, 'pointermove', { y: 510, id: 1 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		expect(f.capture).toHaveBeenCalledWith(1);
		fire(f.body, 'pointermove', { y: 610, id: 1 });
		expect(y(f.sheet)).toBe('60vh');
	});

	it('keeps an armed candidate when another pointer is cancelled', () => {
		const f = mount();
		fire(f.body, 'pointerdown', { y: 500, id: 1 });
		fire(f.body, 'pointercancel', { y: 500, id: 2 });
		fire(f.body, 'pointermove', { y: 510, id: 1 });
		expect(f.capture).toHaveBeenCalledTimes(1);
		expect(f.capture).toHaveBeenCalledWith(1);
		fire(f.body, 'pointermove', { y: 610, id: 1 });
		expect(y(f.sheet)).toBe('60vh');
	});
});
