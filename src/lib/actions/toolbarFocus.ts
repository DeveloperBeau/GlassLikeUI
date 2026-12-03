/**
 * Roving focus for a WAI-ARIA toolbar: the toolbar is one tab stop, and the
 * arrow keys, Home and End move between its controls. The controls are
 * whatever focusable elements the page puts inside, so they are found in the
 * DOM, and found again whenever the content changes. Internal.
 */

import { isInRightToLeft, rovingTarget } from './rovingIndex';

/** The elements that count as toolbar controls, before disabled ones are dropped. */
const ITEM_SELECTOR = [
	'button',
	'a[href]',
	'input:not([type="hidden"])',
	'select',
	'textarea',
	'[role="button"]',
	'[role="link"]',
	'[role="checkbox"]',
	'[role="switch"]'
].join(', ');

/** Input types whose arrow keys do not move a caret or change a value. */
const KEYLESS_INPUT_TYPES = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'color', 'file']);

/**
 * Whether `element` is a control the toolbar can move focus to: not disabled
 * and not inert. An `aria-disabled` control stays reachable, as the WAI-ARIA
 * toolbar pattern recommends.
 */
export function isToolbarItem(element: Element): boolean {
	if ((element as HTMLButtonElement).disabled === true) return false;
	return element.closest('[inert]') === null;
}

/** The controls inside `toolbar` that focus can move to, in document order. */
export function toolbarItems(toolbar: Element): HTMLElement[] {
	return Array.from(toolbar.querySelectorAll<HTMLElement>(ITEM_SELECTOR)).filter(isToolbarItem);
}

/**
 * Whether `element` needs the arrow keys, Home and End for itself: a text
 * field, a slider, a select or editable text. The toolbar leaves those keys to
 * it, as the WAI-ARIA toolbar pattern asks.
 */
export function ownsArrowKeys(element: Element): boolean {
	const tag = element.tagName;
	if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
	if (tag === 'INPUT') return !KEYLESS_INPUT_TYPES.has((element as HTMLInputElement).type);
	return (element as HTMLElement).isContentEditable === true;
}

/**
 * Makes `toolbar` a single tab stop with arrow key movement between its
 * controls. `orientation` picks the arrow keys: Left and Right (swapped under
 * `dir="rtl"`) or Up and Down. Movement wraps at the ends, Home and End jump to
 * them. Returns a teardown that removes the listeners. The tab indexes stay, so a
 * teardown followed by a new setup, as on an orientation change, never leaves
 * the toolbar with no tab stop.
 */
export function toolbarFocus(toolbar: HTMLElement, orientation: 'horizontal' | 'vertical'): () => void {
	let active: HTMLElement | null = null;

	function sync() {
		const items = toolbarItems(toolbar);
		// Keep the tab stop where it was while that control is still there.
		active = items.find((item) => item === active) ?? items[0] ?? null;
		for (const item of items) item.tabIndex = item === active ? 0 : -1;
	}

	function onFocusIn(event: FocusEvent) {
		const item = toolbarItems(toolbar).find((candidate) => candidate === event.target);
		if (item === undefined) return;
		active = item;
		sync();
	}

	function onKeyDown(event: KeyboardEvent) {
		if (event.defaultPrevented) return;
		const target = event.target as HTMLElement;
		const items = toolbarItems(toolbar);
		const current = items.indexOf(target);
		if (current === -1 || ownsArrowKeys(target)) return;
		const next = rovingTarget(event.key, current, items.length, {
			orientation,
			isRightToLeft: isInRightToLeft(toolbar),
			wraps: true,
			jumpsToEnds: true
		});
		if (next === null) return;
		event.preventDefault();
		active = items[next]!;
		sync();
		active.focus();
	}

	sync();
	toolbar.addEventListener('focusin', onFocusIn);
	toolbar.addEventListener('keydown', onKeyDown);
	const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(sync);
	observer?.observe(toolbar, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['disabled', 'inert', 'href', 'type']
	});

	return () => {
		observer?.disconnect();
		toolbar.removeEventListener('focusin', onFocusIn);
		toolbar.removeEventListener('keydown', onKeyDown);
	};
}
