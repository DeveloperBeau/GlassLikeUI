/**
 * Where a panel that grows out of a control goes, and how it grows. Popover and
 * Menu use these, so the decisions are plain functions that mutation testing
 * reaches (Stryker cannot instrument .svelte files). Internal.
 */

/** A box in viewport pixels, as getBoundingClientRect reports it. */
export interface AnchorRect {
	top: number;
	left: number;
	width: number;
	height: number;
}

/** A width and a height in pixels. */
export interface PanelSize {
	width: number;
	height: number;
}

/** Which edge of the panel lines up with the matching edge of the anchor. */
export type AnchorAlignment = 'start' | 'center' | 'end';

/** The side of the anchor the panel sits on. */
export type AnchorSide = 'top' | 'bottom';

/** Below this viewport width the layout is compact (an iPhone in portrait), so a popover becomes a sheet. */
export const COMPACT_WIDTH = 600;

/** Space between the anchor and the panel. */
export const ANCHOR_GAP = 8;

/** The closest the panel comes to a viewport edge. */
export const VIEWPORT_MARGIN = 8;

/** True when the viewport is too narrow for an anchored popover, as in a compact size class. */
export function isCompactWidth(viewportWidth: number): boolean {
	return viewportWidth < COMPACT_WIDTH;
}

/**
 * Whether a panel can grow out of `anchor` and sit beside it: the element is
 * in the document and has a box. A detached or hidden anchor has none, and a
 * grow from it would start at the viewport's top left corner.
 */
export function isUsableAnchor(anchor: Element | null | undefined): anchor is Element {
	if (!anchor || !anchor.isConnected) return false;
	const box = anchor.getBoundingClientRect();
	return box.width > 0 && box.height > 0;
}

/** Where an anchored panel goes, and the point inside it that it grows from. */
export interface AnchorPlacement {
	top: number;
	left: number;
	side: AnchorSide;
	/** The anchor's centre, from the panel's top left, kept inside the panel. */
	originX: number;
	originY: number;
}

function clamp(value: number, min: number, max: number): number {
	// When the panel is wider than the room, the start edge wins.
	return Math.max(min, Math.min(value, max));
}

/**
 * Places a panel next to its anchor. It goes below the anchor when it fits
 * there, else above when it fits there, else on the side with more room. The
 * horizontal edge follows `align` (logical, so swapped under right to left
 * text), then the panel is kept `VIEWPORT_MARGIN` inside the viewport.
 */
export function placeAnchored(
	anchor: AnchorRect,
	panel: PanelSize,
	viewport: PanelSize,
	align: AnchorAlignment = 'start',
	rtl = false,
	lockedSide?: AnchorSide | undefined
): AnchorPlacement {
	const below = viewport.height - (anchor.top + anchor.height) - ANCHOR_GAP - VIEWPORT_MARGIN;
	const above = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
	// Below when it fits there. Otherwise the roomier side, which is above
	// whenever the panel fits above, and below on a tie.
	// A `lockedSide` keeps the side chosen earlier, so the panel never flips while it is open.
	const side: AnchorSide = lockedSide ?? (panel.height <= below || below >= above ? 'bottom' : 'top');

	const rawTop =
		side === 'bottom'
			? anchor.top + anchor.height + ANCHOR_GAP
			: anchor.top - ANCHOR_GAP - panel.height;
	const top = clamp(rawTop, VIEWPORT_MARGIN, viewport.height - VIEWPORT_MARGIN - panel.height);

	const physical = rtl ? (align === 'start' ? 'end' : align === 'end' ? 'start' : align) : align;
	let rawLeft: number;
	if (physical === 'start') rawLeft = anchor.left;
	else if (physical === 'end') rawLeft = anchor.left + anchor.width - panel.width;
	else rawLeft = anchor.left + (anchor.width - panel.width) / 2;
	const left = clamp(rawLeft, VIEWPORT_MARGIN, viewport.width - VIEWPORT_MARGIN - panel.width);

	return {
		top,
		left,
		side,
		originX: clamp(anchor.left + anchor.width / 2 - left, 0, panel.width),
		originY: clamp(anchor.top + anchor.height / 2 - top, 0, panel.height)
	};
}

/**
 * The least height a scrolling panel is given, about one 44px menu row with
 * the panel's padding, so it never collapses with focus inside it. When even
 * that does not fit beside the anchor, the panel is kept on screen over it.
 */
export const MIN_SCROLLING_PANEL_HEIGHT = 60;

/** An AnchorPlacement for a panel that scrolls inside when it is taller than its room. */
export interface ScrollingPlacement extends AnchorPlacement {
	/** The room on the chosen side, in pixels: the panel's max height. Never under a row (see MIN_SCROLLING_PANEL_HEIGHT). */
	maxHeight: number;
}

/**
 * Places a panel that scrolls its own content, as an iOS menu does. The side
 * is the one placeAnchored chooses (or `lockedSide`). A panel taller than the
 * room on that side is capped to the room and scrolls inside, so it never
 * covers its anchor. A panel that fits is placed exactly as placeAnchored
 * places it.
 */
export function placeScrollingPanel(
	anchor: AnchorRect,
	panel: PanelSize,
	viewport: PanelSize,
	align: AnchorAlignment = 'start',
	rtl = false,
	lockedSide?: AnchorSide | undefined
): ScrollingPlacement {
	const roomOn = (side: AnchorSide) =>
		side === 'bottom'
			? viewport.height - (anchor.top + anchor.height) - ANCHOR_GAP - VIEWPORT_MARGIN
			: anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
	const floor = Math.min(panel.height, MIN_SCROLLING_PANEL_HEIGHT);
	// A locked side that has shrunk below a row, as the trigger scrolls to an
	// edge, is given up, so the panel flips rather than collapsing. Not once the
	// trigger has left the viewport: the panel then goes with it (followAnchor).
	const inView = anchor.top + anchor.height > 0 && anchor.top < viewport.height;
	const lock = lockedSide !== undefined && (!inView || roomOn(lockedSide) >= floor) ? lockedSide : undefined;
	const side = placeAnchored(anchor, panel, viewport, align, rtl, lock).side;
	const maxHeight = Math.max(floor, roomOn(side));
	const height = Math.min(panel.height, maxHeight);
	return { ...placeAnchored(anchor, { width: panel.width, height }, viewport, align, rtl, side), maxHeight };
}

