/**
 * The keyboard and focus decisions TabView makes, as plain functions, so
 * mutation testing reaches them (Stryker cannot instrument .svelte files). The
 * component follows the WAI-ARIA tabs pattern with automatic activation: the
 * arrow keys move focus and select in one step, as tapping a tab bar item
 * does on iOS. Internal.
 */

/**
 * The index of the tab a key press moves to, or `null` when the key is not one
 * the tab list handles. ArrowRight and ArrowLeft step to the next and previous
 * tab, wrapping at either end, and swap under right to left text so that the
 * key always moves the way its arrow points. Home and End go to the first and
 * last tab.
 */
export function tabKeyTarget(
	key: string,
	index: number,
	count: number,
	rtl = false
): number | null {
	if (count <= 0) return null;
	const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
	const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
	switch (key) {
		case forward:
			return (index + 1) % count;
		case backward:
			return (index - 1 + count) % count;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}

/**
 * The index of the tab that sits in the Tab order (roving tabindex): the
 * selected one, or the first when no tab matches the selection, so the tab
 * list can always be reached from the keyboard.
 */
export function rovingTabIndex(ids: readonly string[], activeId: string): number {
	return Math.max(0, ids.indexOf(activeId));
}
