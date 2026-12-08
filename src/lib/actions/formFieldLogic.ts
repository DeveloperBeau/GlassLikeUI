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

/**
 * Text as a screen reader speaks it: case, and spacing around and between
 * words, make no difference. Missing text, from untyped code, is silence.
 */
function spoken(text: string | null | undefined): string {
	return (text ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

/** Whether two texts would be spoken the same, so exposing both says one thing twice. */
export function readsAs(a: string | null | undefined, b: string | null | undefined): boolean {
	return spoken(a) === spoken(b);
}

/**
 * How a field shows its hint text while it is empty. `placeholder` goes on the
 * input, where assistive technology reads it after the name. `overlay` is
 * drawn over the input and hidden from assistive technology, because it says
 * the same as the name: a screen reader would otherwise read it twice.
 */
export interface FieldHint {
	placeholder: string | undefined;
	overlay: string | undefined;
}

/**
 * The hint for a field named `label`. A blank hint shows nothing. A hint that
 * reads as the label is drawn as an overlay, never as the placeholder.
 */
export function fieldHint(label: string, placeholder: string | null | undefined): FieldHint {
	const text = placeholder ?? '';
	if (!text.trim()) return { placeholder: undefined, overlay: undefined };
	if (readsAs(text, label)) return { placeholder: undefined, overlay: text };
	return { placeholder: text, overlay: undefined };
}

/** What a field shows, for deciding whether its overlay hint is drawn. */
export interface ShownText {
	/** The bound value. */
	value: string;
	/**
	 * Whether the input holds text it cannot turn into a value, such as a lone
	 * "-" in a number field, which leaves `value` empty.
	 */
	badInput?: boolean;
	/** The value a form reset is putting back, while it is under way. */
	resetTo?: string | undefined;
}

/**
 * Whether a field draws its overlay hint: it has one and shows no text. A
 * reset under way that puts text back hides it before the binding has that
 * text. A pending reset can only hide the hint, never draw it: it may yet be
 * cancelled, and the typed text would stay under a drawn hint.
 */
export function showsHintOverlay(hint: FieldHint, { value, badInput = false, resetTo }: ShownText): boolean {
	if (hint.overlay === undefined || badInput) return false;
	if (resetTo) return false;
	return value.length === 0;
}

/**
 * The name of a search landmark around a field named `label`, or undefined
 * for none. A landmark that holds one named field needs no name of its own,
 * and one that repeats the field's name is read twice on the way in.
 */
export function searchLandmarkName(label: string, landmarkLabel: string | null | undefined): string | undefined {
	if (!landmarkLabel?.trim()) return undefined;
	return readsAs(landmarkLabel, label) ? undefined : landmarkLabel;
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
