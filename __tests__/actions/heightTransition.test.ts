import { describe, it, expect, vi } from 'vitest';
import {
	HEIGHT_TRANSITION_EASING,
	HEIGHT_TRANSITION_MS,
	captureHeights,
	playHeightTransition,
	shouldAnimateHeight
} from '../../src/lib/actions/heightTransition';

function box(height: number, connected = true) {
	const el = document.createElement('div');
	if (connected) document.body.appendChild(el);
	let h = height;
	Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => h });
	const animate = vi.fn(() => ({}) as Animation);
	(el as unknown as { animate: unknown }).animate = animate;
	return { el, animate, setHeight: (v: number) => (h = v) };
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
			expect(shouldAnimateHeight(1.5, 59)).toBe(true);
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
			easing: 'cubic-bezier(0.32, 0.72, 0, 1)'
		});
		expect(b.animate).not.toHaveBeenCalled();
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
