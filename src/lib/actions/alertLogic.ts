/**
 * The decisions Alert and ActionSheet make about their buttons, as plain
 * functions so mutation testing reaches them (Stryker cannot instrument .svelte
 * files). They follow iOS 26 alerts and confirmation dialogs and the WAI-ARIA
 * alertdialog pattern. Internal.
 */
import type { AlertAction } from '../constants/alertAction';

/** A label longer than this does not fit beside another, so the buttons stack. */
export const LONG_ACTION_LABEL = 14;

/** How an alert lays out its buttons: in a row, or stacked. */
export type AlertAxis = 'horizontal' | 'vertical';

/** The axis of an alert's buttons and the order to draw them in, as indexes into the actions. */
export interface AlertLayout {
	axis: AlertAxis;
	order: number[];
}

/** The index of the first cancel action, or -1. */
function cancelIndex(actions: readonly AlertAction[]): number {
	return actions.findIndex((action) => action.role === 'cancel');
}

/**
 * Lays out an alert's buttons as iOS 26 does. One or two short buttons sit in
 * a row with the cancel button leading. Three or more, or a label too long to
 * share the row, stack, with the cancel button last.
 */
export function alertLayout(actions: readonly AlertAction[]): AlertLayout {
	const cancel = cancelIndex(actions);
	const rest = actions.map((_, i) => i).filter((i) => i !== cancel);
	const fits = actions.every((action) => action.label.length <= LONG_ACTION_LABEL);
	if (actions.length <= 2 && fits) {
		return { axis: 'horizontal', order: cancel < 0 ? rest : [cancel, ...rest] };
	}
	return { axis: 'vertical', order: cancel < 0 ? rest : [...rest, cancel] };
}

/**
 * The action Escape runs, or null. It is the cancel action. A one button alert
 * with no cancel, such as an OK alert, runs that button, since it only
 * acknowledges. Otherwise Escape does nothing: the choice has to be made. A
 * disabled action never runs.
 */
export function escapeActionIndex(actions: readonly AlertAction[]): number | null {
	const cancel = cancelIndex(actions);
	const index = cancel >= 0 ? cancel : actions.length === 1 ? 0 : -1;
	if (index < 0 || actions[index]!.disabled) return null;
	return index;
}

/**
 * The action that takes focus when the dialog opens, or null to focus the
 * dialog itself. The WAI-ARIA alertdialog pattern asks for the least
 * destructive choice: the cancel action, else the first that is not
 * destructive, else the first that is enabled. With `cancelHidden` (an
 * anchored action sheet, whose Cancel is kept for assistive technology but
 * not drawn) the choice is the first visible action that is not destructive.
 * When there is none (the usual "Delete Photo, Cancel" sheet) the answer is
 * null, so the dialog itself takes focus: one Return never runs a destructive
 * action, the sheet opens looking as iOS draws it, and Tab still reaches the
 * hidden Cancel, which shows itself on focus.
 */
export function initialFocusIndex(
	actions: readonly AlertAction[],
	cancelHidden = false
): number | null {
	const enabled = actions.map((action, i) => ({ action, i })).filter(({ action }) => !action.disabled);
	const pick = cancelHidden
		? enabled.find(({ action }) => action.role !== 'cancel' && action.role !== 'destructive')
		: (enabled.find(({ action }) => action.role === 'cancel') ??
			enabled.find(({ action }) => action.role !== 'destructive') ??
			enabled[0]);
	return pick ? pick.i : null;
}

/**
 * The action that takes focus when an action sheet opens, or null to focus
 * the sheet itself. It is initialFocusIndex, except that it never picks a
 * destructive action: an action sheet can always be put away with Escape or a
 * tap outside, so the sheet itself is a safe place to start, and one Return
 * on a sheet that offers only "Delete" never deletes.
 */
export function actionSheetFocusIndex(
	actions: readonly AlertAction[],
	cancelHidden: boolean
): number | null {
	const index = initialFocusIndex(actions, cancelHidden);
	return index !== null && actions[index]!.role === 'destructive' ? null : index;
}

/** The action Return runs from the alert's text field: the first enabled preferred one, or null. */
export function submitActionIndex(actions: readonly AlertAction[]): number | null {
	const index = actions.findIndex((action) => action.preferred && !action.disabled);
	return index < 0 ? null : index;
}

/** The buttons of an action sheet: the main group in order, and the cancel action apart. */
export interface ActionSheetGroups {
	main: number[];
	cancel: number | null;
}

/** Splits an action sheet's actions into the main group and the cancel action, drawn apart on iOS. */
export function actionSheetGroups(actions: readonly AlertAction[]): ActionSheetGroups {
	const cancel = cancelIndex(actions);
	return {
		main: actions.map((_, i) => i).filter((i) => i !== cancel),
		cancel: cancel < 0 ? null : cancel
	};
}

/**
 * What is wrong with a list of actions, as messages for a console warning. An
 * empty list is fine for an Alert, which falls back to an OK button.
 */
export function alertActionProblems(actions: readonly AlertAction[]): string[] {
	const problems: string[] = [];
	if (actions.filter((action) => action.role === 'cancel').length > 1) {
		problems.push('more than one action has role "cancel"; only the first is treated as cancel');
	}
	if (actions.some((action) => action.label.trim() === '')) {
		problems.push('an action has an empty label, so its button has no accessible name');
	}
	return problems;
}

/** Writes each problem with the actions to the console, once per call, naming the component. */
export function warnAlertActions(component: string, actions: readonly AlertAction[]): void {
	for (const problem of alertActionProblems(actions)) {
		console.warn(`[glasslikeui] ${component}: ${problem}.`);
	}
}

/** The button an Alert shows when it is given no actions, as SwiftUI's alert does. */
export const DEFAULT_ALERT_ACTIONS: readonly AlertAction[] = Object.freeze([{ label: 'OK' }]);

/**
 * What Escape or a tap outside does to an action sheet. With a cancel action
 * it runs that action, or nothing while it is disabled. With none the sheet
 * just closes ('close'): unlike an alert, an action sheet can always be put
 * away without choosing.
 */
export function actionSheetDismissal(actions: readonly AlertAction[]): number | 'close' | null {
	const cancel = cancelIndex(actions);
	if (cancel < 0) return 'close';
	return actions[cancel]!.disabled ? null : cancel;
}
