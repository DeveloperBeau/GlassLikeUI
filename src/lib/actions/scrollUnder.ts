/**
 * Whether page content has scrolled under top chrome, such as the
 * NavigationBar, which shows its scroll edge effect only then. Internal: not
 * exported from the package.
 */

/** The part of `window` the watcher reads: a scroll position and its events. */
export interface ScrollUnderTarget {
	readonly scrollY: number;
	addEventListener(type: 'scroll', listener: () => void, options: AddEventListenerOptions): void;
	removeEventListener(type: 'scroll', listener: () => void): void;
}

/**
 * True once the page has moved down from its top. A negative position (the
 * rubber band past the top in Safari) and a missing one count as the top.
 */
export function isScrolledUnder(scrollY: number): boolean {
	return scrollY > 0;
}

/**
 * Calls `onChange` with the current answer, then again each time it changes as
 * `target` scrolls. Returns a function that stops listening.
 */
export function watchScrollUnder(
	target: ScrollUnderTarget,
	onChange: (under: boolean) => void
): () => void {
	let under = isScrolledUnder(target.scrollY);
	onChange(under);
	const onScroll = () => {
		const next = isScrolledUnder(target.scrollY);
		if (next === under) return;
		under = next;
		onChange(next);
	};
	target.addEventListener('scroll', onScroll, { passive: true });
	return () => target.removeEventListener('scroll', onScroll);
}
