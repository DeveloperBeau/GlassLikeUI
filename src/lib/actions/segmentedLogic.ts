/**
 * The decisions SegmentedControl makes, as plain functions, so mutation testing
 * reaches them (Stryker cannot instrument .svelte files). The control is a
 * WAI-ARIA radio group: one tab stop, arrow keys move and select, disabled
 * segments are skipped. Internal.
 */

import { rovingTarget } from './rovingIndex';

/** The parts of a segment these decisions read. */
export interface SegmentState {
	value: string;
	disabled?: boolean | undefined;
}

/** Whether a segment can be chosen: neither it nor the whole control is disabled. */
export function isSegmentSelectable(segment: SegmentState | undefined, controlDisabled: boolean): boolean {
	return segment !== undefined && !controlDisabled && segment.disabled !== true;
}

/**
 * The index of the segment that takes the tab stop: the selected one when it
 * can be chosen, otherwise the first that can. -1 when none can, so the
 * control drops out of the tab order.
 */
export function segmentTabStop(
	segments: readonly SegmentState[],
	value: string | undefined,
	controlDisabled: boolean
): number {
	const selected = segments.findIndex((s) => s.value === value);
	if (isSegmentSelectable(segments[selected], controlDisabled)) return selected;
	return segments.findIndex((s) => isSegmentSelectable(s, controlDisabled));
}

/**
 * The index of the segment an arrow key moves to from the segment at
 * `focused`, skipping the ones that cannot be chosen and wrapping at the ends.
 * Both arrow axes move, as in a native radio group, and Left and Right swap in
 * a right to left layout. Null when the key does nothing.
 */
export function segmentKeyTarget(
	key: string,
	segments: readonly SegmentState[],
	focused: number,
	controlDisabled: boolean,
	isRightToLeft: boolean
): number | null {
	const selectable = segments
		.map((s, index) => (isSegmentSelectable(s, controlDisabled) ? index : -1))
		.filter((index) => index !== -1);
	const target = rovingTarget(key, selectable.indexOf(focused), selectable.length, {
		orientation: 'both',
		isRightToLeft,
		wraps: true,
		jumpsToEnds: false
	});
	return target === null ? null : selectable[target]!;
}

/** A segment's horizontal extent on screen. */
export interface SegmentSpan {
	left: number;
	right: number;
}

/**
 * The index of the segment a dragged thumb is over at `x`: the one whose span
 * holds it, else the nearest, so the thumb stays at the end once the pointer
 * leaves the control. A shared edge counts for the earlier segment. Null when
 * that segment cannot be chosen, or there is none.
 */
export function segmentAtPoint(
	x: number,
	spans: readonly SegmentSpan[],
	segments: readonly SegmentState[],
	controlDisabled: boolean
): number | null {
	let nearest = -1;
	let nearestGap = Infinity;
	spans.forEach((span, index) => {
		// How far x lies outside the span, 0 inside it or on an edge.
		const gap = Math.max(span.left - x, x - span.right, 0);
		if (gap < nearestGap) {
			nearest = index;
			nearestGap = gap;
		}
	});
	return isSegmentSelectable(segments[nearest], controlDisabled) ? nearest : null;
}
