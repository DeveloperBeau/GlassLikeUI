/**
 * Roving focus for a WAI-ARIA toolbar: the toolbar is one tab stop, and the
 * arrow keys, Home and End move between its controls. The controls are
 * whatever focusable elements the page puts inside, so they are found in the
 * DOM, and found again whenever the content changes. Internal.
 */

import { isInRightToLeft, rovingTarget } from './rovingIndex';

/**
 * The elements that can be toolbar controls, before disabled, hidden and
 * field-like ones are dropped. Selects and text areas are always fields, so
 * they are not listed.
 */
const ITEM_SELECTOR = [
	'button',
	'a[href]',
	'input:not([type="hidden"])',
	'[role="button"]',
	'[role="link"]',
	'[role="checkbox"]',
	'[role="switch"]'
].join(', ');

/** Marks a control whose tab index the toolbar set. */
const MANAGED = 'data-toolbar-roving';

/** Input types whose arrow keys do not move a caret or change a value. */
const KEYLESS_INPUT_TYPES = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'color', 'file']);

/**
 * Whether `element` can take focus at all: not disabled (on its own or by a
 * disabled fieldset), not inside a `hidden` or `inert` subtree, and not hidden
 * by CSS. An `aria-disabled` control stays reachable, as the WAI-ARIA toolbar
 * pattern recommends.
 */
export function isFocusable(element: Element): boolean {
	if (element.matches(':disabled')) return false;
	if (element.closest('[hidden], [inert]') !== null) return false;
	// checkVisibility covers display: none and visibility: hidden on the element
	// or an ancestor. Engines without it (jsdom) count the element as shown.
	const shown = (element as HTMLElement).checkVisibility?.({ checkVisibilityCSS: true });
	return shown !== false;
}

/**
 * Whether `element` is a control the arrow keys move to. Fields that need the
 * arrow keys themselves (see ownsArrowKeys) are left out: they keep a tab stop
 * of their own, so Tab and Shift+Tab can always leave them and reach the rest.
 */
export function isToolbarItem(element: Element): boolean {
	return isFocusable(element) && !ownsArrowKeys(element);
}

/** The controls inside `toolbar` that the arrow keys move between, in document order. */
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
 * controls. Text fields, sliders and selects in it keep their own tab stop. `orientation` picks the arrow keys: Left and Right (swapped under
 * `dir="rtl"`) or Up and Down. Movement wraps at the ends, Home and End jump to
 * them. Returns a teardown that removes the listeners. The tab indexes stay, so a
 * teardown followed by a new setup, as on an orientation change, never leaves
 * the toolbar with no tab stop.
 */
export function toolbarFocus(toolbar: HTMLElement, orientation: 'horizontal' | 'vertical'): () => void {
	let active: HTMLElement | null = null;
	// The controls as of the last sync, to find the one nearest a removed control.
	let lastItems: HTMLElement[] = [];
	// Whether focus is in the toolbar, so that focus can follow when the focused
	// control is removed or disabled.
	let focusInside = false;

	/**
	 * The control to move to when `gone` leaves: the next one in the old order
	 * that is still there, else the nearest one before it, else the first.
	 */
	function nearest(gone: HTMLElement | null, items: HTMLElement[]): HTMLElement | null {
		// gone is always in lastItems, or null before there were any controls.
		const at = lastItems.indexOf(gone as HTMLElement);
		const order = [...lastItems.slice(at + 1), ...lastItems.slice(0, at).reverse()];
		return order.find((item) => items.includes(item)) ?? items[0] ?? null;
	}

	function sync() {
		const items = toolbarItems(toolbar);
		const previous = active;
		const lost = !items.includes(previous as HTMLElement);
		const focusLost =
			lost &&
			focusInside &&
			(document.activeElement === previous || document.activeElement === document.body);
		// Keep the tab stop where it was while that control is still there.
		active = lost ? nearest(previous, items) : previous;
		for (const item of items) {
			item.tabIndex = item === active ? 0 : -1;
			item.setAttribute(MANAGED, '');
		}
		// A control that turned into a field gets its own tab stop back.
		for (const element of toolbar.querySelectorAll<HTMLElement>(`[${MANAGED}]`)) {
			if (!ownsArrowKeys(element)) continue;
			element.removeAttribute('tabindex');
			element.removeAttribute(MANAGED);
		}
		lastItems = items;
		if (focusLost) active?.focus();
	}

	function onFocusIn(event: FocusEvent) {
		focusInside = true;
		const item = toolbarItems(toolbar).find((candidate) => candidate === event.target);
		if (item === undefined) return;
		active = item;
		sync();
	}

	function onFocusOut(event: FocusEvent) {
		const next = event.relatedTarget as Node | null;
		if (next !== null) {
			if (!toolbar.contains(next)) focusInside = false;
			return;
		}
		// Focus going nowhere from a control that is still there is the user
		// leaving. From one being removed or disabled it is not, and sync brings
		// focus back.
		const target = event.target as Element;
		if (target.isConnected && isFocusable(target)) focusInside = false;
	}

	function onKeyDown(event: KeyboardEvent) {
		if (event.defaultPrevented) return;
		const target = event.target as HTMLElement;
		const items = toolbarItems(toolbar);
		const current = items.indexOf(target);
		if (current === -1) return;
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
	toolbar.addEventListener('focusout', onFocusOut);
	toolbar.addEventListener('keydown', onKeyDown);
	const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(sync);
	observer?.observe(toolbar, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['disabled', 'inert', 'hidden', 'href', 'type', 'style', 'class']
	});

	return () => {
		observer?.disconnect();
		toolbar.removeEventListener('focusin', onFocusIn);
		toolbar.removeEventListener('focusout', onFocusOut);
		toolbar.removeEventListener('keydown', onKeyDown);
	};
}
