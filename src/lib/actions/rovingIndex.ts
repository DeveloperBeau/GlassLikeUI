/**
 * Arrow key movement inside a composite widget with one tab stop, such as a
 * radio group or a toolbar (WAI-ARIA APG roving tabindex). The component
 * passes in the key and where focus is, and moves focus to the index this
 * returns. Internal.
 */

/** Which arrow keys move between items. 'both' takes all four. */
export type RovingOrientation = 'horizontal' | 'vertical' | 'both';

/** How a widget moves its focus between items. */
export interface RovingOptions {
	/** The arrow keys the widget answers to. */
	orientation: RovingOrientation;
	/** Whether the layout runs right to left, which swaps Left and Right. */
	isRightToLeft: boolean;
	/** Whether moving past the last item lands on the first, and back. */
	wraps: boolean;
	/** Whether Home and End jump to the first and last item. */
	jumpsToEnds: boolean;
}

/** The step an arrow key takes, before right to left is applied. */
const STEPS: Record<string, { step: -1 | 1; axis: 'horizontal' | 'vertical' }> = {
	ArrowLeft: { step: -1, axis: 'horizontal' },
	ArrowRight: { step: 1, axis: 'horizontal' },
	ArrowUp: { step: -1, axis: 'vertical' },
	ArrowDown: { step: 1, axis: 'vertical' }
};

/**
 * The index focus moves to when `key` is pressed on the item at `current`, of
 * `count` items. Null when the key does nothing here, so the component leaves
 * the event alone. A `current` outside the items counts as before the first.
 */
export function rovingTarget(
	key: string,
	current: number,
	count: number,
	options: RovingOptions
): number | null {
	if (count < 1) return null;
	const last = count - 1;
	if (options.jumpsToEnds && key === 'Home') return 0;
	if (options.jumpsToEnds && key === 'End') return last;
	const arrow = STEPS[key];
	if (!arrow) return null;
	if (options.orientation !== 'both' && options.orientation !== arrow.axis) return null;
	const flipped = arrow.axis === 'horizontal' && options.isRightToLeft;
	const step = flipped ? -arrow.step : arrow.step;
	if (current < 0 || current > last) return step > 0 ? 0 : last;
	const next = current + step;
	if (next < 0) return options.wraps ? last : 0;
	if (next > last) return options.wraps ? 0 : last;
	return next;
}

/**
 * Whether `element` lays out right to left. Read from the computed style, so a
 * `dir` attribute, `dir="auto"` and a CSS `direction` all count.
 */
export function isInRightToLeft(element: Element): boolean {
	return getComputedStyle(element).direction === 'rtl';
}
