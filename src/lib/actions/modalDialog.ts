/**
 * The focus and keyboard handling an alert dialog needs while it is on screen,
 * shared by Alert and ActionSheet. It follows the WAI-ARIA dialog pattern:
 * focus moves in, Tab stays inside, the page behind is inert, Escape asks to
 * cancel, and focus goes back to the opener on close. Internal.
 */
import { inertSiblings } from './inertSiblings';
import { trapTab } from './focusTrap';
import { closeTopLayerDialog, showInTopLayer, showModalInTopLayer } from './topLayer';

/** What a modal dialog needs from the component that shows it. */
export interface ModalDialogOptions {
	/** The element to focus first, or null to focus the dialog itself. */
	initialFocus: () => HTMLElement | null;
	/** Runs when Escape is pressed inside the dialog. */
	onEscape: () => void;
	/**
	 * Runs when the browser closes the `<dialog>` layer itself rather than the
	 * component: a second Escape or back gesture that the browser no longer
	 * lets the page cancel, a form with `method="dialog"`, or a `command="close"`
	 * button. The dialog is already off the screen, so the component closes.
	 * Without it, onEscape runs.
	 */
	onClosed?: () => void;
	/**
	 * The overlay around the dialog (its backdrop), shown in the top layer where
	 * the browser supports it, so the dialog opened last is drawn above a
	 * Popover or another dialog and no ancestor clips it. A `<dialog>` is shown
	 * as a modal dialog, with its dim on `::backdrop` (see showModalInTopLayer).
	 */
	layer?: HTMLElement | null | undefined;
}

/**
 * Starts the modal behaviour on a dialog element and returns the function that
 * ends it. Ending it twice is safe. The opener is recorded before the page goes
 * inert, and focused again only once the page is interactive again.
 */
export function openModalDialog(dialog: HTMLElement, options: ModalDialogOptions): () => void {
	const doc = dialog.ownerDocument;
	const opener = doc.activeElement;
	// Something inside, such as an autofocus field, may already have focus.
	// Showing a modal dialog moves focus itself, so it is given back after.
	const focusedInside = opener instanceof HTMLElement && dialog.contains(opener) ? opener : null;
	const layer = options.layer;
	const modalLayer = layer instanceof HTMLDialogElement ? layer : null;
	if (modalLayer) showModalInTopLayer(modalLayer);
	else if (layer) showInTopLayer(layer);
	const releaseInert = inertSiblings(dialog);

	const target = focusedInside ?? options.initialFocus() ?? dialog;
	target.focus({ preventScroll: true });

	// Escape is handled on keydown below, which stops the browser closing the
	// dialog. Any other request to close it, such as a back gesture, is handled
	// the same way, and the dialog stays open until the component removes it.
	function onCancel(event: Event) {
		event.preventDefault();
		options.onEscape();
	}
	modalLayer?.addEventListener('cancel', onCancel);

	function onClose() {
		(options.onClosed ?? options.onEscape)();
	}
	modalLayer?.addEventListener('close', onClose);

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			// A nested dialog handles its own Escape first.
			event.stopPropagation();
			options.onEscape();
		} else {
			trapTab(event, dialog);
		}
	}
	dialog.addEventListener('keydown', onKeydown);

	let ended = false;
	return () => {
		if (ended) return;
		ended = true;
		dialog.removeEventListener('keydown', onKeydown);
		modalLayer?.removeEventListener('cancel', onCancel);
		// Removed first: the close below is the component's own.
		modalLayer?.removeEventListener('close', onClose);
		// The page behind a modal dialog cannot take focus until it is closed.
		if (modalLayer) closeTopLayerDialog(modalLayer);
		releaseInert();
		if (opener instanceof HTMLElement && opener.isConnected && opener !== doc.body) {
			opener.focus({ preventScroll: true });
		}
	};
}
