/**
 * The scroll runs a minimising tab bar keeps, one per scroll source, so one
 * source's position is never measured against another's. Kept out of the
 * component so mutation testing reaches it. Internal.
 */
import {
	minimizeStep,
	scrollRunAt,
	type ScrollRun,
	type TabBarMinimizeBehavior
} from './tabBarMinimize';

/**
 * Scrolls that never move the bar: text areas, and anything inside a dialog
 * or popover drawn over the page, such as a Sheet, Alert or Popover. On iOS
 * those scroll on their own and leave the tab bar as it was.
 */
export const IGNORED_SCROLL_SOURCES =
	'textarea, dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/** True when a scroll in this element should not move the tab bar (see IGNORED_SCROLL_SOURCES). */
export function isIgnoredScrollSource(element: Element): boolean {
	if (element.closest(IGNORED_SCROLL_SOURCES)) return true;
	try {
		return element.closest(':popover-open') !== null;
	} catch {
		// An engine without the :popover-open selector has no open popovers.
		return false;
	}
}

/**
 * Scroll runs by source. An element source that has left the document is
 * dropped on the next scroll, so content that came and went (a sheet's body,
 * a popover list) is not kept alive.
 */
export class ScrollRunTracker {
	private readonly runs = new Map<EventTarget, ScrollRun>();

	/** How many sources are tracked. */
	get size(): number {
		return this.runs.size;
	}

	/** Forgets every source. */
	clear(): void {
		this.runs.clear();
	}

	/** Starts a source's run at a position. */
	start(source: EventTarget, y: number): void {
		this.runs.set(source, scrollRunAt(y));
	}

	/**
	 * Records that a source scrolled to `y` and returns whether the bar is
	 * minimised after it. A source seen for the first time starts its run there.
	 */
	step(behavior: TabBarMinimizeBehavior, minimized: boolean, source: EventTarget, y: number): boolean {
		this.prune();
		const step = minimizeStep(behavior, minimized, this.runs.get(source) ?? scrollRunAt(y), y);
		this.runs.set(source, step.run);
		return step.minimized;
	}

	/** Starts every run again where it stands, so a whole new run is needed to change the bar. */
	restart(): void {
		for (const [source, run] of this.runs) this.runs.set(source, scrollRunAt(run.last));
	}

	private prune(): void {
		for (const source of this.runs.keys()) {
			if (source instanceof Node && !source.isConnected) this.runs.delete(source);
		}
	}
}
