/**
 * ProgressView, mirroring SwiftUI's `ProgressView`.
 *
 * A value makes it determinate; no value makes it indeterminate. The
 * `automatic` style follows iOS: a determinate view is a linear bar, an
 * indeterminate one a spinner. `linear` and `circular` force the shape either
 * way, so all four combinations exist.
 */

export const PROGRESS_VIEW_STYLES = ['automatic', 'linear', 'circular'] as const;

export type ProgressViewStyle = (typeof PROGRESS_VIEW_STYLES)[number];

/** The shape actually drawn, once `automatic` is resolved. */
export type ResolvedProgressStyle = Exclude<ProgressViewStyle, 'automatic'>;

export const DEFAULT_PROGRESS_VIEW_STYLE: ProgressViewStyle = 'automatic';

/** Accessible name used when a ProgressView is given no label of any kind. */
export const DEFAULT_PROGRESS_LABEL = 'Loading';

/** Control sizes, as SwiftUI's `controlSize`. */
export const PROGRESS_SIZES = ['sm', 'md', 'lg'] as const;

export type ProgressSize = (typeof PROGRESS_SIZES)[number];

/**
 * Pixel sizes per control size: the spinner or ring diameter and the linear
 * track thickness. md matches the iOS medium activity indicator (20pt), lg
 * the large one (37pt).
 */
export const PROGRESS_SIZE_PX: Record<ProgressSize, { diameter: number; track: number }> = {
	sm: { diameter: 16, track: 3 },
	md: { diameter: 20, track: 4 },
	lg: { diameter: 37, track: 6 }
};

/** Spokes in the indeterminate spinner, as in the iOS activity indicator. */
export const SPINNER_SPOKES = 8;

/** Whether a value makes the view determinate: any finite number does. */
export function isDeterminate(value: number | null | undefined): value is number {
	// Number.isFinite, not the global isFinite: it rejects strings outright.
	return Number.isFinite(value);
}

/** A usable total: a positive finite number, otherwise 1 (SwiftUI's default). */
export function progressTotal(total: number | null | undefined): number {
	return Number.isFinite(total) && (total as number) > 0 ? (total as number) : 1;
}

/** The completed share, 0 to 1, or null while indeterminate. */
export function progressFraction(
	value: number | null | undefined,
	total: number | null | undefined
): number | null {
	if (!isDeterminate(value)) return null;
	const fraction = value / progressTotal(total);
	return Math.min(1, Math.max(0, fraction));
}

export function resolveProgressStyle(
	style: ProgressViewStyle,
	determinate: boolean
): ResolvedProgressStyle {
	if (style === 'linear' || style === 'circular') return style;
	return determinate ? 'linear' : 'circular';
}

export interface ProgressAria {
	'aria-valuemin'?: number;
	'aria-valuemax'?: number;
	'aria-valuenow'?: number;
	'aria-valuetext'?: string;
	'aria-busy'?: 'true';
}

/**
 * The progressbar attributes. Determinate: the range and the current value,
 * clamped into it. Indeterminate: no value at all (as the ARIA spec asks) and
 * aria-busy.
 */
export function progressAria(
	value: number | null | undefined,
	total: number | null | undefined,
	valueText?: string | null
): ProgressAria {
	if (!isDeterminate(value)) return { 'aria-busy': 'true' };
	const max = progressTotal(total);
	const aria: ProgressAria = {
		'aria-valuemin': 0,
		'aria-valuemax': max,
		'aria-valuenow': Math.min(max, Math.max(0, value))
	};
	if (valueText) aria['aria-valuetext'] = valueText;
	return aria;
}

/** Stroke dash values for a determinate ring of radius `radius`. */
export function ringDash(fraction: number, radius: number): { length: number; offset: number } {
	const length = 2 * Math.PI * radius;
	return { length, offset: length * (1 - fraction) };
}

/** Opacity of each spinner spoke, brightest first, fading round the ring. */
export function spinnerSpokeOpacities(count: number = SPINNER_SPOKES): number[] {
	return Array.from({ length: count }, (_, i) => 1 - (i * 0.75) / count);
}
