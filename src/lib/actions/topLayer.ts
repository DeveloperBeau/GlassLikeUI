/**
 * Puts an overlay in the browser's top layer, shared by every surface that
 * floats over the page (Popover, Alert, ActionSheet). In the top layer no
 * ancestor's overflow, transform or backdrop-filter clips the overlay, and the
 * one shown last sits above the others, whatever their z-index. Internal.
 */

/**
 * Shows the element in the top layer as a manual popover, where the browser
 * supports the `popover` attribute. Returns whether it did. Elsewhere the
 * element keeps its own position and z-index.
 */
export function showInTopLayer(element: HTMLElement): boolean {
	if (typeof element.showPopover !== 'function') return false;
	element.setAttribute('popover', 'manual');
	element.showPopover();
	return true;
}
