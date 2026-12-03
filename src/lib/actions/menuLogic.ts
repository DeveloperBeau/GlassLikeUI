/**
 * The keyboard and activation decisions Menu makes, as plain functions, so
 * mutation testing reaches them (Stryker cannot instrument .svelte files). The
 * menu follows the WAI-ARIA menu pattern. Internal.
 */

/** Matches every item of a menu: plain items and checkable ones. */
export const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]';

/**
 * The index of the item a key press moves focus to, or `null` when the key is
 * not one the menu moves on. ArrowDown and ArrowUp step through the items and
 * wrap at either end. From no focused item (`index` -1) ArrowDown goes to the
 * first and ArrowUp to the last. Home and End go to the first and last item.
 */
export function menuKeyTarget(key: string, index: number, count: number): number | null {
	if (count <= 0) return null;
	switch (key) {
		case 'ArrowDown':
			return index < 0 ? 0 : (index + 1) % count;
		case 'ArrowUp':
			return index < 0 ? count - 1 : (index - 1 + count) % count;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}

/** The attributes of an item that decide what activating it does. */
export interface MenuItemState {
	/** The item's `aria-disabled`. */
	disabled: string | null;
	/** The item's `aria-haspopup`, set on an item that opens a submenu. */
	haspopup: string | null;
}

/**
 * Whether activating an item closes the menu. An item that runs an action
 * closes it, as on iOS. A disabled item does nothing, and an item that opens a
 * submenu keeps the menu open so the submenu can show.
 */
export function activationCloses(item: MenuItemState): boolean {
	if (item.disabled === 'true') return false;
	return item.haspopup === null || item.haspopup === 'false';
}

/** Reads the MenuItemState of an element. */
export function menuItemState(element: Element): MenuItemState {
	return {
		disabled: element.getAttribute('aria-disabled'),
		haspopup: element.getAttribute('aria-haspopup')
	};
}

/**
 * Which key opens and which closes a submenu, by text direction. The open key
 * points into the submenu, the close key back out, as the arrow suggests.
 */
export function submenuKeyAction(key: string, rtl = false): 'open' | 'close' | null {
	const into = rtl ? 'ArrowLeft' : 'ArrowRight';
	const out = rtl ? 'ArrowRight' : 'ArrowLeft';
	if (key === into) return 'open';
	if (key === out || key === 'Escape') return 'close';
	return null;
}

/** The sizes a menu section lays its items out in, as UIMenu's preferred element size does. */
export type MenuSectionSize = 'small' | 'medium' | 'large';

/** Every MenuSectionSize. */
export const MENU_SECTION_SIZES: readonly MenuSectionSize[] = ['small', 'medium', 'large'];

/** The size in use: the given one when it is known, else `large`, the list layout. */
export function menuSectionSize(size: string | undefined): MenuSectionSize {
	return (MENU_SECTION_SIZES as readonly string[]).includes(size ?? '')
		? (size as MenuSectionSize)
		: 'large';
}
