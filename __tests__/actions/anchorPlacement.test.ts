import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import {
	ANCHOR_GAP,
	COMPACT_WIDTH,
	MIN_MORPH_SCALE,
	VIEWPORT_MARGIN,
	GROW_DURATION_MS,
	GROW_EASING,
	isCompactWidth,
	morphStart,
	morphTransform,
	placeAnchored,
	playGrow
} from '../../src/lib/actions/anchorPlacement';

const FUZZ_SEED = 20261203;
const VIEWPORT = { width: 1000, height: 800 };
const PANEL = { width: 200, height: 100 };

describe('anchorPlacement', () => {
	describe('constants', () => {
		it('uses an 8px gap, an 8px margin and a 600px compact breakpoint', () => {
			expect(ANCHOR_GAP).toBe(8);
			expect(VIEWPORT_MARGIN).toBe(8);
			expect(COMPACT_WIDTH).toBe(600);
			expect(MIN_MORPH_SCALE).toBe(0.01);
		});
	});

	describe('isCompactWidth', () => {
		it('is compact below 600px and regular from 600px', () => {
			expect(isCompactWidth(390)).toBe(true);
			expect(isCompactWidth(599)).toBe(true);
			expect(isCompactWidth(600)).toBe(false);
			expect(isCompactWidth(1280)).toBe(false);
		});
	});

	describe('placeAnchored: success cases', () => {
		it('puts the panel 8px below the anchor, start aligned, growing from the anchor centre', () => {
			const p = placeAnchored({ top: 100, left: 300, width: 80, height: 40 }, PANEL, VIEWPORT);
			expect(p).toEqual({ top: 148, left: 300, side: 'bottom', originX: 40, originY: 0 });
		});

		it('aligns the end edges for end', () => {
			const p = placeAnchored({ top: 100, left: 300, width: 80, height: 40 }, PANEL, VIEWPORT, 'end');
			expect(p.left).toBe(180);
			expect(p.originX).toBe(160);
		});

		it('centres the panel on the anchor for center', () => {
			const p = placeAnchored({ top: 100, left: 300, width: 80, height: 40 }, PANEL, VIEWPORT, 'center');
			expect(p.left).toBe(240);
			expect(p.originX).toBe(100);
		});

		it('swaps start and end under right to left text', () => {
			const anchor = { top: 100, left: 300, width: 80, height: 40 };
			expect(placeAnchored(anchor, PANEL, VIEWPORT, 'start', true).left).toBe(180);
			expect(placeAnchored(anchor, PANEL, VIEWPORT, 'end', true).left).toBe(300);
			expect(placeAnchored(anchor, PANEL, VIEWPORT, 'center', true).left).toBe(240);
		});

		it('flips above the anchor when there is no room below', () => {
			const p = placeAnchored({ top: 700, left: 300, width: 80, height: 40 }, PANEL, VIEWPORT);
			expect(p.side).toBe('top');
			expect(p.top).toBe(592);
			expect(p.originY).toBe(100);
		});

		it('fits exactly below when the room equals the height, even with more room above', () => {
			// below = 800 - (400 + 284) - 8 - 8 = 100, above = 400 - 8 - 8 = 384
			const anchor = { top: 400, left: 0, width: 10, height: 284 };
			expect(placeAnchored(anchor, PANEL, VIEWPORT).side).toBe('bottom');
			expect(placeAnchored(anchor, { width: 200, height: 101 }, VIEWPORT).side).toBe('top');
		});

		it('prefers below when neither side fits and the room is equal', () => {
			// above = 395 - 16 = 379, below = 800 - 405 - 16 = 379
			const anchor = { top: 395, left: 0, width: 10, height: 10 };
			expect(placeAnchored(anchor, { width: 100, height: 500 }, VIEWPORT).side).toBe('bottom');
			const higher = { top: 394, left: 0, width: 10, height: 10 };
			expect(placeAnchored(higher, { width: 100, height: 500 }, VIEWPORT).side).toBe('bottom');
			const lower = { top: 396, left: 0, width: 10, height: 10 };
			expect(placeAnchored(lower, { width: 100, height: 500 }, VIEWPORT).side).toBe('top');
		});

		it('fits exactly above when the room equals the height', () => {
			// above = 116 - 8 - 8 = 100, below = 800 - 716 - 16 = 68
			const p = placeAnchored({ top: 116, left: 0, width: 10, height: 600 }, PANEL, VIEWPORT);
			expect(p.side).toBe('top');
			expect(p.top).toBe(8);
		});
	});

	describe('placeAnchored: failure and edge cases', () => {
		it('takes the side with more room when neither fits', () => {
			const tall = { width: 200, height: 700 };
			expect(placeAnchored({ top: 500, left: 0, width: 10, height: 10 }, tall, VIEWPORT).side).toBe('top');
			expect(placeAnchored({ top: 200, left: 0, width: 10, height: 10 }, tall, VIEWPORT).side).toBe('bottom');
		});

		it('keeps the panel inside the viewport margin on the right', () => {
			const p = placeAnchored({ top: 100, left: 950, width: 40, height: 40 }, PANEL, VIEWPORT);
			expect(p.left).toBe(792);
			expect(p.originX).toBe(178);
		});

		it('keeps the panel inside the viewport margin on the left', () => {
			const p = placeAnchored({ top: 100, left: -50, width: 40, height: 40 }, PANEL, VIEWPORT, 'end');
			expect(p.left).toBe(8);
			expect(p.originX).toBe(0);
		});

		it('pins a panel taller than the viewport to the top margin', () => {
			const p = placeAnchored({ top: 10, left: 0, width: 10, height: 10 }, { width: 100, height: 900 }, VIEWPORT);
			expect(p.top).toBe(8);
		});

		it('pins a panel wider than the viewport to the start margin', () => {
			const p = placeAnchored({ top: 10, left: 0, width: 10, height: 10 }, { width: 1200, height: 10 }, VIEWPORT);
			expect(p.left).toBe(8);
		});
	});

	describe(`placeAnchored: fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const rect = fc.record({
			top: fc.integer({ min: 0, max: 760 }),
			left: fc.integer({ min: 0, max: 960 }),
			width: fc.integer({ min: 1, max: 40 }),
			height: fc.integer({ min: 1, max: 40 })
		});
		const size = fc.record({ width: fc.integer({ min: 1, max: 600 }), height: fc.integer({ min: 1, max: 600 }) });
		const align = fc.constantFrom('start' as const, 'center' as const, 'end' as const);

		it('never places a panel that fits the viewport outside the margins (no false accept)', () => {
			fc.assert(
				fc.property(rect, size, align, fc.boolean(), (a, s, al, rtl) => {
					const p = placeAnchored(a, s, VIEWPORT, al, rtl);
					expect(p.left).toBeGreaterThanOrEqual(VIEWPORT_MARGIN);
					expect(p.left + s.width).toBeLessThanOrEqual(VIEWPORT.width - VIEWPORT_MARGIN);
					expect(p.top).toBeGreaterThanOrEqual(VIEWPORT_MARGIN);
					expect(p.top + s.height).toBeLessThanOrEqual(VIEWPORT.height - VIEWPORT_MARGIN);
					expect(p.originX).toBeGreaterThanOrEqual(0);
					expect(p.originX).toBeLessThanOrEqual(s.width);
					expect(p.originY).toBeGreaterThanOrEqual(0);
					expect(p.originY).toBeLessThanOrEqual(s.height);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always puts a panel that fits below the anchor below it, clear of the anchor (no false reject)', () => {
			fc.assert(
				fc.property(rect, size, (a, s) => {
					const room = VIEWPORT.height - (a.top + a.height) - ANCHOR_GAP - VIEWPORT_MARGIN;
					fc.pre(s.height <= room);
					const p = placeAnchored(a, s, VIEWPORT);
					expect(p.side).toBe('bottom');
					expect(p.top).toBe(a.top + a.height + ANCHOR_GAP);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});

	describe('morphStart', () => {
		it('maps the panel box onto the anchor box', () => {
			const start = morphStart(
				{ top: 100, left: 300, width: 80, height: 40 },
				{ top: 148, left: 300, width: 200, height: 100 }
			);
			expect(start).toEqual({ translateX: 0, translateY: -48, scaleX: 0.4, scaleY: 0.4 });
		});

		it('never scales below the minimum for a zero sized anchor', () => {
			const start = morphStart({ top: 0, left: 0, width: 0, height: 0 }, { top: 0, left: 0, width: 200, height: 100 });
			expect(start.scaleX).toBe(0.01);
			expect(start.scaleY).toBe(0.01);
		});

		it('uses scale 1 for a panel with no size, instead of dividing by zero', () => {
			const start = morphStart({ top: 0, left: 0, width: 10, height: 10 }, { top: 0, left: 0, width: 0, height: 0 });
			expect(start.scaleX).toBe(1);
			expect(start.scaleY).toBe(1);
		});

		it('writes the CSS transform', () => {
			expect(morphTransform({ translateX: 4, translateY: -48, scaleX: 0.4, scaleY: 0.5 })).toBe(
				'translate(4px, -48px) scale(0.4, 0.5)'
			);
		});
	});

	describe('playGrow', () => {
		function elementAt(rect: { top: number; left: number; width: number; height: number }) {
			const el = document.createElement('div');
			el.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => rect }) as DOMRect;
			return el;
		}

		it('returns null where the browser has no animate', () => {
			const panel = document.createElement('div');
			(panel as unknown as { animate: unknown }).animate = undefined;
			expect(playGrow(panel, panel, false)).toBeNull();
		});

		it('grows from the anchor box to no transform over the spring timing', () => {
			const panel = elementAt({ top: 148, left: 300, width: 200, height: 100 });
			const anchor = elementAt({ top: 100, left: 300, width: 80, height: 40 });
			const anim = {} as Animation;
			const animate = vi.fn(() => anim);
			panel.animate = animate as unknown as HTMLElement['animate'];
			expect(playGrow(panel, anchor, false)).toBe(anim);
			expect(animate).toHaveBeenCalledWith(
				[
					{ transformOrigin: '0 0', transform: 'translate(0px, -48px) scale(0.4, 0.4)', opacity: 0 },
					{ opacity: 1, offset: 0.5 },
					{ transformOrigin: '0 0', transform: 'none', opacity: 1 }
				],
				{ duration: 400, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
			);
			expect(GROW_DURATION_MS).toBe(400);
			expect(GROW_EASING).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
		});

		it('only fades under reduced motion, with no transform', () => {
			const panel = document.createElement('div');
			const animate = vi.fn(() => ({}) as Animation);
			panel.animate = animate as unknown as HTMLElement['animate'];
			playGrow(panel, panel, true);
			expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
		});
	});
});
