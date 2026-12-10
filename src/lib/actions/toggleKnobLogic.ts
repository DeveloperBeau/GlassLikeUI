/**
 * The decisions behind the Toggle switch and its draggable knob, as plain
 * functions, so mutation testing reaches them (Stryker cannot instrument
 * .svelte files). Internal.
 */

/** The look of the switch: the iOS 26 glass switch, or the switch before it. */
export type ToggleAppearance = 'glass' | 'classic';

/** The look of the knob while pressed: a clear glass lens, or the solid knob. */
export type ToggleKnob = 'solid' | 'glass';

/** The size of a switch, in px. Toggle.svelte draws the same numbers in CSS. */
export interface ToggleMetrics {
	trackWidth: number;
	trackHeight: number;
	knobWidth: number;
	knobHeight: number;
	/** The gap between the knob and the edge of the track. */
	inset: number;
}

/**
 * The sizes of each appearance. Glass is the iOS 26 UISwitch, measured in the
 * iOS 26.5 simulator: a 63 by 28 track and a 37 by 24 capsule knob. Classic is
 * the 51 by 31 switch with a round 27px knob that came before it.
 */
export const TOGGLE_METRICS: Readonly<Record<ToggleAppearance, Readonly<ToggleMetrics>>> = {
	glass: { trackWidth: 63, trackHeight: 28, knobWidth: 37, knobHeight: 24, inset: 2 },
	classic: { trackWidth: 51, trackHeight: 31, knobWidth: 27, knobHeight: 27, inset: 2 }
};

/** How far the pointer moves before a press becomes a drag, in px. A shorter move is a tap. */
export const TOGGLE_DRAG_SLOP = 4;

/** The appearance to draw: `classic` only when asked for by name, glass otherwise. */
export function toggleAppearance(value: unknown): ToggleAppearance {
	return value === 'classic' ? 'classic' : 'glass';
}

/**
 * The knob to draw. One asked for by name wins. Otherwise the glass switch
 * gets the glass knob, as on iOS 26, and the classic switch keeps its solid one.
 */
export function toggleKnob(value: unknown, appearance: ToggleAppearance): ToggleKnob {
	if (value === 'solid' || value === 'glass') return value;
	return appearance === 'classic' ? 'solid' : 'glass';
}

/** How far the knob travels from off to on, in px: the track less the knob and its insets. */
export function knobTravel(appearance: ToggleAppearance): number {
	const m = TOGGLE_METRICS[appearance];
	return m.trackWidth - m.knobWidth - 2 * m.inset;
}

/**
 * A sideways pointer move `dx` in px, measured toward the on end. On is at
 * the right left to right and at the left right to left.
 */
export function towardOn(dx: number, rtl: boolean): number {
	return rtl ? -dx : dx;
}

/** Whether a pointer that moved `dx` px since it went down is dragging the knob. */
export function isKnobDrag(dx: number): boolean {
	return Math.abs(dx) > TOGGLE_DRAG_SLOP;
}

/**
 * Where the knob sits, in px from the off end, while the pointer has moved
 * `dx` px toward on from where it went down on a switch that was `startedOn`.
 * It never leaves the `travel` px of track.
 */
export function knobOffset(startedOn: boolean, dx: number, travel: number): number {
	const start = startedOn ? travel : 0;
	const offset = start + (Number.isFinite(dx) ? dx : 0);
	return Math.min(travel, Math.max(0, offset));
}

/** Whether the switch is on when the knob is let go at `offset`: past the middle of its `travel`. */
export function isOnAtRelease(offset: number, travel: number): boolean {
	return offset > travel / 2;
}

/**
 * The side the track shows while the knob is dragged: the side the knob is on,
 * as on iOS, so the fill turns over as the knob crosses the middle. Undefined
 * while the knob is not dragged, when the track shows the value. The value,
 * and aria-checked with it, change only on release.
 */
export function dragSide(offset: number | null, travel: number): 'on' | 'off' | undefined {
	if (offset === null) return undefined;
	return isOnAtRelease(offset, travel) ? 'on' : 'off';
}

/**
 * Whether a pointer event comes from the pointer that pressed the knob. A
 * second finger moving or lifting mid-drag must not move or let go of the knob.
 */
export function isPressPointer(pressPointerId: number, event: { pointerId: number }): boolean {
	return event.pointerId === pressPointerId;
}
