/**
 * The decisions behind TextField, SearchField and Picker, as plain functions,
 * so mutation testing reaches them (Stryker cannot instrument .svelte files).
 * Internal: the components import this module directly and the barrel does
 * not export it.
 */
import type { PickerOption } from '../constants/pickerOption';
import { isDevelopment } from './accessibleName';

/** The `aria-describedby` value for these ids, in order, or undefined when there are none. */
export function describedBy(ids: readonly (string | false | null | undefined)[]): string | undefined {
	const present = ids.filter((id): id is string => !!id);
	return present.length > 0 ? present.join(' ') : undefined;
}

/** The field state the clear button depends on. */
export interface ClearButtonState {
	clearable: boolean;
	disabled: boolean;
	readonly: boolean;
}

/** Whether a field shows its clear button: it is clearable, has text and can be edited. */
export function showsClearButton(value: string, { clearable, disabled, readonly }: ClearButtonState): boolean {
	return clearable && !disabled && !readonly && value.length > 0;
}

/** What a key press in a field does. */
export type FieldKeyAction = 'submit' | 'clear' | null;

/**
 * Enter submits. Escape clears when `clearsOnEscape` is set and there is text,
 * so an empty field leaves Escape to whatever is around it, such as a sheet.
 * Nothing happens while an input method is composing.
 */
export function fieldKeyAction(key: string, value: string, composing: boolean, clearsOnEscape: boolean): FieldKeyAction {
	if (composing) return null;
	if (key === 'Enter') return 'submit';
	if (key === 'Escape' && clearsOnEscape && value.length > 0) return 'clear';
	return null;
}

/** Whether any option, disabled or not, has this value. */
export function hasOption(options: readonly PickerOption[], value: string): boolean {
	return options.some((option) => option.value === value);
}

/** What is wrong with a control's label, as messages for a console warning. */
export function fieldLabelProblems(label: string): string[] {
	return label?.trim() ? [] : ['the label is empty, so the control has no accessible name'];
}

/** What is wrong with a picker's options, as messages for a console warning. */
export function pickerOptionProblems(options: readonly PickerOption[]): string[] {
	if (options.length === 0) return ['there are no options to choose from'];
	const problems: string[] = [];
	const seen = new Set<string>();
	const repeated = new Set<string>();
	for (const option of options) {
		if (seen.has(option.value)) repeated.add(option.value);
		seen.add(option.value);
	}
	for (const value of repeated) {
		problems.push(`the value "${value}" is used by more than one option; only the first can be chosen`);
	}
	if (options.some((option) => option.label.trim() === '')) {
		problems.push('an option has an empty label, so it has no accessible name');
	}
	return problems;
}

/** Writes each problem to the console in development, naming the component. */
export function warnFormField(component: string, problems: readonly string[]): void {
	if (!isDevelopment()) return;
	for (const problem of problems) console.warn(`[glasslikeui] ${component}: ${problem}.`);
}
