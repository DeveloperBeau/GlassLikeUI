/**
 * The pure helpers behind dragSnap and dragSurface: constants, the maths that
 * turns a drag into a fraction, and the release decisions. Internal; dragSnap
 * re-exports the public names.
 */

/**
 * The inline transition written for every animated move. It reads the
 * reduced-motion aware token, so `prefers-reduced-motion` and
 * `data-reduced-motion` (which set it to 0s) switch the animation off.
 */
export const SHEET_TRANSITION =
	'transform var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1))';

/**
 * Share of the smallest detent's height that the sheet must be pulled below it,
 * on release, to count as a dismissal. 0.3 means a sheet at a 50% detent
 * dismisses once dragged below 35% of the viewport.
 */
export const SHEET_DISMISS_FRACTION = 0.3;

/** The `--sheet-y` value for a visible fraction of the viewport (1 = fully open). */
export function sheetYForFraction(fraction: number): string {
	return `${(1 - fraction) * 100}vh`;
}

export interface PointerSample {
	y: number;
	t: number;
}

/** Clamp a detent index into range; 0 when there are no detents. */
export function clampIndex(i: number, len: number): number {
	// An empty list yields 0: Math.min(i, -1) then Math.max(0, ...) collapses there.
	return Math.max(0, Math.min(i, len - 1));
}

/** The fraction at an index, falling back to the first detent then 0. */
export function detentAt(detents: number[], index: number): number {
	return detents[index] ?? detents[0] ?? 0;
}

/**
 * Rubber-band a fraction dragged beyond the detent range, so overshoot moves
 * at a reduced rate instead of tracking the pointer one-to-one.
 */
export function applyRubberBand(
	fraction: number,
	minDetent: number,
	maxDetent: number,
	rubber: number
): number {
	if (fraction > maxDetent) return maxDetent + (fraction - maxDetent) * rubber;
	if (fraction < minDetent) return minDetent - (minDetent - fraction) * rubber;
	return fraction;
}

/** The fraction to render for a dragged position: rubber-banded past the detents, except that a dismissable sheet follows the finger one to one down to closed. */
export function resolveDragFraction(
	fraction: number,
	minDetent: number,
	maxDetent: number,
	rubber: number,
	canDismiss: boolean
): number {
	if (canDismiss && fraction < minDetent) return Math.max(fraction, 0);
	return applyRubberBand(fraction, minDetent, maxDetent, rubber);
}

/** Whether a release dismisses the sheet: pulled more than SHEET_DISMISS_FRACTION of the smallest detent below it, or flicked down faster than the velocity threshold at or below it (`velocity` is px/s along y, positive downward). */
export function shouldDismiss(
	finalFraction: number,
	minDetent: number,
	velocity: number,
	velocityThreshold: number
): boolean {
	if (!Number.isFinite(finalFraction) || !Number.isFinite(minDetent) || minDetent <= 0) {
		return false;
	}
	const pulledPast = minDetent - finalFraction > minDetent * SHEET_DISMISS_FRACTION;
	const flickedDown =
		Number.isFinite(velocity) && velocity > velocityThreshold && finalFraction <= minDetent;
	return pulledPast || flickedDown;
}

/** Whether a press at `target` may start a sheet drag: it sits in an element matching `regionSelector` inside `boundary`, with no button, link or field in between. */
export function isDragStartAllowed(
	target: Element | null,
	boundary: Element,
	regionSelector: string
): boolean {
	if (!target || !boundary.contains(target)) return false;
	for (let node: Element | null = target; node && node !== boundary; node = node.parentElement) {
		if (node.matches(DRAG_BLOCKER_SELECTOR)) return false;
		if (node.matches(regionSelector)) return true;
	}
	return false;
}

/** Elements a press on which is meant for the element, never for a drag. */
export const DRAG_BLOCKER_SELECTOR =
	'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="menuitem"], [contenteditable]:not([contenteditable="false"])';

/**
 * Pick the detent to settle on: a flick faster than the threshold moves one
 * step in its direction, otherwise snap to whichever detent is nearest.
 */
export function chooseNextIndex(
	currentIndex: number,
	velocity: number,
	threshold: number,
	finalFraction: number,
	detents: number[]
): number {
	if (Math.abs(velocity) > threshold) {
		// Clamp the step: a currentIndex outside the list would otherwise step to
		// an unindexable position (e.g. -1) rather than a real detent.
		const stepped = velocity < 0 ? currentIndex + 1 : currentIndex - 1;
		return clampIndex(stepped, detents.length);
	}
	return nearestDetentIndex(finalFraction, detents);
}

