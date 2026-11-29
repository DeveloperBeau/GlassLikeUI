/**
 * Exit animation for a bottom sheet: slide it down and out, then report that it
 * can be unmounted. Shared by every close path (close button, Escape, backdrop,
 * drag dismiss, the parent clearing `isOpen`), so none of them pops the sheet
 * away.
 *
 * The slide is the `transform` transition on `--sheet-y`. Completion is the
 * `transitionend` for `transform` on the sheet itself, with a bounded fallback
 * timer in case that event never fires (an interrupted or zero-length
 * transition). Under reduced motion there is no animation at all.
 */

import { SHEET_TRANSITION } from './dragSnapMath';
import {
	browserMotionEnvironment,
	prefersReducedMotion,
	type MotionEnvironment
} from './reducedMotion';

// Re-exported so the reduced-motion helpers stay importable from here.
export {
	REDUCED_MOTION_QUERY,
	browserMotionEnvironment,
	prefersReducedMotion,
	type MotionEnvironment
} from './reducedMotion';

/** The `--sheet-y` value of a sheet that is fully off the bottom of the screen. */
export const SHEET_CLOSED_Y = '100vh';

/**
 * How long to wait for `transitionend` before unmounting anyway, in ms. A little
 * longer than the 0.4s spring so a normal exit always finishes on the event.
 */
export const SHEET_EXIT_FALLBACK_MS = 520;

export interface SheetExitOptions {
	/** The sheet container: the element carrying `--sheet-y` and the transform transition. */
	element: HTMLElement;
	/** Called once, when the exit has finished and the sheet may be unmounted. */
	onDone: () => void;
	/** `--sheet-y` to return to if the exit is cancelled. Defaults to the value at the start. */
	restoreY?: string | undefined;
	/** Motion preferences. Defaults to the running page. */
	env?: MotionEnvironment | undefined;
}

export interface SheetExit {
	/** Abandon the exit and slide back to where the sheet was. No-op once finished. */
	cancel(): void;
}

/** Slide the sheet down and out and call `onDone` when the transform transition ends, the fallback timer fires, or at once under reduced motion. */
export function startSheetExit(options: SheetExitOptions): SheetExit {
	const { element, onDone } = options;

	if (prefersReducedMotion(options.env ?? browserMotionEnvironment())) {
		onDone();
		return { cancel() {} };
	}

	const startY = element.style.getPropertyValue('--sheet-y');
	let settled = false;

	const onEnd = (event: Event) => {
		if (event.target !== element) return;
		if ((event as TransitionEvent).propertyName !== 'transform') return;
		finish();
	};
	const timer = setTimeout(() => finish(), SHEET_EXIT_FALLBACK_MS);

	function release() {
		settled = true;
		element.removeEventListener('transitionend', onEnd);
		clearTimeout(timer);
	}

	function finish() {
		if (settled) return;
		release();
		onDone();
	}

	element.addEventListener('transitionend', onEnd);
	element.style.transition = SHEET_TRANSITION;
	element.style.setProperty('--sheet-y', SHEET_CLOSED_Y);

	return {
		cancel() {
			if (settled) return;
			release();
			element.style.transition = SHEET_TRANSITION;
			element.style.setProperty('--sheet-y', options.restoreY ?? startY);
		}
	};
}
