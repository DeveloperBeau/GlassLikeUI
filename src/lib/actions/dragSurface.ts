/**
 * The drag-to-snap engine behind dragSnap and the Sheet. It takes the public
 * dragSnap options plus the body drag options, which stay internal: presses
 * that `canStartAfterSlop` accepts only arm a candidate, which becomes a drag
 * once it moves down past the slop with its scroller at the top (see
 * sheetBodyDrag), so taps and native scrolling there keep working.
 */

import type { DragSnapOptions } from './dragSnap';
import { BODY_DRAG_SLOP, bodyDragIntent } from './sheetBodyDrag';
import {
	browserMotionEnvironment,
	prefersReducedMotion,
	type MotionEnvironment
} from './reducedMotion';
import {
	SHEET_TRANSITION,
	chooseNextIndex,
	clampIndex,
	computeVelocity,
	detentAt,
	findScrollableAncestor,
	highestScrollTop,
	pushSample,
	resolveDragFraction,
	shouldDismiss,
	sheetYForFraction,
	type PointerSample
} from './dragSnapMath';

export interface DragSurfaceOptions extends DragSnapOptions {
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

export function dragSurface(node: HTMLElement, initialOptions: DragSurfaceOptions) {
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
		update(newOptions: DragSurfaceOptions) {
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