/** Index of the detent closest to `fraction`; ties resolve to the lower index. */
export function nearestDetentIndex(fraction: number, detents: number[]): number {
	let bestIndex = 0;
	let bestDistance = Infinity;
	for (const [i, value] of detents.entries()) {
		if (value === undefined) continue;
		const d = Math.abs(value - fraction);
		if (d < bestDistance) {
			bestDistance = d;
			bestIndex = i;
		}
	}
	return bestIndex;
}

/** How many pointer samples the velocity window keeps. */
export const SAMPLE_WINDOW = 5;

/**
 * Append a sample, keeping at most SAMPLE_WINDOW of them. Velocity is measured
 * across this window so a release reflects the recent flick rather than the
 * whole gesture. Returns a new array; the input is not mutated.
 */
export function pushSample(
	samples: PointerSample[],
	sample: PointerSample,
	max = SAMPLE_WINDOW
): PointerSample[] {
	const next = [...samples, sample];
	return next.length > max ? next.slice(next.length - max) : next;
}

/** Average pointer velocity in px/s across the sample window; 0 if unknowable. */
export function computeVelocity(samples: PointerSample[]): number {
	if (samples.length < 2) return 0;
	const first = samples[0];
	const last = samples[samples.length - 1];
	if (!first || !last) return 0;
	const dt = (last.t - first.t) / 1000;
	if (dt <= 0) return 0;
	const velocity = (last.y - first.y) / dt;
	// A vanishingly small dt overflows the division to Infinity, which would
	// then clear every velocity threshold and force a flick snap.
	return Number.isFinite(velocity) ? velocity : 0;
}

export function findScrollableAncestor(el: Element | null, stopAt: Element): HTMLElement | null {
	for (let node: Element | null = el; node && node !== stopAt; node = node.parentElement) {
		// Overflow first: reading the computed style costs far more, and most
		// elements have nothing to scroll.
		if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight) {
			const overflowY = getComputedStyle(node).overflowY;
			if (overflowY === 'auto' || overflowY === 'scroll') return node;
		}
	}
	return null;
}

/** The largest scroll offset among the vertical scrollers from `el` up to `stopAt`, so a nested scroller at its top inside a scrolled one still counts as scrolled. */
export function highestScrollTop(el: Element | null, stopAt: Element): number {
	let highest = 0;
	for (
		let scroller = findScrollableAncestor(el, stopAt);
		scroller;
		scroller = findScrollableAncestor(scroller.parentElement, stopAt)
	) {
		highest = Math.max(highest, scroller.scrollTop);
	}
	return highest;
}

export const DEFAULT_DETENT_FRACTIONS = {
	small: 0.25,
	medium: 0.5,
	large: 0.9,
	fullscreen: 1
} as const;

export type SheetDetentName = keyof typeof DEFAULT_DETENT_FRACTIONS;

export function detentFractions(names: readonly SheetDetentName[]): number[] {
	return names.map((n) => DEFAULT_DETENT_FRACTIONS[n]);
}

/** A custom detent: a share of the viewport height, mirroring SwiftUI's `.fraction`. */
export interface SheetFractionDetent {
	/** The visible share of the viewport height, from 0 to 1. */
	fraction: number;
}

/** A custom detent: a fixed visible height in CSS pixels, mirroring SwiftUI's `.height`. */
export interface SheetHeightDetent {
	/** The visible height in CSS pixels. Capped at the viewport height. */
	height: number;
}

/** A sheet detent: one of the named sizes, a fraction of the viewport, or a height. */
export type SheetDetent = SheetDetentName | SheetFractionDetent | SheetHeightDetent;

/** Clamp a fraction into 0..1, treating anything that is not a finite number as 0. */
function clampFraction(fraction: number): number {
	return Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
}

/**
 * The visible share of the viewport for a detent. A height detent is divided by
 * `viewportHeight`, and is 0 while that is unknown (no window yet).
 */
export function resolveDetentFraction(detent: SheetDetent, viewportHeight: number): number {
	if (typeof detent === 'string') return DEFAULT_DETENT_FRACTIONS[detent] ?? 0;
	if ('fraction' in detent) return clampFraction(detent.fraction);
	// An unknown (0) or invalid viewport height divides to Infinity, NaN or a
	// negative number, all of which clampFraction turns into 0.
	return clampFraction(detent.height / viewportHeight);
}

