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
	let lastItems: HTMLElement[] = [];
	// Whether focus is on a control in the toolbar, so that focus can follow
	// when that control is removed or disabled.
	let focusInside = false;
	const managed = new Set<HTMLElement>();

	/** The control nearest to `gone` in the old order that is still there: the next one, else the one before. */
	function nearest(gone: HTMLElement, items: HTMLElement[]): HTMLElement | null {
		const at = lastItems.indexOf(gone);
		const after = lastItems.slice(at + 1).find((item) => items.includes(item));
		const before = lastItems
			.slice(0, Math.max(0, at))
			.reverse()
			.find((item) => items.includes(item));
		return after ?? before ?? items[0] ?? null;
	}

	function sync() {
		const items = toolbarItems(toolbar);
		const previous = active;
		const lost = previous !== null && !items.includes(previous);
		const focusLost =
			lost &&
			focusInside &&
			(document.activeElement === previous ||
				document.activeElement === null ||
				document.activeElement === document.body);
		// Keep the tab stop where it was while that control is still there.
		active = lost ? nearest(previous, items) : (previous ?? items[0] ?? null);
		for (const item of items) {
			item.tabIndex = item === active ? 0 : -1;
			managed.add(item);
		}
		// A control that became a field keeps its own tab stop again.
		for (const element of managed) {
			if (items.includes(element) || !toolbar.contains(element) || !ownsArrowKeys(element)) continue;
			element.removeAttribute('tabindex');
			managed.delete(element);
		}
		lastItems = items;
		if (focusLost && active !== null) active.focus();
	}

	function onFocusIn(event: FocusEvent) {
		focusInside = true;
		const item = toolbarItems(toolbar).find((candidate) => candidate === event.target);
		if (item === undefined) return;
		active = item;
		sync();
	}

	function onFocusOut(event: FocusEvent) {
		const target = event.target as HTMLElement;
		const next = event.relatedTarget as Node | null;
		if (next !== null && toolbar.contains(next)) return;
		// A control removed or disabled while focused loses focus to nothing.
		// That is not the user leaving, so sync can still bring focus back.
		if (next === null && (!target.isConnected || !isFocusable(target))) return;
		focusInside = false;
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
