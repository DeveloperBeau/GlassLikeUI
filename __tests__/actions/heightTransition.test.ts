import { describe, it, expect, vi } from 'vitest';
import {
	HEIGHT_TRANSITION_EASING,
	HEIGHT_TRANSITION_MS,
	captureHeights,
	heightOf,
	playHeightTransition,
	shouldAnimateHeight
} from '../../src/lib/actions/heightTransition';

function box(height: number, connected = true) {
	const el = document.createElement('div');
	if (connected) document.body.appendChild(el);
	let h = height;
	// offsetHeight rounds; the fractional height is the one read. The drawn
	// height is half the layout height, as inside a container scaled by 0.5.
	Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => Math.round(h) });
	el.getBoundingClientRect = () => ({ height: h / 2 }) as DOMRect;
	el.style.height = `${h}px`;
	const animate = vi.fn(() => ({}) as Animation);
	(el as unknown as { animate: unknown }).animate = animate;
	return {
		el,
		animate,
		setHeight: (v: number) => {
			h = v;
			el.style.height = `${v}px`;
		}
	};
}

describe('heightTransition', () => {
	it('uses the timing of --transition-spring', () => {
		expect(HEIGHT_TRANSITION_MS).toBe(400);
		expect(HEIGHT_TRANSITION_EASING).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
	});

	describe('shouldAnimateHeight', () => {
		it('animates a real change between two shown heights', () => {
			expect(shouldAnimateHeight(59, 44)).toBe(true);
			expect(shouldAnimateHeight(44, 59)).toBe(true);
			expect(shouldAnimateHeight(44, 44.5)).toBe(true);
		});

		it('skips a change under half a pixel', () => {
			expect(shouldAnimateHeight(44, 44)).toBe(false);
			expect(shouldAnimateHeight(44, 44.4)).toBe(false);
			expect(shouldAnimateHeight(44.4, 44)).toBe(false);
		});

		it('skips an element hidden (1px or less) before or after', () => {
			expect(shouldAnimateHeight(1, 59)).toBe(false);
			expect(shouldAnimateHeight(59, 1)).toBe(false);
			expect(shouldAnimateHeight(0, 59)).toBe(false);
			expect(shouldAnimateHeight(1.01, 59)).toBe(true);
			expect(shouldAnimateHeight(59, 1.01)).toBe(true);
		});
	});

	it('captures each element height', () => {
		const a = box(59);
		const b = box(20);
		const heights = captureHeights([a.el, b.el]);
		expect([...heights.values()]).toEqual([59, 20]);
		expect(heights.get(a.el)).toBe(59);
	});

	it('plays each changed element from its old height to its new one', () => {
		const a = box(59);
		const b = box(30);
		const before = captureHeights([a.el, b.el]);
		a.setHeight(44);
		const played = playHeightTransition(before, false);
		expect(played).toHaveLength(1);
		expect(a.animate).toHaveBeenCalledWith([{ height: '59px' }, { height: '44px' }], {
			duration: 400,
			easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
			fill: 'backwards'
		});
		expect(b.animate).not.toHaveBeenCalled();
	});

	it('fills backwards, so the frame before the animation starts (WebKit) shows the old height', () => {
		const a = box(59);
		const before = captureHeights([a.el]);
		a.setHeight(44);
		playHeightTransition(before, false);
		const options = (a.animate.mock.calls[0] as unknown[])[1] as KeyframeAnimationOptions;
		expect(options.fill).toBe('backwards');
	});

	it('reads fractional heights, not the rounded offsetHeight', () => {
		const a = box(61.5);
		expect(heightOf(a.el)).toBe(61.5);
		const before = captureHeights([a.el]);
		expect(before.get(a.el)).toBe(61.5);
		a.setHeight(46.5);
		playHeightTransition(before, false);
		expect(a.animate).toHaveBeenCalledWith([{ height: '61.5px' }, { height: '46.5px' }], expect.anything());
	});

	it('reads the layout height, not the height drawn after an ancestor transform', () => {
		const a = box(59);
		expect(a.el.getBoundingClientRect().height).toBe(29.5);
		expect(heightOf(a.el)).toBe(59);
	});

	it('reads 0 for an element with no height to read', () => {
		const el = document.createElement('div');
		document.body.appendChild(el);
		expect(getComputedStyle(el).height).not.toMatch(/^[\d.]+px$/);
		expect(heightOf(el)).toBe(0);
	});

	it('animates a half pixel change that offsetHeight would round away', () => {
		const a = box(44.4);
		const before = captureHeights([a.el]);
		a.setHeight(44.9);
		expect(playHeightTransition(before, false)).toHaveLength(1);
	});

	it('plays nothing under reduced motion', () => {
		const a = box(59);
		const before = captureHeights([a.el]);
		a.setHeight(44);
		expect(playHeightTransition(before, true)).toEqual([]);
		expect(a.animate).not.toHaveBeenCalled();
	});

	it('skips an element that left the document or cannot animate', () => {
		const gone = box(59, false);
		const old = box(59);
		(old.el as unknown as { animate: unknown }).animate = undefined;
		const before = captureHeights([gone.el, old.el]);
		gone.setHeight(44);
		old.setHeight(44);
		expect(playHeightTransition(before, false)).toEqual([]);
		expect(gone.animate).not.toHaveBeenCalled();
	});
});
