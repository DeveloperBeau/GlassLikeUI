/**
 * When the tab bar minimises as the page scrolls (gap audit I4), as a pure step
 * function so mutation testing reaches it. Mirrors SwiftUI's
 * tabBarMinimizeBehavior: never, onScrollDown and onScrollUp. Internal.
 */

/** When the tab bar minimises: never, while the page scrolls down, or while it scrolls up. */
export type TabBarMinimizeBehavior = 'never' | 'onScrollDown' | 'onScrollUp';

/** How far, in CSS pixels, a scroll has to run one way before the bar changes. */
export const MINIMIZE_SCROLL_THRESHOLD = 24;

/** Within this many CSS pixels of the top the bar is always expanded. */
export const MINIMIZE_TOP_ZONE = 8;

/** Where one scroll source stands: where the current run started and the last position seen. */
export interface ScrollRun {
	anchor: number;
	last: number;
}

/** The bar state after one scroll position. */
export interface MinimizeStep {
	minimized: boolean;
	run: ScrollRun;
}

/** A fresh run at a position, for a new scroll source or after the bar was expanded by hand. */
export function scrollRunAt(y: number): ScrollRun {
	return { anchor: y, last: y };
}

/**
 * The bar state after the source scrolls to `y`. A run is the distance moved
 * in one direction since the last turn, so jitter shorter than the threshold
 * changes nothing (hysteresis). A run down of at least the threshold minimises
 * under onScrollDown and expands under onScrollUp; a run up does the opposite.
 * Near the top, and always under `never`, the bar is expanded.
 */
export function minimizeStep(
	behavior: TabBarMinimizeBehavior,
	minimized: boolean,
	run: ScrollRun,
	y: number
): MinimizeStep {
	if (!Number.isFinite(y)) return { minimized, run };
	const wasDown = run.last > run.anchor;
	const wasUp = run.last < run.anchor;
	const turned = (wasDown && y < run.last) || (wasUp && y > run.last);
	const anchor = turned ? run.last : run.anchor;
	const next: ScrollRun = { anchor, last: y };
	if (behavior === 'never' || y <= MINIMIZE_TOP_ZONE) return { minimized: false, run: next };
	const travelled = y - anchor;
	if (travelled >= MINIMIZE_SCROLL_THRESHOLD) {
		return { minimized: behavior === 'onScrollDown', run: next };
	}
	if (travelled <= -MINIMIZE_SCROLL_THRESHOLD) {
		return { minimized: behavior === 'onScrollUp', run: next };
	}
	return { minimized, run: next };
}
