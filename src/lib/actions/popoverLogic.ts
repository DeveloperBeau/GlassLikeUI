/**
 * The decisions Popover makes, as plain functions, so mutation testing reaches
 * them (Stryker cannot instrument .svelte files). Internal.
 */
import { isCompactWidth } from './anchorPlacement';

/** How a popover shows: anchored to its source, or as a sheet from the bottom edge. */
export type PopoverPresentation = 'popover' | 'sheet';

/** What a popover becomes on a compact width, as SwiftUI's presentationCompactAdaptation sets. */
export type PopoverCompactAdaptation = 'sheet' | 'popover';

/**
 * How the popover shows at this viewport width. On a compact width it becomes
 * a sheet, as on iPhone, unless `adaptation` asks to keep the popover.
 */
export function popoverPresentation(
	viewportWidth: number,
	adaptation: PopoverCompactAdaptation = 'sheet'
): PopoverPresentation {
	return adaptation === 'sheet' && isCompactWidth(viewportWidth) ? 'sheet' : 'popover';
}

/**
 * What a key press does while the popover is open: Escape closes it, and Tab
 * is kept inside the sheet, which is modal. An anchored popover is not modal,
 * so Tab moves on as usual. A closed popover ignores every key.
 */
export function popoverKeyAction(
	key: string,
	open: boolean,
	presentation: PopoverPresentation
): 'close' | 'trap' | null {
	if (!open) return null;
	if (key === 'Escape') return 'close';
	if (key === 'Tab' && presentation === 'sheet') return 'trap';
	return null;
}

/**
 * Whether a press outside closes the popover: a press on neither the panel nor
 * its source. A press on the source is left to the source, which toggles it.
 */
export function isOutsidePress(
	target: Node | null,
	panel: Element | null | undefined,
	source: Element | null | undefined
): boolean {
	if (!target) return false;
	if (panel?.contains(target)) return false;
	if (source?.contains(target)) return false;
	return true;
}
