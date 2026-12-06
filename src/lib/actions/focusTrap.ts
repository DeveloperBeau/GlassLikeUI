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
	return oneStopPerRadioGroup(elements.filter((element) => tabbableWith(element, hidden) && rendered(element)));
}

/**
 * Whether the element is drawn, where the browser can tell: not inside a
 * closed `<details>` or under `content-visibility: hidden`, which leave its
 * display alone but stop it taking focus.
 */
function rendered(element: HTMLElement): boolean {
	return typeof element.checkVisibility !== 'function' || element.checkVisibility();
}

/**
 * Keeps one radio button per named group, as the browser's Tab order does:
 * the checked one, or the first when none is checked.
 */
function oneStopPerRadioGroup(elements: readonly HTMLElement[]): HTMLElement[] {
	// A group is a name within one form, or within no form.
	const groups = new Map<HTMLFormElement | null, Map<string, HTMLInputElement>>();
	for (const element of elements) {
		if (!isNamedRadio(element)) continue;
		const byName = groups.get(element.form) ?? new Map<string, HTMLInputElement>();
		groups.set(element.form, byName);
		const kept = byName.get(element.name);
		if (!kept || (element.checked && !kept.checked)) byName.set(element.name, element);
	}
	const kept = new Set<HTMLElement>([...groups.values()].flatMap((byName) => [...byName.values()]));
	return elements.filter((element) => !isNamedRadio(element) || kept.has(element));
}

function isNamedRadio(element: HTMLElement): element is HTMLInputElement {
	return element instanceof HTMLInputElement && element.type === 'radio' && element.name !== '';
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
 * keeps it on the container when nothing inside can take it. Between the ends
 * the browser takes the step, so its own order holds: one stop per radio
 * group, scrollable regions, controls in open shadow roots. Safari's default
 * Tab skips buttons and links, so its step can leave the container; when it
 * does, focus is brought back to the next control inside.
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
	const doc = container.ownerDocument;
	const active = doc.activeElement;
	const edge = edgeTarget(tabbable, active, direction);
	if (edge) {
		// From the end Tab is moving away from, in order, until one takes focus.
		// None does: leave the key to the browser.
		const order = edge === tabbable[0] ? tabbable : [...tabbable].reverse();
		if (focusFirstOf(order, doc)) event.preventDefault();
		return;
	}
	// The browser moves focus after this handler; look once it has.
	setTimeout(() => {
		// Inside, or a container that has gone, whose controls cannot take focus.
		if (container.contains(doc.activeElement)) return;
		focusFirstOf(stepOrder(tabbable, active!, direction), doc);
	}, 0);
}

/** Focuses the first of `candidates` that takes focus. False when none does. */
function focusFirstOf(candidates: readonly HTMLElement[], doc: Document): boolean {
	for (const candidate of candidates) {
		candidate.focus({ preventScroll: true });
		if (doc.activeElement === candidate) return true;
	}
	return false;
}

/**
 * The elements a step from `active` can land on, nearest first: those after it
 * in the direction of travel, then the rest from the other end, so a step that
 * finds nothing ahead wraps.
 */
function stepOrder(tabbable: readonly HTMLElement[], active: Element, direction: TabDirection): HTMLElement[] {
	const forward = direction === 'forward';
	const ordered = forward ? tabbable : [...tabbable].reverse();
	const mask = forward ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
	const ahead = ordered.filter((element) => (active.compareDocumentPosition(element) & mask) !== 0);
	// Then all of them from the other end, for the wrap. Those ahead come up
	// twice; trying one again costs nothing.
	return [...ahead, ...ordered];
}
