/**
 * The numbers Slider works with, as plain functions, so mutation testing
 * reaches them (Stryker cannot instrument .svelte files). They follow the
 * rules of a native `<input type="range">`, which sits under the slider, so
 * the drawn knob and fill always agree with the value the browser reports.
 * Internal.
 */

/** A slider's bounds and step after bad values are replaced. */
export interface SliderRange {
	min: number;
	max: number;
	step: number;
}

/**
 * The bounds and step a native range input would use for these props: a
 * missing or non-finite min is 0 and max is 100, a max below min is raised to
 * min, and a step that is not a positive number is 1.
 */
export function sliderRange(min: number, max: number, step: number): SliderRange {
	const low = Number.isFinite(min) ? min : 0;
	const high = Number.isFinite(max) ? Math.max(low, max) : Math.max(low, 100);
	const size = Number.isFinite(step) && step > 0 ? step : 1;
	return { min: low, max: high, step: size };
}

/** The number of decimal places in `step`, so snapping does not leave float noise. */
export function stepDecimals(step: number): number {
	// Small numbers print in exponent form, such as 2.5e-8: the mantissa's
	// decimals plus the exponent.
	const [mantissa, exponent] = String(step).split('e-') as [string, string?];
	const dot = mantissa.indexOf('.');
	const own = dot === -1 ? 0 : mantissa.length - dot - 1;
	return own + (exponent === undefined ? 0 : Number(exponent));
}

/**
 * The value a native range input settles on: clamped to the bounds, then the
 * nearest step from min, and never a step past max. A non-finite value is the
 * midpoint, the input's own default.
 */
export function sliderValue(value: number, range: SliderRange): number {
	const { min, max, step } = range;
	const start = Number.isFinite(value) ? value : min + (max - min) / 2;
	const clamped = Math.min(max, Math.max(min, start));
	const decimals = Math.min(20, Math.max(stepDecimals(step), stepDecimals(min)));
	// Float noise is removed before comparing with max: 0.1 * 3 is 0.30000000000000004,
	// which would otherwise count as past a max of 0.3.
	const tidy = (n: number) => Number(n.toFixed(decimals));
	let snapped = tidy(min + Math.round((clamped - min) / step) * step);
	if (snapped > max) snapped = tidy(snapped - step);
	// Rounding to the decimals can cross a bound that has more of them than toFixed keeps.
	return Math.min(max, Math.max(min, snapped));
}

/** How far along the track `value` sits, from 0 at min to 1 at max. 0 when the bounds meet. */
export function sliderFraction(value: number, range: SliderRange): number {
	const span = range.max - range.min;
	if (span <= 0) return 0;
	return Math.min(1, Math.max(0, (value - range.min) / span));
}
