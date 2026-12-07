/**
 * Time limits and setup for seeded fuzz properties that drive the DOM.
 *
 * Vitest's default limit is 5 seconds of wall time. A seeded property does the
 * same work on every run, all of it on the CPU, so its wall time depends on
 * what else the machine runs. With a load average of 25 to 50 on a 10 core
 * machine, properties that take half a second on a quiet one took ten times
 * as long and ran out of time. The limit is there to catch a hang, not a busy
 * machine, so a property gets a limit scaled to the work it does.
 */

/** How many times slower than on a quiet machine a property may run before it counts as hung. */
export const LOAD_HEADROOM = 20;

/**
 * The time limit for a property that takes `quietMs` on a quiet machine, and
 * never less than Vitest's default. Pass the time the property was measured to
 * take in a run of its whole file, rounded up, and measure it again when its
 * runs or its setup change.
 */
export function fuzzTimeout(quietMs: number): number {
	return Math.max(5_000, quietMs * LOAD_HEADROOM);
}

/**
 * Takes the component stylesheets Vite injected out of the document, and
 * returns a function that puts them back.
 *
 * jsdom works out each getComputedStyle call by matching every injected rule,
 * and any change to the DOM throws the answer away, so a property that reads a
 * computed style on every step spends most of its time there. Use it only
 * where no rule of the library changes what the property checks, such as the
 * writing direction, which no library rule sets.
 */
export function detachComponentStyles(): () => void {
	const styles = [...document.head.querySelectorAll('style')];
	for (const style of styles) style.remove();
	return () => document.head.append(...styles);
}
