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

/** The part of a tab the grouping reads: its id and whether it is a search tab. */
export interface GroupedTab {
	id: string;
	role?: 'search' | undefined;
}

/**
 * The tabs split into the main group and the search group, each in the order
 * given. Search tabs sit apart at the trailing end of the bar, as on iOS 26, so
 * they come last in the Tab and arrow key order too.
 */
export function tabGroups<T extends GroupedTab>(tabs: readonly T[]): { main: T[]; search: T[] } {
	return {
		main: tabs.filter((t) => t.role !== 'search'),
		search: tabs.filter((t) => t.role === 'search')
	};
}

/**
 * The main tab a minimised bar keeps showing: the selected one, or the first
 * main tab when a search tab (or nothing) is selected. `null` when there are no
 * main tabs.
 */
export function collapsedTabId(mainIds: readonly string[], activeId: string): string | null {
	if (mainIds.includes(activeId)) return activeId;
	return mainIds[0] ?? null;
}

/**
 * Whether the tab bar needs the dock layout: a search tab, a bottom accessory
 * or a minimise behaviour. Without any of them the bar renders exactly as it
 * did before these features, one glass capsule.
 */
export function needsTabDock(hasSearch: boolean, hasAccessory: boolean, minimizes: boolean): boolean {
	return hasSearch || hasAccessory || minimizes;
}
