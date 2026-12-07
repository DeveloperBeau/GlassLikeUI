/** One choice in a Picker. */
export interface PickerOption {
	/** The value the picker takes when this option is chosen. Unique within the picker. */
	value: string;
	/** The option's text, and its accessible name. */
	label: string;
	/** Whether this option is shown but cannot be chosen. */
	disabled?: boolean;
}
