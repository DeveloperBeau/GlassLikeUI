/**
 * The decision behind dragging a sheet by its body. A press in the body only
 * arms a candidate: starting a drag (and taking pointer capture) on the press
 * itself would swallow taps and fight native scrolling. The candidate becomes a
 * drag once the pointer has clearly moved down while the body is scrolled to
 * the top, the same moment an iOS sheet hands a pull from its scroll view to the
 * sheet. Anything else gives the gesture back to the page for good.
 */

/** How far, in CSS px, the pointer must travel before a body press is judged a drag or not. */
export const BODY_DRAG_SLOP = 8;

/** What a body press has become so far: still undecided, a drag, or not a drag for the rest of the gesture. */
export type BodyDragIntent = 'pending' | 'start' | 'reject';

/** Judges a body press from its movement since pointerdown (`dx`, `dy` in px, positive right and down) and the scroll offset of the body above it: a drag only when it has travelled `slop`, mostly downward, with the body at the top. */
export function bodyDragIntent(
	dx: number,
	dy: number,
	scrollTop: number,
	slop: number = BODY_DRAG_SLOP
): BodyDragIntent {
	if (![dx, dy, scrollTop, slop].every(Number.isFinite)) return 'reject';
	// Scrolled content owns a downward pull: it scrolls back up first.
	if (scrollTop > 0) return 'reject';
	if (Math.hypot(dx, dy) < slop) return 'pending';
	// Strictly more down than sideways, which also rules out any upward move. A
	// diagonal or sideways swipe stays with carousels and horizontal widgets.
	if (dy > Math.abs(dx)) return 'start';
	return 'reject';
}
