/**
 * The numbers Stepper works with, as plain functions, so mutation testing
 * reaches them (Stryker cannot instrument .svelte files). They follow
 * UIStepper: a value is clamped to the bounds but not snapped to the step,
 * and with `wraps` a step past one bound lands on the other. Internal.
 */

/** A stepper's bounds and step after bad values are replaced. */
export interface StepperRange {
	min: number;
	max: number;
	step: number;
}

/** How many steps Page Up and Page Down move, as in the WAI-ARIA spin button pattern. */
export const STEPPER_PAGE_STEPS = 10;

/** How long a button is held, in ms, before it starts to repeat. */
export const STEPPER_REPEAT_DELAY = 400;

/** The time between repeats while a button is held, in ms. */
export const STEPPER_REPEAT_INTERVAL = 100;

/**
 * The bounds and step for these props: a non-finite min is 0 and max is 100,
 * a max below min is raised to min, and a step that is not a positive finite
 * number is 1.
 */
export function stepperRange(min: number, max: number, step: number): StepperRange {
	const low = Number.isFinite(min) ? min : 0;
	const high = Math.max(low, Number.isFinite(max) ? max : 100);
	const size = Number.isFinite(step) && step > 0 ? step : 1;
	return { min: low, max: high, step: size };
}

/** The number of decimal places in `n`, so a sum of steps does not keep float noise. */
export function decimalsOf(n: number): number {
	// Small numbers print in exponent form, such as 2.5e-8: the mantissa's
	// decimals plus the exponent.
	const [mantissa, exponent] = String(n).split('e-') as [string, string?];
	const dot = mantissa.indexOf('.');
	const own = dot === -1 ? 0 : mantissa.length - dot - 1;
	return own + (exponent === undefined ? 0 : Number(exponent));
}

/** The value the stepper shows: clamped to the bounds. A non-finite value is min. */
export function stepperValue(value: number, range: StepperRange): number {
	if (!Number.isFinite(value)) return range.min;
	return Math.min(range.max, Math.max(range.min, value));
}

/**
 * The value `by` steps from `value`, a negative `by` going down. A step past a
 * bound stops on it. With `wraps`, a step from max goes to min and a step
 * from min goes to max.
 */
export function stepperNext(value: number, by: number, range: StepperRange, wraps: boolean): number {
	const { min, max, step } = range;
	const start = stepperValue(value, range);
	if (by === 0) return start;
	if (wraps && max > min) {
		if (by > 0 && start === max) return min;
		if (by < 0 && start === min) return max;
	}
	const decimals = Math.min(20, Math.max(decimalsOf(step), decimalsOf(min), decimalsOf(start)));
	const next = Number((start + by * step).toFixed(decimals));
	return Math.min(max, Math.max(min, next));
}

/** Whether a step in `direction` (1 up, -1 down) would change the value. */
export function canStep(value: number, direction: number, range: StepperRange, wraps: boolean): boolean {
	if (direction === 0 || range.max <= range.min) return false;
	if (wraps) return true;
	const start = stepperValue(value, range);
	return direction > 0 ? start < range.max : start > range.min;
}

/** What a key does to a spin button. */
export type StepperKeyAction = { kind: 'step'; by: number } | { kind: 'min' } | { kind: 'max' };

/** The WAI-ARIA spin button keys: Up and Down step, Page Up and Page Down step ten, Home and End go to the bounds. */
export function stepperKey(key: string): StepperKeyAction | null {
	switch (key) {
		case 'ArrowUp':
			return { kind: 'step', by: 1 };
		case 'ArrowDown':
			return { kind: 'step', by: -1 };
		case 'PageUp':
			return { kind: 'step', by: STEPPER_PAGE_STEPS };
		case 'PageDown':
			return { kind: 'step', by: -STEPPER_PAGE_STEPS };
		case 'Home':
			return { kind: 'min' };
		case 'End':
			return { kind: 'max' };
		default:
			return null;
	}
}
