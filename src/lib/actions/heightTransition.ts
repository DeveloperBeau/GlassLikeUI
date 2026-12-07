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
 * element is shown both before and after (taller than the 1px of a visually
 * hidden element, compared unrounded), and the height changed by at least
 * half a pixel.
 */
export function shouldAnimateHeight(from: number, to: number): boolean {
	return from > 1 && to > 1 && Math.abs(to - from) >= 0.5;
}

/**
 * An element's layout height, the value its `height` property needs to keep
 * it the size it is: the computed height, which follows its box-sizing.
 * Fractional, as offsetHeight rounds to whole pixels and Firefox and WebKit
 * lay tabs out at heights such as 61.5px, so a rounded start would jump half
 * a pixel. Not the drawn height from getBoundingClientRect, which includes
 * the transforms of every ancestor: in a scaled container that height played
 * into `height` snapped the element to the scaled size and back. 0 when the
 * element has no box, as with display none.
 */
export function heightOf(el: HTMLElement): number {
	const height = Number.parseFloat(getComputedStyle(el).height);
	return Number.isFinite(height) ? height : 0;
}

/** Each element's layout height, read before the change. */
export function captureHeights(elements: Iterable<HTMLElement>): Map<HTMLElement, number> {
	const heights = new Map<HTMLElement, number>();
	for (const el of elements) heights.set(el, heightOf(el));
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
		const to = heightOf(el);
		if (!shouldAnimateHeight(from, to)) continue;
		played.push(
			el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
				duration: HEIGHT_TRANSITION_MS,
				easing: HEIGHT_TRANSITION_EASING,
				// WebKit starts an animation in the next frame, before which it has
				// no effect: without a backwards fill that frame paints the new
				// height, and the animation then snaps back to the old one.
				fill: 'backwards'
			})
		);
	}
	return played;
}
