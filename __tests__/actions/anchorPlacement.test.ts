import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import {
	ANCHOR_GAP,
	COMPACT_WIDTH,
	MIN_MORPH_SCALE,
	VIEWPORT_MARGIN,
	GROW_DURATION_MS,
	GROW_EASING,
	followAnchor,
	isCompactWidth,
	isUsableAnchor,
	morphStart,
	morphTransform,
	placeAnchored,
	placeScrollingPanel,
	MIN_SCROLLING_PANEL_HEIGHT,
	playGrow,
	revealOffset,
	revealSide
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

	describe('placeAnchored: lockedSide', () => {
		const anchor = { top: 300, left: 400, width: 80, height: 40 };

		it('keeps a locked side even when the other side would now be chosen', () => {
			expect(placeAnchored(anchor, PANEL, VIEWPORT).side).toBe('bottom');
			const p = placeAnchored(anchor, PANEL, VIEWPORT, 'start', false, 'top');
			expect(p.side).toBe('top');
			expect(p.top).toBe(300 - ANCHOR_GAP - PANEL.height);
		});

		it('chooses freely when no side is locked', () => {
			expect(placeAnchored(anchor, PANEL, VIEWPORT, 'start', false, undefined).side).toBe('bottom');
			const low = { ...anchor, top: 750 };
			expect(placeAnchored(low, PANEL, VIEWPORT, 'start', false, undefined).side).toBe('top');
			expect(placeAnchored(low, PANEL, VIEWPORT, 'start', false, 'bottom').side).toBe('bottom');
		});
	});

	describe('revealSide', () => {
		const VP = { width: 1000, height: 700 };
		const SHEET = { width: 280, height: 100 };
		const H = 56;

		it('goes above when the sheet fits below but the revealed part would not (Cancel stays off the anchor)', () => {
			// Below: 700 - 560 - 16 = 124 holds the 100px sheet alone, but not 100 + 8 + 56 with the part.
			const anchor = { top: 520, left: 100, width: 80, height: 40 };
			expect(placeAnchored(anchor, SHEET, VP).side).toBe('bottom');
			expect(revealSide(anchor, SHEET, H, VP)).toBe('top');
		});

		it('goes below when the sheet and the revealed part both fit there', () => {
			expect(revealSide({ top: 300, left: 100, width: 80, height: 40 }, SHEET, H, VP)).toBe('bottom');
		});

		it('fits exactly on either side', () => {
			// Below room: 700 - (472 + 40) - 16 = 172 = 100 + 8 + 64.
			expect(revealSide({ top: 472, left: 0, width: 80, height: 40 }, SHEET, 64, VP)).toBe('bottom');
			expect(revealSide({ top: 473, left: 0, width: 80, height: 40 }, SHEET, 64, VP)).toBe('top');
			// Above room: 188 - 16 = 172.
			expect(revealSide({ top: 188, left: 0, width: 80, height: 500 }, SHEET, 64, VP)).toBe('top');
		});

		it('needs the full room above, gap and margin included, before it goes above', () => {
			// Above room 188 - 16 = 172 fits 100 + 8 + 64. One pixel less does not, and the
			// sheet alone then fits below (150px), so the plain choice is below.
			expect(revealSide({ top: 188, left: 0, width: 80, height: 346 }, SHEET, 64, VP)).toBe('top');
			expect(revealSide({ top: 187, left: 0, width: 80, height: 347 }, SHEET, 64, VP)).toBe('bottom');
		});

		it('falls back to the plain choice when neither side fits both', () => {
			const tall = { width: 280, height: 300 };
			const anchor = { top: 330, left: 0, width: 80, height: 40 };
			expect(revealSide(anchor, tall, H, VP)).toBe(placeAnchored(anchor, tall, VP).side);
			const low = { ...anchor, top: 380 };
			expect(revealSide(low, tall, H, VP)).toBe('top');
		});

		it(`gives the revealed part the far side whenever some side fits both (fast-check seed ${FUZZ_SEED})`, () => {
			fc.assert(
				fc.property(
					fc.integer({ min: 0, max: 660 }),
					fc.integer({ min: 20, max: 60 }),
					fc.integer({ min: 40, max: 500 }),
					fc.integer({ min: 0, max: 80 }),
					(top, height, panelHeight, h) => {
						const anchor = { top, left: 100, width: 80, height };
						const panel = { width: 280, height: panelHeight };
						const side = revealSide(anchor, panel, h, VP);
						const p = placeAnchored(anchor, panel, VP, 'center', false, side);
						const needed = panelHeight + ANCHOR_GAP + h;
						const fitsBelow = needed <= VP.height - (top + height) - ANCHOR_GAP - VIEWPORT_MARGIN;
						const fitsAbove = needed <= top - ANCHOR_GAP - VIEWPORT_MARGIN;
						if (!fitsBelow && !fitsAbove) return;
						const y = p.top + revealOffset(p.side, p.top, panelHeight, h, VP.height);
						// The revealed part sits on the far side: clear of the anchor and the sheet.
						if (p.side === 'bottom') expect(y).toBe(p.top + panelHeight + ANCHOR_GAP);
						else expect(y).toBe(p.top - ANCHOR_GAP - h);
						expect(y + h <= top || y >= top + height).toBe(true);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});

	describe('revealOffset', () => {
		const H = 56;
		const VH = 700;

		it('goes above a sheet that sits above its anchor, away from the anchor', () => {
			expect(revealOffset('top', 300, 200, H, VH)).toBe(-(ANCHOR_GAP + H));
		});

		it('goes below a sheet that sits below its anchor, away from the anchor', () => {
			expect(revealOffset('bottom', 100, 200, H, VH)).toBe(200 + ANCHOR_GAP);
		});

		it('fits exactly against the viewport margin on either side', () => {
			// Above: 72 - 64 = 8, the margin. Below: 428 + 208 + 56 = 692, the margin.
			expect(revealOffset('top', 72, 200, H, VH)).toBe(-(ANCHOR_GAP + H));
			expect(revealOffset('bottom', 428, 200, H, VH)).toBe(200 + ANCHOR_GAP);
		});

		it('uses the near side when the far side has no room', () => {
			expect(revealOffset('top', 71, 200, H, VH)).toBe(200 + ANCHOR_GAP);
			expect(revealOffset('bottom', 429, 200, H, VH)).toBe(-(ANCHOR_GAP + H));
		});

		it('stays inside the viewport over the sheet when neither side has room', () => {
			// A sheet filling the viewport: the reveal is pulled back to the margin on its far side.
			expect(revealOffset('top', 8, 684, H, VH)).toBe(0);
			expect(revealOffset('bottom', 8, 684, H, VH)).toBe(VH - VIEWPORT_MARGIN - H - 8);
		});

		it(`never overlaps the sheet while a side has room, and stays in the viewport (fast-check seed ${FUZZ_SEED})`, () => {
			fc.assert(
				fc.property(
					fc.constantFrom<'top' | 'bottom'>('top', 'bottom'),
					fc.integer({ min: 8, max: 600 }),
					fc.integer({ min: 0, max: 600 }),
					fc.integer({ min: 0, max: 80 }),
					(side, top, height, h) => {
						const offset = revealOffset(side, top, height, h, VH);
						const y = top + offset;
						expect(y).toBeGreaterThanOrEqual(VIEWPORT_MARGIN);
						expect(y + h).toBeLessThanOrEqual(VH - VIEWPORT_MARGIN);
						const roomAbove = top - ANCHOR_GAP - h >= VIEWPORT_MARGIN;
						const roomBelow = top + height + ANCHOR_GAP + h <= VH - VIEWPORT_MARGIN;
						if (roomAbove || roomBelow) expect(y + h <= top - ANCHOR_GAP || y >= top + height + ANCHOR_GAP).toBe(true);
					}
				),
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

describe('followAnchor', () => {
	const placed = { top: 600, left: 10, side: 'bottom' as const, originX: 5, originY: 0 };
	const anchorAt = (top: number) => ({ top, left: 10, width: 80, height: 30 });

	it('returns the placement as it is while the anchor is in view', () => {
		expect(followAnchor(placed, anchorAt(400), 172, 844)).toBe(placed);
		// Touching either edge still counts as in view.
		expect(followAnchor(placed, anchorAt(-29), 172, 844)).toBe(placed);
		expect(followAnchor(placed, anchorAt(843), 172, 844)).toBe(placed);
	});

	it('keeps a panel below its gap under an anchor scrolled past the bottom edge', () => {
		expect(followAnchor(placed, anchorAt(844), 172, 844)).toEqual({ ...placed, top: 844 + 30 + ANCHOR_GAP });
		expect(followAnchor(placed, anchorAt(2000), 172, 844).top).toBe(2000 + 30 + ANCHOR_GAP);
	});

	it('keeps a panel below its gap under an anchor scrolled past the top edge', () => {
		expect(followAnchor(placed, anchorAt(-30), 172, 844).top).toBe(-30 + 30 + ANCHOR_GAP);
		expect(followAnchor(placed, anchorAt(-500), 172, 844).top).toBe(-500 + 30 + ANCHOR_GAP);
	});

	it('keeps a panel above its gap over an anchor out of view', () => {
		const above = { ...placed, side: 'top' as const };
		expect(followAnchor(above, anchorAt(-500), 172, 844)).toEqual({ ...above, top: -500 - ANCHOR_GAP - 172 });
		expect(followAnchor(above, anchorAt(900), 172, 844).top).toBe(900 - ANCHOR_GAP - 172);
	});
});

describe('placeScrollingPanel', () => {
	// An 844px tall phone viewport, as in the browser tests.
	const PHONE = { width: 390, height: 844 };
	const tallMenu = { width: 250, height: 900 };

	it('places a panel that fits exactly as placeAnchored does, with its room as the cap', () => {
		const anchor = { top: 100, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, PANEL, VIEWPORT);
		expect(p).toEqual({ ...placeAnchored(anchor, PANEL, VIEWPORT), maxHeight: 800 - 130 - ANCHOR_GAP - VIEWPORT_MARGIN });
	});

	it('flips a tall panel above an anchor near the bottom and caps it to the room there', () => {
		const anchor = { top: 760, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, tallMenu, PHONE);
		expect(p.side).toBe('top');
		expect(p.maxHeight).toBe(760 - ANCHOR_GAP - VIEWPORT_MARGIN);
		// Its bottom sits the gap above the anchor, not over it.
		expect(p.top).toBe(VIEWPORT_MARGIN);
		expect(p.top + p.maxHeight).toBe(anchor.top - ANCHOR_GAP);
	});

	it('caps a tall panel below an anchor near the top to the room below', () => {
		const anchor = { top: 40, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, tallMenu, PHONE);
		expect(p.side).toBe('bottom');
		expect(p.top).toBe(40 + 30 + ANCHOR_GAP);
		expect(p.maxHeight).toBe(844 - 70 - ANCHOR_GAP - VIEWPORT_MARGIN);
	});

	it('keeps a locked side, capping the panel to the room left on it', () => {
		const anchor = { top: 600, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, tallMenu, PHONE, 'start', false, 'bottom');
		expect(p.side).toBe('bottom');
		expect(p.top).toBe(638);
		expect(p.maxHeight).toBe(844 - 630 - ANCHOR_GAP - VIEWPORT_MARGIN);
	});

	it('keeps room for about one row, so the panel never collapses with focus inside it', () => {
		expect(MIN_SCROLLING_PANEL_HEIGHT).toBe(60);
		const anchor = { top: 0, left: 0, width: 80, height: 844 };
		expect(placeScrollingPanel(anchor, tallMenu, PHONE).maxHeight).toBe(60);
		// A panel shorter than that keeps its own height as the floor.
		expect(placeScrollingPanel(anchor, { width: 250, height: 40 }, PHONE).maxHeight).toBe(40);
	});

	it('gives up a locked side that has shrunk below one row, and flips to the roomier side', () => {
		// The trigger has scrolled to 30px from the bottom: 0px below, 798px above.
		const anchor = { top: 806, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, tallMenu, PHONE, 'start', false, 'bottom');
		expect(p.side).toBe('top');
		expect(p.maxHeight).toBe(806 - ANCHOR_GAP - VIEWPORT_MARGIN);
	});

	it('keeps a locked side while it still has a row of room', () => {
		const anchor = { top: 844 - 30 - 8 - 8 - 60, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, tallMenu, PHONE, 'start', false, 'bottom');
		expect(p.side).toBe('bottom');
		expect(p.maxHeight).toBe(60);
		const smaller = placeScrollingPanel({ ...anchor, top: anchor.top + 1 }, tallMenu, PHONE, 'start', false, 'bottom');
		expect(smaller.side).toBe('top');
	});

	it('keeps a locked side once the trigger has left the viewport, so the panel goes with it', () => {
		const below = { top: 2000, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(below, tallMenu, PHONE, 'start', false, 'bottom').side).toBe('bottom');
		const above = { top: -500, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(above, tallMenu, PHONE, 'start', false, 'top').side).toBe('top');
		// Its last pixel row still in view counts as in view.
		const edge = { top: 843, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(edge, tallMenu, PHONE, 'start', false, 'bottom').side).toBe('top');
		const topEdge = { top: -29, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(topEdge, tallMenu, PHONE, 'start', false, 'top').side).toBe('bottom');
		// Just gone: its bottom on the viewport's top edge, or its top on the bottom edge.
		const goneUp = { top: -30, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(goneUp, tallMenu, PHONE, 'start', false, 'top').side).toBe('top');
		const goneDown = { top: 844, left: 20, width: 80, height: 30 };
		expect(placeScrollingPanel(goneDown, tallMenu, PHONE, 'start', false, 'bottom').side).toBe('bottom');
	});

	it('keeps a locked side when the panel itself is shorter than the room left', () => {
		const anchor = { top: 844 - 30 - 16 - 40, left: 20, width: 80, height: 30 };
		const p = placeScrollingPanel(anchor, { width: 250, height: 40 }, PHONE, 'start', false, 'bottom');
		expect(p.side).toBe('bottom');
	});

	it('passes the alignment and direction through', () => {
		const anchor = { top: 100, left: 300, width: 80, height: 30 };
		expect(placeScrollingPanel(anchor, PANEL, VIEWPORT, 'end').left).toBe(180);
		expect(placeScrollingPanel(anchor, PANEL, VIEWPORT, 'start', true).left).toBe(180);
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const rect = fc.record({
			top: fc.integer({ min: 0, max: 800 }),
			left: fc.integer({ min: 0, max: 900 }),
			width: fc.integer({ min: 1, max: 100 }),
			height: fc.integer({ min: 1, max: 100 })
		});
		const size = fc.record({ width: fc.integer({ min: 50, max: 300 }), height: fc.integer({ min: 10, max: 2000 }) });

		it('never draws the capped panel over its anchor or past the viewport while there is room', () => {
			fc.assert(
				fc.property(rect, size, (anchor, panel) => {
					const p = placeScrollingPanel(anchor, panel, VIEWPORT);
					const height = Math.min(panel.height, p.maxHeight);
					const below = VIEWPORT.height - anchor.top - anchor.height - ANCHOR_GAP - VIEWPORT_MARGIN;
					const above = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
					// Only while the chosen side has the floor of room.
					fc.pre((p.side === 'bottom' ? below : above) >= Math.min(panel.height, MIN_SCROLLING_PANEL_HEIGHT));
					if (p.side === 'bottom') expect(p.top).toBeGreaterThanOrEqual(anchor.top + anchor.height);
					else expect(p.top + height).toBeLessThanOrEqual(anchor.top);
					expect(p.top).toBeGreaterThanOrEqual(VIEWPORT_MARGIN);
					expect(p.top + height).toBeLessThanOrEqual(VIEWPORT.height - VIEWPORT_MARGIN);
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});

		it('never caps a panel that fits on its side', () => {
			fc.assert(
				fc.property(rect, size, (anchor, panel) => {
					const p = placeScrollingPanel(anchor, panel, VIEWPORT);
					const below = VIEWPORT.height - anchor.top - anchor.height - ANCHOR_GAP - VIEWPORT_MARGIN;
					const above = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
					const room = p.side === 'bottom' ? below : above;
					if (panel.height <= room) expect(p.maxHeight).toBeGreaterThanOrEqual(panel.height);
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});
	});
});

describe('isUsableAnchor', () => {
	const box = (width: number, height: number) =>
		({ top: 10, left: 10, width, height, right: 10 + width, bottom: 10 + height, x: 10, y: 10 }) as DOMRect;

	it('takes an element in the document with a box', () => {
		const el = document.createElement('button');
		document.body.append(el);
		vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(box(40, 20));
		expect(isUsableAnchor(el)).toBe(true);
		el.remove();
	});

	it('refuses none, a detached element, and one with no box, such as a hidden one', () => {
		expect(isUsableAnchor(null)).toBe(false);
		expect(isUsableAnchor(undefined)).toBe(false);
		const detached = document.createElement('button');
		vi.spyOn(detached, 'getBoundingClientRect').mockReturnValue(box(40, 20));
		expect(isUsableAnchor(detached)).toBe(false);
		const hidden = document.createElement('button');
		document.body.append(hidden);
		const rect = vi.spyOn(hidden, 'getBoundingClientRect');
		rect.mockReturnValue(box(0, 0));
		expect(isUsableAnchor(hidden)).toBe(false);
		rect.mockReturnValue(box(40, 0));
		expect(isUsableAnchor(hidden)).toBe(false);
		rect.mockReturnValue(box(0, 20));
		expect(isUsableAnchor(hidden)).toBe(false);
		hidden.remove();
	});
});
