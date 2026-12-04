/**
 * The decisions behind a Toggle knob that can be dragged, as plain functions,
 * so mutation testing reaches them (Stryker cannot instrument .svelte files).
 * Internal.
 */

/** How far the knob travels from off to on, in px: the track less the knob and its insets. */
export const TOGGLE_KNOB_TRAVEL = 20;

/** How far the pointer moves before a press becomes a drag, in px. A shorter move is a tap. */
export const TOGGLE_DRAG_SLOP = 4;

/** Whether a pointer that moved `dx` px since it went down is dragging the knob. */
export function isKnobDrag(dx: number): boolean {
	return Math.abs(dx) > TOGGLE_DRAG_SLOP;
}

/**
 * Where the knob sits, in px from the off end, while the pointer has moved
 * `dx` px from where it went down on a switch that was `startedOn`. It never
 * leaves the track.
 */
export function knobOffset(startedOn: boolean, dx: number): number {
	const start = startedOn ? TOGGLE_KNOB_TRAVEL : 0;
	const offset = start + (Number.isFinite(dx) ? dx : 0);
	return Math.min(TOGGLE_KNOB_TRAVEL, Math.max(0, offset));
}

/** Whether the switch is on when the knob is let go at `offset`: past the middle of the track. */
export function isOnAtRelease(offset: number): boolean {
	return offset > TOGGLE_KNOB_TRAVEL / 2;
}

/**
 * Whether a pointer event comes from the pointer that pressed the knob. A
 * second finger moving or lifting mid-drag must not move or let go of the knob.
 */
export function isPressPointer(pressPointerId: number, event: { pointerId: number }): boolean {
	return event.pointerId === pressPointerId;
}
