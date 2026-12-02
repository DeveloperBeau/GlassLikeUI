/**
 * The decisions Sheet makes, as plain functions, so mutation testing reaches
 * them (Stryker cannot instrument .svelte files). The component wires them to
 * its state and the DOM. Internal.
 */

import type { SheetDetentName } from './dragSnapMath';

/** What a key press on the window does to the sheet. */
export type SheetKeyAction = 'close' | 'trap' | 'none';

/**
 * Escape closes an open sheet and Tab is kept inside it. A closed sheet ignores
 * every key: the window listener stays attached, and would otherwise fire
 * onClose on every Escape.
 */
export function sheetKeyAction(key: string, isOpen: boolean): SheetKeyAction {
	if (!isOpen) return 'none';
	if (key === 'Escape') return 'close';
	if (key === 'Tab') return 'trap';
	return 'none';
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
	detents: readonly SheetDetentName[],
	initial: SheetDetentName
): number {
	return Math.max(0, detents.indexOf(initial));
}

/** Whether the close button leads the header. Anything but 'trailing' leads. */
export function closeButtonLeads(placement: 'leading' | 'trailing' | undefined): boolean {
	return placement !== 'trailing';
}

/** Whether content is at its top. An overscroll bounce above it counts as the top. */
export function isAtScrollTop(scrollTop: number): boolean {
	return scrollTop <= 0;
}
