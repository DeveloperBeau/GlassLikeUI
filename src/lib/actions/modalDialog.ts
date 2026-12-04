/**
 * The focus and keyboard handling an alert dialog needs while it is on screen,
 * shared by Alert and ActionSheet. It follows the WAI-ARIA dialog pattern:
 * focus moves in, Tab stays inside, the page behind is inert, Escape asks to
 * cancel, and focus goes back to the opener on close. Internal.
 */
import { inertSiblings } from './inertSiblings';
import { trapTab } from './focusTrap';
import { showInTopLayer } from './topLayer';

/** What a modal dialog needs from the component that shows it. */
export interface ModalDialogOptions {
	/** The element to focus first, or null to focus the dialog itself. */
	initialFocus: () => HTMLElement | null;
	/** Runs when Escape is pressed inside the dialog. */
	onEscape: () => void;
	/**
	 * The overlay around the dialog (its backdrop), shown in the top layer where
	 * the browser supports it, so the dialog opened last is drawn above a
	 * Popover or another dialog and no ancestor clips it.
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
	if (options.layer) showInTopLayer(options.layer);
	const releaseInert = inertSiblings(dialog);

	const target = options.initialFocus();
	// Leave focus alone if something inside (an autofocus field) already has it.
	if (!dialog.contains(doc.activeElement)) (target ?? dialog).focus({ preventScroll: true });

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
		releaseInert();
		if (opener instanceof HTMLElement && opener.isConnected && opener !== doc.body) {
			opener.focus({ preventScroll: true });
		}
	};
}
