/**
 * Svelte action: drag-to-snap gesture.
 *
 * Attaches pointer handlers to a handle element and drags a target surface
 * between a set of named detent positions. Velocity-based snap on release,
 * rubber-band feel when dragged past bounds. When `onDismiss` is given, pulling
 * the surface below its smallest detent tracks the finger one to one, and a long
 * enough pull (or a downward flick) dismisses it instead of snapping back.
 *
 * Usage:
 *   <div use:dragSnap={{
 *     target: sheetEl,
 *     detents: [0.25, 0.5, 0.9],
 *     initial: 1,
 *     onSnap: (i) => currentDetent = i
 *   }}>...</div>
 */

import { dragSurface } from './dragSurface';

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
}

export function dragSnap(
	node: HTMLElement,
	initialOptions: DragSnapOptions
): { update(newOptions: DragSnapOptions): void; destroy(): void } {
	return dragSurface(node, initialOptions);
}

export {
	DEFAULT_DETENT_FRACTIONS,
	DRAG_BLOCKER_SELECTOR,
	SAMPLE_WINDOW,
	SHEET_DISMISS_FRACTION,
	SHEET_TRANSITION,
	applyRubberBand,
	chooseNextIndex,
	clampIndex,
	computeVelocity,
	detentAt,
	detentFractions,
	isDragStartAllowed,
	nearestDetentIndex,
	pushSample,
	resolveDragFraction,
	shouldDismiss,
	sheetYForFraction
} from './dragSnapMath';
export type {
	PointerSample,
	SheetDetent,
	SheetDetentName,
	SheetFractionDetent,
	SheetHeightDetent,
	SheetLabels
} from './dragSnapMath';
