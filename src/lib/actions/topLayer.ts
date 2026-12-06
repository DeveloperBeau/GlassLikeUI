/**
 * Puts an overlay in the browser's top layer, shared by every surface that
 * floats over the page (Popover, Alert, ActionSheet). In the top layer no
 * ancestor's overflow, transform or backdrop-filter clips the overlay, and the
 * one shown last sits above the others, whatever their z-index. Internal.
 */

/**
 * Shows the element in the top layer as a manual popover, where the browser
 * supports the `popover` attribute. Returns whether it did. Elsewhere the
 * element keeps its own position and z-index. Safe to call again on an
 * element already shown: showing an open popover again would throw.
 */
export function showInTopLayer(element: HTMLElement): boolean {
	if (typeof element.showPopover !== 'function') return false;
	if (element.getAttribute('popover') === 'manual' && isOpenPopover(element)) return true;
	element.setAttribute('popover', 'manual');
	element.showPopover();
	return true;
}

function isOpenPopover(element: HTMLElement): boolean {
	let open = false;
	try {
		open = element.matches(':popover-open');
	} catch {
		// An engine that cannot parse the selector has never opened one.
	}
	return open;
}
