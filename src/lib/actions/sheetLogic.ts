/**
 * The decisions Sheet makes, as plain functions, so mutation testing reaches
 * them (Stryker cannot instrument .svelte files). The component wires them to
 * its state and the DOM. Internal.
 */

import { detentKey, type SheetDetent } from './dragSnapMath';

/** What a key press on the window does to the sheet. */
export type SheetKeyAction = 'close' | 'trap' | 'none';

/** How the sheet is shown, for sheetKeyAction. */
export interface SheetKeyContext {
	/** A modal sheet (the default) traps Tab and closes on Escape from anywhere. */
	modal?: boolean;
	/** Whether focus is inside the sheet. A non-modal sheet only closes on Escape then. */
	focusInside?: boolean;
}

/**
 * Escape closes an open sheet and Tab is kept inside a modal one. A closed sheet
 * ignores every key: the window listener stays attached, and would otherwise
 * fire onClose on every Escape. A non-modal sheet leaves Tab alone, and takes
 * Escape only while focus is inside it, so the page keeps its own Escape.
 */
export function sheetKeyAction(
	key: string,
	isOpen: boolean,
	{ modal = true, focusInside = true }: SheetKeyContext = {}
): SheetKeyAction {
	if (!isOpen) return 'none';
	if (key === 'Escape') return modal || focusInside ? 'close' : 'none';
	if (key === 'Tab') return modal ? 'trap' : 'none';
	return 'none';
}

/**
 * Whether closing gives focus back to the element that opened the sheet. A modal
 * sheet always does. A non-modal one does only when focus is still in the sheet
 * or nowhere, so a close does not pull focus from where the user moved it.
 */
export function shouldReturnFocus(modal: boolean, focusInSheetOrNowhere: boolean): boolean {
	return modal || focusInSheetOrNowhere;
}

/**
 * The detent index a key press on the grabber moves to, or `null` for a key the
 * grabber does not handle. It is a vertical slider: Up and Right grow the sheet
 * one detent, Down and Left shrink it, Page Up and Page Down do the same, and
 * Home and End go to the smallest and largest detent. Never past either end.
 */
export function grabberKeyTarget(key: string, index: number, count: number): number | null {
	if (count <= 0) return null;
	const last = count - 1;
	switch (key) {
		case 'ArrowUp':
		case 'ArrowRight':
		case 'PageUp':
			return Math.min(index + 1, last);
		case 'ArrowDown':
		case 'ArrowLeft':
		case 'PageDown':
			return Math.max(index - 1, 0);
		case 'Home':
			return 0;
		case 'End':
			return last;
		default:
			return null;
	}
}

/**
 * Whether a close request is acted on. A closed or already closing sheet
 * ignores repeat requests, so onClose fires exactly once per close.
 */
export function canCloseSheet(isOpen: boolean, exiting: boolean): boolean {
	return isOpen && !exiting;
}

/** The detent the sheet opens at: `initial`, or the first one when it is not offered. */
export function initialDetentIndex(
	detents: readonly SheetDetent[],
	initial: SheetDetent
): number {
	const key = detentKey(initial);
	return Math.max(0, detents.findIndex((d) => detentKey(d) === key));
}

/** Whether the close button leads the header. Anything but 'trailing' leads. */
export function closeButtonLeads(placement: 'leading' | 'trailing' | undefined): boolean {
	return placement !== 'trailing';
}

/** Whether content is at its top. An overscroll bounce above it counts as the top. */
export function isAtScrollTop(scrollTop: number): boolean {
	return scrollTop <= 0;
}
