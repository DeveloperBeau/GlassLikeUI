import type { Snippet } from 'svelte';

/** One choice in a SegmentedControl. */
export interface Segment {
	/** The value the control takes when this segment is chosen. Unique within the control. */
	value: string;
	/** The segment's text, and its accessible name. */
	label: string;
	/** An icon drawn before the label. */
	icon?: Snippet;
	/** Whether the label is read by assistive technology only, for an icon-only segment. */
	hidesLabel?: boolean;
	/** Whether this segment cannot be chosen. */
	disabled?: boolean;
}
