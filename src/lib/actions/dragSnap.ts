/**
 * Svelte action: drag-to-snap gesture.
 *
 * Attaches pointer handlers to a handle element and drags a target surface
 * between a set of named detent positions. Velocity-based snap on release,
 * rubber-band feel when dragged past bounds. When `onDismiss` is given, pulling
 * the surface below its smallest detent tracks the finger one to one, and a long
 * enough pull (or a downward flick) dismisses it instead of snapping back.
 * Presses that `canStartAfterSlop` accepts only arm a candidate, which becomes
 * a drag once it moves down past the slop with its scroller at the top (see
 * sheetBodyDrag), so taps and native scrolling there keep working.
 *
 * Usage:
 *   <div use:dragSnap={{
 *     target: sheetEl,
 *     detents: [0.25, 0.5, 0.9],
 *     initial: 1,
 *     onSnap: (i) => currentDetent = i
 *   }}>...</div>
 */

import { BODY_DRAG_SLOP, bodyDragIntent } from './sheetBodyDrag';
import {
	browserMotionEnvironment,
	prefersReducedMotion,
	type MotionEnvironment
} from './reducedMotion';

export interface DragSnapOptions {
	/** Element whose transform is manipulated. If omitted, uses the node itself. */
	target?: HTMLElement | null | undefined;
	/** Detent positions as viewport-height fractions (0..1). Higher = taller sheet. */
	detents: number[];
	/** Initial detent index. */
	initial?: number;
	/** Called when drag snaps to a detent. */
	onSnap?: (index: number, fraction: number) => void;
	/** Called each animation frame during drag. */
	onDrag?: (offsetY: number, currentFraction: number) => void;
	/** Rubber-band coefficient when past max detent. Default 0.3. */
	rubberBand?: number;
	/** px/s threshold for velocity-based snap. Default 500. */
	velocityThreshold?: number;
	/** Skip drag when target is a scrollable container whose scrollTop > 0. Default true. */
	respectScroll?: boolean;
	/** Disable the gesture. */
	disabled?: boolean;
	/**
	 * Called when a release dismisses the surface (see `shouldDismiss`). The
	 * surface has already been sent down and out by then. When absent, dragging
	 * below the smallest detent rubber-bands and snaps back, exactly as before.
	 */
	onDismiss?: () => void;
	/**
	 * Decides whether a pointer press may start a drag. Receives the pointerdown
	 * event. Omit to allow every press on the node.
	 */
	canStart?: (event: PointerEvent) => boolean;
	/**
	 * Decides whether a press that `canStart` refused may still become a drag
	 * once it has moved `dragSlop` px, mostly downward, with every scroller
	 * between it and the node at the top. Until then the pointer is not captured
	 * and the surface does not move. Omit to start drags only from `canStart`.
	 */
	canStartAfterSlop?: ((event: PointerEvent) => boolean) | undefined;
	/** Travel in px before a `canStartAfterSlop` press is judged. Default BODY_DRAG_SLOP. */
	dragSlop?: number | undefined;
	/** Motion preferences: under reduced motion every move is written with no transition. Defaults to the running page. */
	env?: MotionEnvironment | undefined;
}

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