/** The words the sheet's grabber reads out. Pass some or all to `Sheet`'s `labels` to translate them. */
export interface SheetLabels {
	/** The grabber slider's name. */
	size: string;
	small: string;
	medium: string;
	large: string;
	fullscreen: string;
	/** A height detent, given its whole number of CSS pixels. */
	pixels: (height: number) => string;
}

/** The English defaults. */
export const DEFAULT_SHEET_LABELS: Readonly<SheetLabels> = {
	size: 'Sheet size',
	small: 'Small',
	medium: 'Medium',
	large: 'Large',
	fullscreen: 'Full screen',
	pixels: (height) => `${height} pixels`
};

/** The defaults with any given labels laid over them. */
export function sheetLabels(overrides: Partial<SheetLabels> = {}): SheetLabels {
	return { ...DEFAULT_SHEET_LABELS, ...overrides };
}

/** How a detent is read out: its name, a percentage of the screen, or a height in pixels. */
export function detentLabel(detent: SheetDetent, labels: SheetLabels = DEFAULT_SHEET_LABELS): string {
	if (typeof detent === 'string') return labels[detent] ?? detent;
	if ('fraction' in detent) return `${Math.round(clampFraction(detent.fraction) * 100)}%`;
	return labels.pixels(Math.round(detent.height));
}

/**
 * Whether a sheet at this fraction counts as full height: at or above the large
 * detent. An inset sheet meets the screen edges there, as on iOS 26.
 */
export function isFullHeightFraction(fraction: number): boolean {
	return fraction >= DEFAULT_DETENT_FRACTIONS.large;
}

/** A detent as the sheet uses it: the value the consumer passed and its resolved fraction. */
export interface DetentLevel<D extends SheetDetent = SheetDetent> {
	detent: D;
	fraction: number;
}

/**
 * The detents the sheet moves between: each resolved against the viewport,
 * sorted smallest first, with detents that resolve to the same fraction
 * collapsed into the first one given. So a list passed out of order, a height
 * capped at the viewport next to `fullscreen`, or `{ fraction: 0.5 }` next to
 * `medium` still gives one ordered set of distinct sizes. The sort is stable.
 */
export function normalizeDetents<D extends SheetDetent>(
	detents: readonly D[],
	viewportHeight: number
): DetentLevel<D>[] {
	const sorted = detents
		.map((detent) => ({ detent, fraction: resolveDetentFraction(detent, viewportHeight) }))
		.sort((a, b) => a.fraction - b.fraction);
	const levels: DetentLevel<D>[] = [];
	for (const level of sorted) {
		if (levels.at(-1)?.fraction === level.fraction) continue;
		levels.push(level);
	}
	return levels;
}

/**
 * The index in `levels` of a detent: the level with its fraction, which is the
 * detent itself or the one it collapsed into (levels have distinct fractions),
 * else the level nearest in size (the smaller on a tie). 0 for no levels.
 */
export function levelIndexOf(
	levels: readonly DetentLevel[],
	detent: SheetDetent,
	viewportHeight: number
): number {
	return nearestDetentIndex(
		resolveDetentFraction(detent, viewportHeight),
		levels.map((level) => level.fraction)
	);
}

/** Whether `levels` offers a detent's size: the detent itself, or one it collapsed into. */
export function isDetentOffered(
	levels: readonly DetentLevel[],
	detent: SheetDetent,
	viewportHeight: number
): boolean {
	const fraction = resolveDetentFraction(detent, viewportHeight);
	return levels.some((level) => level.fraction === fraction);
}

/**
 * The detent a sheet opens at: `initial` when its size is offered, else the
 * smallest level, else `initial` itself when there are no levels.
 */
export function openingDetent<D extends SheetDetent>(
	levels: readonly DetentLevel<D>[],
	initial: D,
	viewportHeight: number
): D {
	if (isDetentOffered(levels, initial, viewportHeight)) return initial;
	return levels[0]?.detent ?? initial;
}

/**
 * A detent's value as a string: its name, `f:<fraction>` or `h:<height>`. Two
 * detent objects with the same value give the same key.
 */
export function detentKey(detent: SheetDetent): string {
	if (typeof detent === 'string') return detent;
	if ('fraction' in detent) return `f:${detent.fraction}`;
	return `h:${detent.height}`;
}
