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

/**
 * The most ticks drawn for a tick at every step. More would run together into
 * a line, so the slider draws none instead.
 */
export const MAX_SLIDER_TICKS = 51;

/**
 * Where the tick marks go, as fractions of the track from 0 to 1, sorted and
 * distinct. `true` puts one at every step, both ends included, unless that
 * would be more than MAX_SLIDER_TICKS. A list puts one at each value in the
 * range, snapped to the value the slider settles on there. Anything else, or
 * a range with no length, draws none.
 */
export function sliderTickFractions(
	ticks: boolean | readonly number[] | undefined,
	range: SliderRange
): number[] {
	const span = range.max - range.min;
	if (!ticks || span <= 0) return [];
	let values: number[];
	if (ticks === true) {
		// The small allowance keeps float noise in span / step from dropping the last step.
		const count = Math.floor(span / range.step + 1e-9) + 1;
		if (count > MAX_SLIDER_TICKS) return [];
		values = Array.from({ length: count }, (_, i) => range.min + i * range.step);
	} else {
		values = ticks.filter((v) => Number.isFinite(v) && v >= range.min && v <= range.max);
	}
	const fractions = values.map((v) => sliderFraction(sliderValue(v, range), range));
	return [...new Set(fractions)].sort((a, b) => a - b);
}

/** The part of the track the fill covers, as fractions from 0 to 1. */
export interface SliderFillSpan {
	start: number;
	end: number;
}

/**
 * The span of the fill. With no neutral value it runs from the start of the
 * track to the knob, as before. With one it runs from the neutral value to the
 * knob, on whichever side the knob is, as iOS 26 draws a slider with a
 * `neutralValue`. A neutral value outside the range counts as the nearest
 * end, and one that is not a number counts as none.
 */
export function sliderFillSpan(value: number, neutral: number | undefined, range: SliderRange): SliderFillSpan {
	const knob = sliderFraction(value, range);
	if (neutral === undefined || Number.isNaN(neutral)) return { start: 0, end: knob };
	const origin = sliderFraction(Math.min(range.max, Math.max(range.min, neutral)), range);
	return { start: Math.min(origin, knob), end: Math.max(origin, knob) };
}
