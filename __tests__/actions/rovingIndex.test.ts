import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { rovingTarget, isInRightToLeft, type RovingOptions } from '../../src/lib/actions/rovingIndex';

const FUZZ_SEED = 20261203;

const radio: RovingOptions = { orientation: 'both', isRightToLeft: false, wraps: true, jumpsToEnds: false };
const toolbar: RovingOptions = { orientation: 'horizontal', isRightToLeft: false, wraps: false, jumpsToEnds: true };

describe('rovingTarget', () => {
	describe('arrow keys', () => {
		it('moves to the next item on ArrowRight and ArrowDown', () => {
			expect(rovingTarget('ArrowRight', 1, 4, radio)).toBe(2);
			expect(rovingTarget('ArrowDown', 1, 4, radio)).toBe(2);
		});

		it('moves to the previous item on ArrowLeft and ArrowUp', () => {
			expect(rovingTarget('ArrowLeft', 2, 4, radio)).toBe(1);
			expect(rovingTarget('ArrowUp', 2, 4, radio)).toBe(1);
		});

		it('wraps from the last item to the first when the widget wraps', () => {
			expect(rovingTarget('ArrowRight', 3, 4, radio)).toBe(0);
		});

		it('wraps from the first item to the last when the widget wraps', () => {
			expect(rovingTarget('ArrowLeft', 0, 4, radio)).toBe(3);
		});

		it('stays on the last item when the widget does not wrap', () => {
			expect(rovingTarget('ArrowRight', 3, 4, toolbar)).toBe(3);
		});

		it('stays on the first item when the widget does not wrap', () => {
			expect(rovingTarget('ArrowLeft', 0, 4, toolbar)).toBe(0);
		});

		it('swaps Left and Right in a right to left layout', () => {
			const rtl = { ...radio, isRightToLeft: true };
			expect(rovingTarget('ArrowLeft', 1, 4, rtl)).toBe(2);
			expect(rovingTarget('ArrowRight', 1, 4, rtl)).toBe(0);
		});

		it('does not swap Up and Down in a right to left layout', () => {
			const rtl = { ...radio, isRightToLeft: true };
			expect(rovingTarget('ArrowDown', 1, 4, rtl)).toBe(2);
			expect(rovingTarget('ArrowUp', 1, 4, rtl)).toBe(0);
		});

		it('ignores the vertical arrows in a horizontal widget', () => {
			expect(rovingTarget('ArrowUp', 1, 4, toolbar)).toBeNull();
			expect(rovingTarget('ArrowDown', 1, 4, toolbar)).toBeNull();
		});

		it('ignores the horizontal arrows in a vertical widget', () => {
			const vertical = { ...toolbar, orientation: 'vertical' as const };
			expect(rovingTarget('ArrowLeft', 1, 4, vertical)).toBeNull();
			expect(rovingTarget('ArrowRight', 1, 4, vertical)).toBeNull();
			expect(rovingTarget('ArrowDown', 1, 4, vertical)).toBe(2);
		});
	});

	describe('Home and End', () => {
		it('jumps to the first and last item when the widget takes them', () => {
			expect(rovingTarget('Home', 2, 4, toolbar)).toBe(0);
			expect(rovingTarget('End', 1, 4, toolbar)).toBe(3);
		});

		it('ignores Home and End when the widget does not take them', () => {
			expect(rovingTarget('Home', 2, 4, radio)).toBeNull();
			expect(rovingTarget('End', 1, 4, radio)).toBeNull();
		});
	});

	describe('misuse', () => {
		it('does nothing with no items', () => {
			expect(rovingTarget('ArrowRight', 0, 0, radio)).toBeNull();
			expect(rovingTarget('Home', 0, 0, toolbar)).toBeNull();
		});

		it('does nothing for keys it does not own', () => {
			for (const key of ['Enter', ' ', 'Tab', 'a', 'Escape', 'PageDown']) {
				expect(rovingTarget(key, 1, 4, { ...toolbar, orientation: 'both' })).toBeNull();
			}
		});

		it('treats focus outside the items as before the first', () => {
			expect(rovingTarget('ArrowRight', -1, 4, radio)).toBe(0);
			expect(rovingTarget('ArrowLeft', -1, 4, radio)).toBe(3);
			expect(rovingTarget('ArrowRight', 9, 4, toolbar)).toBe(0);
			expect(rovingTarget('ArrowLeft', 4, 4, toolbar)).toBe(3);
			expect(rovingTarget('ArrowLeft', -1, 4, toolbar)).toBe(3);
		});

		it('stays put with a single item', () => {
			expect(rovingTarget('ArrowRight', 0, 1, radio)).toBe(0);
			expect(rovingTarget('ArrowLeft', 0, 1, toolbar)).toBe(0);
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const options = fc.record({
			orientation: fc.constantFrom('horizontal' as const, 'vertical' as const, 'both' as const),
			isRightToLeft: fc.boolean(),
			wraps: fc.boolean(),
			jumpsToEnds: fc.boolean()
		});
		const keys = fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', 'x');

		it('never lands outside the items (no false positive)', () => {
			fc.assert(
				fc.property(keys, fc.integer({ min: -3, max: 12 }), fc.integer({ min: 1, max: 10 }), options, (key, current, count, opts) => {
					const target = rovingTarget(key, current, count, opts);
					return target === null || (Number.isInteger(target) && target >= 0 && target < count);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always answers an arrow on its own axis (no false negative)', () => {
			fc.assert(
				fc.property(fc.integer({ min: 1, max: 10 }), fc.nat(), options, (count, raw, opts) => {
					const current = raw % count;
					const keysOnAxis =
						opts.orientation === 'vertical'
							? ['ArrowUp', 'ArrowDown']
							: opts.orientation === 'horizontal'
								? ['ArrowLeft', 'ArrowRight']
								: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
					return keysOnAxis.every((key) => rovingTarget(key, current, count, opts) !== null);
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});

		it('moves by exactly one item, or wraps, on an arrow', () => {
			fc.assert(
				fc.property(fc.integer({ min: 2, max: 10 }), fc.nat(), fc.boolean(), (count, raw, wraps) => {
					const current = raw % count;
					const next = rovingTarget('ArrowDown', current, count, { ...radio, wraps })!;
					const expected = current === count - 1 ? (wraps ? 0 : count - 1) : current + 1;
					return next === expected;
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});
	});
});

describe('isInRightToLeft', () => {
	it('reads rtl from the nearest dir attribute', () => {
		document.body.innerHTML = '<div dir="RTL"><span id="a"></span></div>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(true);
	});

	it('lets a nearer ltr win over an outer rtl', () => {
		document.body.innerHTML = '<div dir="rtl"><p dir="ltr"><span id="a"></span></p></div>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(false);
	});

	it('is left to right with no dir anywhere', () => {
		document.body.innerHTML = '<span id="a"></span>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(false);
	});

	it('reads the element itself', () => {
		document.body.innerHTML = '<span id="a" dir="rtl"></span>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(true);
	});

	it('reads a CSS direction with no dir attribute', () => {
		document.body.innerHTML = '<div style="direction: rtl"><span id="a"></span></div>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(true);
	});

	it('lets a CSS ltr direction win over an outer rtl dir', () => {
		document.body.innerHTML = '<div dir="rtl"><p style="direction: ltr"><span id="a"></span></p></div>';
		expect(isInRightToLeft(document.getElementById('a')!)).toBe(false);
	});

	it('follows the computed direction the engine reports, as for dir="auto"', () => {
		document.body.innerHTML = '<p id="a" dir="auto">abc</p>';
		const a = document.getElementById('a')!;
		const real = window.getComputedStyle.bind(window);
		const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el) =>
			el === a ? ({ direction: 'rtl' } as CSSStyleDeclaration) : real(el)
		);
		try {
			expect(isInRightToLeft(a)).toBe(true);
		} finally {
			spy.mockRestore();
		}
	});
});
