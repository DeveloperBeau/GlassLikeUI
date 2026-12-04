/**
 * One button of an Alert or an ActionSheet, mirroring a SwiftUI Button with a
 * ButtonRole inside `.alert` or `.confirmationDialog`.
 */
export interface AlertAction {
	/** The button's text, which is also its accessible name. */
	label: string;
	/**
	 * `cancel` dismisses without acting: Escape runs it, and it sits apart from
	 * the other buttons. `destructive` draws the label in the danger colour.
	 */
	role?: 'cancel' | 'destructive' | undefined;
	/** The default action: drawn filled, and run by Return in the alert's text field. */
	preferred?: boolean | undefined;
	/** Shows the button but stops it from being chosen. */
	disabled?: boolean | undefined;
	/** Runs when the button is chosen, before the dialog closes. */
	onclick?: (() => void) | undefined;
}
