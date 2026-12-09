/**
 * Puts an overlay in the browser's top layer, shared by every surface that
 * floats over the page (Menu, Popover, Alert, ActionSheet, Sheet). In the top
 * layer no ancestor's overflow, transform or backdrop-filter clips the
 * overlay, and the one shown last sits above the others, whatever their
 * z-index. Internal.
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

/**
 * Shows a `<dialog>` as a modal dialog in the top layer, where the browser
 * supports it, and returns whether it did. A modal overlay draws its dim on
 * the dialog's `::backdrop`: Safari on iOS 26 and later tints the strip under
 * its toolbar to match a modal dialog's backdrop, but fills that strip with
 * the page background for anything else in the top layer, so a dim drawn by
 * an element there leaves a solid bar under the toolbar.
 *
 * Elsewhere the dialog is opened with the `open` attribute and keeps its own
 * position, z-index and dim. Safe to call again on a dialog already open.
 */
export function showModalInTopLayer(dialog: HTMLDialogElement): boolean {
	if (dialog.open) return isModal(dialog);
	if (typeof dialog.showModal === 'function') {
		try {
			dialog.showModal();
			return true;
		} catch {
			// A dialog that is not connected cannot be shown as a modal.
		}
	}
	dialog.setAttribute('open', '');
	return false;
}

/**
 * Closes a dialog shown by showModalInTopLayer, so the page behind it is no
 * longer blocked and can take focus again. Safe on a closed dialog.
 */
export function closeTopLayerDialog(dialog: HTMLDialogElement): void {
	if (!dialog.open) return;
	if (typeof dialog.close === 'function') dialog.close();
	else dialog.removeAttribute('open');
}

function isModal(element: HTMLElement): boolean {
	let modal = false;
	try {
		modal = element.matches(':modal');
	} catch {
		// An engine that cannot parse the selector has no modal dialogs.
	}
	return modal;
}
