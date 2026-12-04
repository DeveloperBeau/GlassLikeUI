/**
 * Animates elements from the heights they had before a state change to the
 * heights they have after it. CSS cannot transition a height that changes
 * because a child leaves the flow (a TabView label hidden with position
 * absolute when the bar minimises), so the change is played in script with
 * the timing of `--transition-spring`. Internal.
 */

/** The duration of `--transition-spring`. */
export const HEIGHT_TRANSITION_MS = 400;

/** The easing of `--transition-spring`. */
export const HEIGHT_TRANSITION_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * True when a change from one height to another should be animated: the
 * element is shown both before and after (more than the 1px of a visually
 * hidden element), and the height changed by at least half a pixel.
 */
export function shouldAnimateHeight(from: number, to: number): boolean {
	return from > 1 && to > 1 && Math.abs(to - from) >= 0.5;
}

/** Each element's border box height, read before the change. */
export function captureHeights(elements: Iterable<HTMLElement>): Map<HTMLElement, number> {
	const heights = new Map<HTMLElement, number>();
	for (const el of elements) heights.set(el, el.offsetHeight);
	return heights;
}

/**
 * Plays each captured element from its old height to its current one, and
 * returns the animations. Nothing plays under reduced motion, for an element
 * no longer in the document, or where the browser has no Web Animations.
 */
export function playHeightTransition(before: Map<HTMLElement, number>, reducedMotion: boolean): Animation[] {
	if (reducedMotion) return [];
	const played: Animation[] = [];
	for (const [el, from] of before) {
		if (!el.isConnected || typeof el.animate !== 'function') continue;
		const to = el.offsetHeight;
		if (!shouldAnimateHeight(from, to)) continue;
		played.push(
			el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
				duration: HEIGHT_TRANSITION_MS,
				easing: HEIGHT_TRANSITION_EASING
			})
		);
	}
	return played;
}