/** The transform that lays a panel exactly over its anchor, the first frame of the grow. */
export interface MorphStart {
	translateX: number;
	translateY: number;
	scaleX: number;
	scaleY: number;
}

/** The smallest scale used, so a zero sized anchor never collapses the panel to nothing. */
export const MIN_MORPH_SCALE = 0.01;

/**
 * The start of a grow from the anchor's glass: with `transform-origin: 0 0`,
 * this transform shrinks the panel onto the anchor's box. Animating from it to
 * no transform makes the panel grow out of the control, as menus and popovers
 * do on iOS 26.
 */
export function morphStart(anchor: AnchorRect, panel: AnchorRect): MorphStart {
	const scale = (part: number, whole: number) =>
		whole > 0 ? Math.max(MIN_MORPH_SCALE, part / whole) : 1;
	return {
		translateX: anchor.left - panel.left,
		translateY: anchor.top - panel.top,
		scaleX: scale(anchor.width, panel.width),
		scaleY: scale(anchor.height, panel.height)
	};
}

/** The CSS transform for a MorphStart. */
export function morphTransform(start: MorphStart): string {
	return `translate(${start.translateX}px, ${start.translateY}px) scale(${start.scaleX}, ${start.scaleY})`;
}

/** How long the grow from the anchor runs, matching --transition-spring. */
export const GROW_DURATION_MS = 400;

/** The easing of the grow, matching --transition-spring. */
export const GROW_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Grows a panel out of its anchor with the Web Animations API. Under reduced
 * motion it fades in instead, with no change of size or place. Returns the
 * animation, or null where the browser has no `animate`.
 */
export function playGrow(panel: HTMLElement, anchor: Element, reducedMotion: boolean): Animation | null {
	if (typeof panel.animate !== 'function') return null;
	if (reducedMotion) {
		return panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
	}
	const start = morphStart(anchor.getBoundingClientRect(), panel.getBoundingClientRect());
	return panel.animate(
		[
			{ transformOrigin: '0 0', transform: morphTransform(start), opacity: 0 },
			{ opacity: 1, offset: 0.5 },
			{ transformOrigin: '0 0', transform: 'none', opacity: 1 }
		],
		{ duration: GROW_DURATION_MS, easing: GROW_EASING }
	);
}

/**
 * The side of the anchor for a panel that can reveal a part beside it (the
 * anchored ActionSheet's Cancel). The panel and the revealed part, with the
 * gap between them, are sized together, so the part has room on the far side
 * from the anchor whenever the viewport allows: below when that fits, else
 * above when that fits. When neither side fits both, the side is the one
 * `placeAnchored` would choose for the panel alone, and the part then takes
 * the near side (see revealOffset).
 */
export function revealSide(
	anchor: AnchorRect,
	panel: PanelSize,
	revealHeight: number,
	viewport: PanelSize
): AnchorSide {
	const needed = panel.height + ANCHOR_GAP + revealHeight;
	const below = viewport.height - (anchor.top + anchor.height) - ANCHOR_GAP - VIEWPORT_MARGIN;
	const above = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
	if (needed <= below) return 'bottom';
	if (needed <= above) return 'top';
	return placeAnchored(anchor, panel, viewport).side;
}

/**
 * Where a part revealed beside an anchored panel goes, as an offset from the
 * panel's top: the anchored ActionSheet's Cancel, which shows on keyboard
 * focus. It is drawn over the page, never in the panel's flow, so the
 * panel's rows never move. It goes on the panel's far side from the anchor
 * when it fits there, else on the near side, and is then kept inside the
 * viewport (over the panel only when neither side has room).
 */
export function revealOffset(
	side: AnchorSide,
	panelTop: number,
	panelHeight: number,
	revealHeight: number,
	viewportHeight: number
): number {
	const above = -(ANCHOR_GAP + revealHeight);
	const below = panelHeight + ANCHOR_GAP;
	const fits = (offset: number) =>
		panelTop + offset >= VIEWPORT_MARGIN && panelTop + offset + revealHeight <= viewportHeight - VIEWPORT_MARGIN;
	const [far, near] = side === 'top' ? [above, below] : [below, above];
	const offset = fits(far) ? far : fits(near) ? near : far;
	return clamp(panelTop + offset, VIEWPORT_MARGIN, viewportHeight - VIEWPORT_MARGIN - revealHeight) - panelTop;
}

/**
 * Where a panel that follows its anchor goes once the anchor has scrolled out
 * of the viewport. It stays its gap from the anchor, off screen with it, rather
 * than being held at the viewport's edge over content it no longer belongs to.
 * While the anchor is in view the placement is returned as it is.
 */
export function followAnchor<T extends AnchorPlacement>(
	placement: T,
	anchor: AnchorRect,
	panelHeight: number,
	viewportHeight: number
): T {
	const inView = anchor.top + anchor.height > 0 && anchor.top < viewportHeight;
	if (inView) return placement;
	const top =
		placement.side === 'bottom'
			? anchor.top + anchor.height + ANCHOR_GAP
			: anchor.top - ANCHOR_GAP - panelHeight;
	return { ...placement, top };
}
