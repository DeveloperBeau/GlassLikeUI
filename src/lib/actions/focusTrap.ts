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
	return tabbableWith(element, new Map());
}

/**
 * isTabbable, remembering in `hidden` whether each node is `display: none`, so
 * that elements checked together read each shared ancestor's style only once.
 */
function tabbableWith(element: HTMLElement, hidden: Map<Element, boolean>): boolean {
	if (element.tabIndex < 0 || element.matches(':disabled, input[type="hidden"]')) return false;
	if (element.closest('[inert], [hidden]')) return false;
	const view = element.ownerDocument.defaultView;
	if (!view) return true;
	if (view.getComputedStyle(element).visibility === 'hidden') return false;
	for (let node: Element | null = element; node; node = node.parentElement) {
		let none = hidden.get(node);
		if (none === undefined) {
			none = view.getComputedStyle(node).display === 'none';
			hidden.set(node, none);
		}
		if (none) return false;
	}
	return true;
}

function tabbableAmong(elements: readonly HTMLElement[]): HTMLElement[] {
	const hidden = new Map<Element, boolean>();
	return elements.filter((element) => tabbableWith(element, hidden));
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
	return edgeTarget(tabbableAmong(focusables), active, direction);
}

/** nextFocusTarget over elements already known to be tabbable. */
function edgeTarget(
	tabbable: readonly HTMLElement[],
	active: Element | null,
	direction: TabDirection
): HTMLElement | null {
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
	const tabbable = tabbableAmong(focusables);
	if (tabbable.length === 0) {
		event.preventDefault();
		container.focus({ preventScroll: true });
		return;
	}
	const active = container.ownerDocument.activeElement;
	// Between the ends the step is taken here too, not left to the browser:
	// Safari's default Tab skips buttons and links, so its own step from the
	// first control could leave the container. edgeTarget answers whenever
	// there is no active element, so stepTarget always has one.
	const target = edgeTarget(tabbable, active, direction) ?? stepTarget(tabbable, active!, direction);
	event.preventDefault();
	target.focus({ preventScroll: true });
}

/**
 * The tabbable element one step from `active` in document order. Only asked
 * when edgeTarget has not answered: `active` is then in the list and not at
 * the end Tab is moving to, or strictly between the first and the last, so
 * there is always one.
 */
function stepTarget(tabbable: readonly HTMLElement[], active: Element, direction: TabDirection): HTMLElement {
	const forward = direction === 'forward';
	const candidates = forward ? tabbable : [...tabbable].reverse();
	const mask = forward ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
	return candidates.find((element) => (active.compareDocumentPosition(element) & mask) !== 0)!;
}