export function dragSnap(node: HTMLElement, initialOptions: DragSnapOptions) {
	let options = { ...initialOptions };
	let currentIndex = clampIndex(options.initial ?? 0, options.detents.length);

	let dragging = false;
	let pointerId: number | null = null;
	let startY = 0;
	let startFraction = detentAt(options.detents, currentIndex);
	let samples: PointerSample[] = [];
	// A press armed by canStartAfterSlop that has not yet moved far enough.
	let candidate: { pointerId: number; x: number; y: number; target: Element | null } | null =
		null;

	const target = () => options.target ?? node;

	function applyFraction(fraction: number, animate: boolean) {
		// target() falls back to `node`, so there is always an element.
		const el = target();
		// Decided per move rather than trusting the token alone: a page without the
		// token stylesheet would otherwise still animate through the fallback.
		const reduced = animate && prefersReducedMotion(options.env ?? browserMotionEnvironment());
		el.style.transition = animate && !reduced ? SHEET_TRANSITION : 'none';
		el.style.setProperty('--sheet-y', sheetYForFraction(fraction));
	}

	function onPointerDown(event: PointerEvent) {
		if (options.disabled) return;
		if (event.button !== undefined && event.button !== 0) return;
		if (options.canStart && !options.canStart(event)) {
			armCandidate(event);
			return;
		}

		if (options.respectScroll !== false) {
			const scrollable = findScrollableAncestor(event.target as Element | null, node);
			if (scrollable && scrollable.scrollTop > 0) return;
		}

		beginDrag(event);
	}

	function armCandidate(event: PointerEvent) {
		if (dragging || !options.canStartAfterSlop?.(event)) return;
		candidate = {
			pointerId: event.pointerId,
			x: event.clientX ?? 0,
			y: event.clientY,
			target: event.target as Element | null
		};
	}

	function beginDrag(event: PointerEvent) {
		candidate = null;
		dragging = true;
		pointerId = event.pointerId;
		startY = event.clientY;
		startFraction = detentAt(options.detents, currentIndex);
		samples = [{ y: event.clientY, t: performance.now() }];

		try {
			node.setPointerCapture(event.pointerId);
		} catch {
			/* jsdom / test env may not support */
		}
	}

	/** Settle a candidate on a move; true when it has just become a drag. */
	function resolveCandidate(event: PointerEvent): boolean {
		if (!candidate || event.pointerId !== candidate.pointerId) return false;
		const intent = bodyDragIntent(
			(event.clientX ?? 0) - candidate.x,
			event.clientY - candidate.y,
			highestScrollTop(candidate.target, node),
			options.dragSlop ?? BODY_DRAG_SLOP
		);
		if (intent === 'pending') return false;
		if (intent === 'reject') {
			candidate = null;
			return false;
		}
		// Measured from here, not from the press, so the surface does not jump by
		// the slop it has already travelled.
		beginDrag(event);
		return true;
	}

	function onPointerMove(event: PointerEvent) {
		if (resolveCandidate(event)) return;
		if (!dragging || event.pointerId !== pointerId) return;

		const viewportH = window.innerHeight || 1;
		const deltaY = event.clientY - startY;
		const fractionDelta = -deltaY / viewportH;

		const newFraction = resolveDragFraction(
			startFraction + fractionDelta,
			Math.min(...options.detents),
			Math.max(...options.detents),
			options.rubberBand ?? 0.3,
			options.onDismiss !== undefined
		);

		applyFraction(newFraction, false);
		samples = pushSample(samples, { y: event.clientY, t: performance.now() });
		options.onDrag?.(deltaY, newFraction);
	}

	function onPointerUp(event: PointerEvent) {
		if (candidate?.pointerId === event.pointerId) candidate = null;
		if (!dragging || event.pointerId !== pointerId) return;
		dragging = false;
		pointerId = null;

		const viewportH = window.innerHeight || 1;
		const finalFraction = startFraction + -(event.clientY - startY) / viewportH;
		const velocity = computeVelocity(samples);
		const velocityThreshold = options.velocityThreshold ?? 500;

		if (
			options.onDismiss &&
			shouldDismiss(finalFraction, Math.min(...options.detents), velocity, velocityThreshold)
		) {
			// Down and out, then hand over: the caller's close path takes it from here.
			applyFraction(0, true);
			try {
				node.releasePointerCapture(event.pointerId);
			} catch {
				/* noop */
			}
			options.onDismiss();
			return;
		}

		currentIndex = chooseNextIndex(
			currentIndex,
			velocity,
			velocityThreshold,
			finalFraction,
			options.detents
		);
		const snappedFraction = detentAt(options.detents, currentIndex);
		applyFraction(snappedFraction, true);
		options.onSnap?.(currentIndex, snappedFraction);

		try {
			node.releasePointerCapture(event.pointerId);
		} catch {
			/* noop */
		}
	}

	function onPointerCancel(event: PointerEvent) {
		// A cancelled candidate never moved the surface, so there is nothing to undo.
		if (candidate?.pointerId === event.pointerId) candidate = null;
		if (!dragging || event.pointerId !== pointerId) return;
		dragging = false;
		pointerId = null;
		applyFraction(detentAt(options.detents, currentIndex), true);
	}

	node.addEventListener('pointerdown', onPointerDown);
	node.addEventListener('pointermove', onPointerMove);
	node.addEventListener('pointerup', onPointerUp);
	node.addEventListener('pointercancel', onPointerCancel);

	// Start at closed (100vh offset) then animate into the initial detent
	// on the next frame so the sheet's entry reads as a spring.
	const el = target();
	el.style.transition = 'none';
	el.style.setProperty('--sheet-y', '100vh');
	const raf =
		typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb: () => void) => cb();
	raf(() => applyFraction(detentAt(options.detents, currentIndex), true));

	return {
		update(newOptions: DragSnapOptions) {
			options = { ...newOptions };
			currentIndex = clampIndex(options.initial ?? currentIndex, options.detents.length);
			applyFraction(detentAt(options.detents, currentIndex), true);
		},
		destroy() {
			node.removeEventListener('pointerdown', onPointerDown);
			node.removeEventListener('pointermove', onPointerMove);
			node.removeEventListener('pointerup', onPointerUp);
			node.removeEventListener('pointercancel', onPointerCancel);
		}
	};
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
	for (let i = 0; i < detents.length; i++) {
		const value = detents[i];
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

function findScrollableAncestor(el: Element | null, stopAt: Element): HTMLElement | null {
	let node: Element | null = el;
	while (node && node !== stopAt) {
		if (node instanceof HTMLElement) {
			const overflowY = getComputedStyle(node).overflowY;
			if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
				return node;
			}
		}
		node = node.parentElement;
	}
	return null;
}

/** The largest scroll offset among the vertical scrollers from `el` up to `stopAt`, so a nested scroller at its top inside a scrolled one still counts as scrolled. */
function highestScrollTop(el: Element | null, stopAt: Element): number {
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
