/**
 * Keeps Tab inside a modal surface. The decision of where focus goes next is a
 * pure function of the focusable elements, the active element and the
 * direction, so it can be tested without a browser moving focus.
 */

/** Matches the elements that can take part in the Tab order. */
export const FOCUSABLE_SELECTOR = [
	'a[href]',
	'area[href]',
	'button',
	'input',
	'select',
	'textarea',
	'summary',
	'iframe',
	'audio[controls]',
	'video[controls]',
	'[contenteditable]:not([contenteditable="false"])',
	'[tabindex]'
].join(',');

/** Which way Tab is moving. */
export type TabDirection = 'forward' | 'backward';

/** True when the element can take focus by Tab: not disabled, hidden or inert, and not tabindex -1. */
export function isTabbable(element: HTMLElement): boolean {
	if (element.tabIndex < 0 || element.matches(':disabled, input[type="hidden"]')) return false;
	if (element.closest('[inert], [hidden]')) return false;
	const view = element.ownerDocument.defaultView;
	if (!view) return true;
	if (view.getComputedStyle(element).visibility === 'hidden') return false;
	for (let node: Element | null = element; node; node = node.parentElement) {
		if (view.getComputedStyle(node).display === 'none') return false;
	}
	return true;
}

/**
 * Where Tab should send focus, or `null` to let the browser move it as usual.
 * Wraps from the last tabbable element to the first (and back for Shift+Tab),
 * and pulls focus in when it is on the container itself or outside the list.
 */
export function nextFocusTarget(
	focusables: readonly HTMLElement[],
	active: Element | null,
	direction: TabDirection
): HTMLElement | null {
	const tabbable = focusables.filter(isTabbable);
	const first = tabbable[0];
	const last = tabbable[tabbable.length - 1];
	if (!first || !last) return null;
	const forward = direction === 'forward';
	const edge = forward ? first : last;
	if (!active) return edge;
	if (active === (forward ? last : first)) return edge;
	if (tabbable.includes(active as HTMLElement)) return null;
	// Not in the list. Strictly between the first and the last, the browser's own
	// step lands on a listed element. Anywhere else, including the container
	// itself, it would leave the list, so send it to the edge.
	const afterFirst = (first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
	const beforeLast = (last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
	return afterFirst && beforeLast ? null : edge;
}

/**
 * Handles a Tab keydown for a modal container: wraps focus at either end, and
 * keeps it on the container when nothing inside can take it.
 */
export function trapTab(event: KeyboardEvent, container: HTMLElement): void {
	if (event.key !== 'Tab' || event.defaultPrevented) return;
	const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
	const direction: TabDirection = event.shiftKey ? 'backward' : 'forward';
	if (!focusables.some(isTabbable)) {
		event.preventDefault();
		container.focus({ preventScroll: true });
		return;
	}
	const target = nextFocusTarget(focusables, container.ownerDocument.activeElement, direction);
	if (!target) return;
	event.preventDefault();
	target.focus({ preventScroll: true });
}
