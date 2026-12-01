import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import { fitFocusRing, isRingClipped, type Edges } from '../../src/lib/actions/focusRingFit';

/**
 * An outset ring is cut off when a clipping ancestor leaves it no room. jsdom
 * has no layout, so the boxes are stubbed.
 */

const FUZZ_SEED = 20261201;
const edges = (top: number, right: number, bottom: number, left: number): Edges => ({
	top,
	right,
	bottom,
	left
});
const WIDE = edges(-1000, 1000, 1000, -1000);

describe('isRingClipped', () => {
	const box = edges(100, 200, 140, 100);

	it('is false with no clipping box', () => {
		expect(isRingClipped(box, [], 4)).toBe(false);
	});

	it('is false when every side has just enough room', () => {
		expect(isRingClipped(box, [edges(96, 204, 144, 96)], 4)).toBe(false);
	});

	it.each([
		['top', edges(97, 204, 144, 96)],
		['right', edges(96, 203, 144, 96)],
		['bottom', edges(96, 204, 143, 96)],
		['left', edges(96, 204, 144, 97)]
	])('is true when the %s side is a pixel short', (_side, clip) => {
		expect(isRingClipped(box, [clip], 4)).toBe(true);
	});

	it('forgives less than half a pixel of rounding', () => {
		expect(isRingClipped(box, [edges(96.4, 203.6, 143.6, 96.4)], 4)).toBe(false);
		expect(isRingClipped(box, [edges(96.6, 204, 144, 96)], 4)).toBe(true);
		expect(isRingClipped(box, [edges(96, 203.4, 144, 96)], 4)).toBe(true);
		expect(isRingClipped(box, [edges(96, 204, 143.4, 96)], 4)).toBe(true);
		expect(isRingClipped(box, [edges(96, 204, 144, 96.6)], 4)).toBe(true);
	});

	it.each([
		['top', edges(96.5, 204, 144, 96)],
		['right', edges(96, 203.5, 144, 96)],
		['bottom', edges(96, 204, 143.5, 96)],
		['left', edges(96, 204, 144, 96.5)]
	])('still allows the %s side exactly half a pixel short', (_side, clip) => {
		expect(isRingClipped(box, [clip], 4)).toBe(false);
	});

	it('looks at every clipping box, not only the nearest', () => {
		expect(isRingClipped(box, [WIDE, edges(100, 204, 144, 96)], 4)).toBe(true);
	});

	it(`is true exactly when some side has less room than the ring reaches (seed ${FUZZ_SEED})`, () => {
		const room = fc.integer({ min: 0, max: 12 });
		fc.assert(
			fc.property(
				fc.tuple(room, room, room, room),
				fc.integer({ min: 1, max: 8 }),
				([top, right, bottom, left], reach) => {
					const clip = edges(box.top - top, box.right + right, box.bottom + bottom, box.left - left);
					expect(isRingClipped(box, [clip], reach)).toBe(Math.min(top, right, bottom, left) < reach);
				}
			),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
	});
});

describe('fitFocusRing', () => {
	let frames: FrameRequestCallback[] = [];
	const cancelled: number[] = [];

	afterEach(() => {
		frames = [];
		cancelled.length = 0;
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		document.body.innerHTML = '';
		});

	function rect(element: Element, box: Edges) {
		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ ...box } as DOMRect);
	}

	/** A button at 100..200 x 100..140 inside a container with the given inner box. */
	function setup(options: {
		overflow?: string;
		outline?: string;
		offset?: string;
		inner?: { left: number; top: number; width: number; height: number; border?: number };
		/** Computed styles to add, by element id. */
		styles?: Partial<Record<'b' | 'mid' | 'clip', Partial<CSSStyleDeclaration>>>;
	} = {}) {
		let issued = 0;
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			frames.push(callback);
			return ++issued;
		});
		vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id));
		const {
			overflow = 'overflow: hidden',
			outline = '2px solid',
			offset = '2px',
			inner = { left: 100, top: 100, width: 100, height: 40 },
			styles
		} = options;
		document.body.innerHTML = '<div id="clip"><div id="mid"><button id="b">b</button></div></div>';
		const clip = document.getElementById('clip')!;
		const button = document.getElementById('b') as HTMLButtonElement;
		// jsdom computes neither outline longhands nor the overflow shorthand.
		const [width, style] = outline.split(' ') as [string, string];
		const axis = (name: string) =>
			overflow.startsWith('overflow:') || overflow.startsWith(`overflow-${name}:`)
				? overflow.split(': ')[1]!
				: 'visible';
		const drawn = { outlineStyle: style };
		vi.spyOn(window, 'getComputedStyle').mockImplementation(
			(element) =>
				({
					...(element === button
						? { outlineStyle: drawn.outlineStyle, outlineWidth: width, outlineOffset: offset }
						: element === clip
							? { overflowX: axis('x'), overflowY: axis('y') }
							: element === document.body
								? { overflowX: 'hidden', overflowY: 'hidden' }
								: { overflowX: '', overflowY: '' }),
					position: 'static',
					transform: 'none',
					perspective: 'none',
					filter: 'none',
					backdropFilter: 'none',
					contain: 'none',
					willChange: 'auto',
					...styles?.[element.id as 'b']
				}) as unknown as CSSStyleDeclaration
		);
		const border = inner.border ?? 0;
		rect(button, edges(100, 200, 140, 100));
		rect(clip, edges(inner.top - border, 0, 0, inner.left - border));
		for (const [name, value] of Object.entries({
			clientLeft: border,
			clientTop: border,
			clientWidth: inner.width,
			clientHeight: inner.height
		})) {
			Object.defineProperty(clip, name, { value, configurable: true });
		}
		return { clip, button, drawn };
	}

	const flush = () => frames.splice(0).forEach((callback) => callback(0));
	const marked = (element: Element) => element.getAttribute('data-focus-ring');

	it('marks a flush part inset once it has focus', () => {
		const { button } = setup();
		fitFocusRing(button);
		button.focus();
		expect(marked(button)).toBeNull();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it('leaves a part with room around it', () => {
		const { button } = setup({ inner: { left: 90, top: 90, width: 120, height: 60 } });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it('measures the clipping box inside its borders', () => {
		// The border box has room; the 6px border takes it away.
		const { button } = setup({ inner: { left: 98, top: 98, width: 104, height: 44, border: 6 } });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it.each([
		['a visible ancestor', 'overflow: visible'],
		['no overflow set', '']
	])('ignores %s', (_name, overflow) => {
		const { button } = setup({ overflow });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it.each([
		['across', 'overflow-x: clip', { left: 100, top: 0, width: 100, height: 900 }],
		['down', 'overflow-y: auto', { left: 0, top: 100, width: 900, height: 40 }]
	])('counts a box that clips only %s on that axis', (_name, overflow, inner) => {
		const { button } = setup({ overflow, inner });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it.each([
		['across', 'overflow-x: clip', { left: 90, top: 100, width: 120, height: 40 }],
		['down', 'overflow-y: clip', { left: 100, top: 90, width: 100, height: 60 }]
	])('ignores the other axis of a box that clips only %s', (_name, overflow, inner) => {
		const { button } = setup({ overflow, inner });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	// Only one edge is tight, and only once the border is taken off it.
	it.each([
		['left', { left: 98, top: 80, width: 200, height: 100, border: 6 }],
		['top', { left: 80, top: 98, width: 200, height: 100, border: 6 }]
	])('adds the border to the %s edge of the clipping box', (_side, inner) => {
		const { button } = setup({ inner });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it.each([
		['height', { left: 100, top: 100, width: 100, height: 0 }],
		['width', { left: 100, top: 100, width: 0, height: 40 }]
	])('counts a clipping ancestor collapsed to no %s', (_side, inner) => {
		const { button } = setup({ inner });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it('does not mark a part already cut off whose ring does not stick out', () => {
		const { button } = setup({
			offset: '-2px',
			inner: { left: 150, top: 120, width: 20, height: 10 }
		});
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it('clears a mark left from before when the part takes focus again', () => {
		const { button } = setup({ inner: { left: 90, top: 90, width: 120, height: 60 } });
		fitFocusRing(button);
		button.setAttribute('data-focus-ring', 'inset');
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it('ignores a clipping ancestor with no box of its own', () => {
		const { button } = setup({ inner: { left: 0, top: 0, width: 0, height: 0 } });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it('leaves the page itself out', () => {
		const { button } = setup({ overflow: '' });
		Object.defineProperty(document.body, 'clientWidth', { value: 1, configurable: true });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
		delete (document.body as unknown as Record<string, unknown>)['clientWidth'];
	});

	it.each([
		['no outline is drawn', { outline: '2px none' }],
		['the ring is already inside', { offset: '-2px' }],
		['the ring is further inside', { offset: '-6px' }]
	])('does nothing when %s', (_name, options) => {
		const { button } = setup(options);
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
	});

	it('counts the width of a ring with a negative offset that still sticks out', () => {
		const { button } = setup({ outline: '4px solid', offset: '-1px' });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBe('inset');
	});

	it('drops the mark and any pending frame on blur', () => {
		const { button } = setup();
		fitFocusRing(button);
		button.focus();
		flush();
		button.blur();
		expect(marked(button)).toBeNull();
		button.focus();
		button.blur();
		expect(cancelled).toContain(2);
	});

	it('marks another element when the ring is drawn on one', () => {
		const { button } = setup();
		const input = document.createElement('input');
		button.before(input);
		fitFocusRing(input, () => button);
		input.focus();
		flush();
		expect(marked(button)).toBe('inset');
		expect(marked(input)).toBeNull();
		input.blur();
		expect(marked(button)).toBeNull();
	});

	it('does nothing when there is no element to draw on', () => {
		const { button } = setup();
		fitFocusRing(button, () => null);
		button.focus();
		expect(() => flush()).not.toThrow();
		expect(window.getComputedStyle).not.toHaveBeenCalled();
		expect(() => button.blur()).not.toThrow();
		expect(marked(button)).toBeNull();
	});

	it('measures at once where there are no animation frames', () => {
		const { button } = setup();
		vi.stubGlobal('requestAnimationFrame', undefined);
		vi.stubGlobal('cancelAnimationFrame', undefined);
		fitFocusRing(button);
		button.focus();
		expect(marked(button)).toBe('inset');
		expect(() => button.blur()).not.toThrow();
	});

	const press = (element: Element) =>
		element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));

	// A click focuses without showing a ring. The key press after it shows one,
	// and sends no second focus event.
	it('measures again on a key press that brings the ring out', () => {
		const { button, drawn } = setup({ outline: '2px none' });
		fitFocusRing(button);
		button.focus();
		flush();
		expect(marked(button)).toBeNull();
		drawn.outlineStyle = 'solid';
		press(button);
		flush();
		expect(marked(button)).toBe('inset');
	});

	it('leaves a mark alone on later key presses', () => {
		const { button } = setup();
		fitFocusRing(button);
		button.focus();
		flush();
		press(button);
		expect(frames).toEqual([]);
		expect(marked(button)).toBe('inset');
	});

	it('keeps one measurement pending however many keys arrive', () => {
		const { button } = setup();
		fitFocusRing(button);
		button.focus();
		press(button);
		press(button);
		expect(cancelled).toEqual([1, 2]);
	});

	// The element that draws the ring can be gone by the time a key arrives.
	it('does nothing on a key press when there is no element to draw on', () => {
		const { button } = setup();
		const errors: unknown[] = [];
		const onError = (event: ErrorEvent) => errors.push(event.error);
		window.addEventListener('error', onError);
		fitFocusRing(button, () => null);
		press(button);
		window.removeEventListener('error', onError);
		expect(errors).toEqual([]);
		// The measurement it schedules finds nothing to mark.
		expect(() => flush()).not.toThrow();
		expect(marked(button)).toBeNull();
	});

	it('ignores key presses once destroyed', () => {
		const { button } = setup();
		fitFocusRing(button)();
		press(button);
		expect(frames).toEqual([]);
	});

	describe('a fixed part', () => {
		const fit = (styles: NonNullable<Parameters<typeof setup>[0]>['styles']) => {
			const { button } = setup(styles ? { styles } : {});
			fitFocusRing(button);
			button.focus();
			flush();
			return marked(button);
		};

		it('is not clipped by the overflow of an ordinary ancestor', () => {
			expect(fit({ b: { position: 'fixed' } })).toBeNull();
		});

		it('takes the same way out when an ancestor is the fixed one', () => {
			expect(fit({ mid: { position: 'fixed' } })).toBeNull();
		});

		it.each<[string, Partial<CSSStyleDeclaration>]>([
			['a transform', { transform: 'matrix(1, 0, 0, 1, 0, 0)' }],
			['a perspective', { perspective: '100px' }],
			['a filter', { filter: 'blur(1px)' }],
			['a backdrop filter', { backdropFilter: 'blur(1px)' }],
			['paint containment', { contain: 'paint' }],
			['layout containment', { contain: 'layout' }],
			['strict containment', { contain: 'strict' }],
			['content containment', { contain: 'content' }],
			['a promised transform', { willChange: 'transform' }],
			['a promised perspective', { willChange: 'perspective' }],
			['a promised filter', { willChange: 'filter' }]
		])('is still clipped by an ancestor that holds it with %s', (_name, held) => {
			expect(fit({ b: { position: 'fixed' }, clip: held })).toBe('inset');
		});

		it('is clipped above the ancestor that holds it, even one that clips nothing', () => {
			expect(fit({ b: { position: 'fixed' }, mid: { transform: 'scale(1)' } })).toBe('inset');
		});

		it('escapes again from a holder that is itself fixed', () => {
			expect(
				fit({ b: { position: 'fixed' }, mid: { transform: 'scale(1)', position: 'fixed' } })
			).toBeNull();
		});

		it.each<[string, Partial<CSSStyleDeclaration>]>([
			['empty values', { transform: '', filter: '', contain: '', willChange: '' }],
			['size containment', { contain: 'size' }],
			['a promised opacity', { willChange: 'opacity' }]
		])('is not held by %s', (_name, values) => {
			expect(fit({ b: { position: 'fixed' }, clip: values })).toBeNull();
		});
	});

	it('stops listening and cleans up when destroyed', () => {
		const { button } = setup();
		const destroy = fitFocusRing(button);
		button.focus();
		flush();
		destroy();
		expect(marked(button)).toBeNull();
		// A blur after that must not touch the element.
		button.setAttribute('data-focus-ring', 'inset');
		button.blur();
		expect(marked(button)).toBe('inset');
		button.focus();
		expect(frames).toEqual([]);
	});
});
