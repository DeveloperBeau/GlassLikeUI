/**
 * Time limits and setup for seeded fuzz properties that drive the DOM, and for
 * other jsdom tests that do as much work.
 *
 * Vitest's default limit is 5 seconds of wall time. A seeded property does the
 * same work on every run, all of it on the CPU, so its wall time depends on
 * what else the machine runs. With a load average of 25 to 90 on a 10 core
 * machine, two things stretched it: the work ran up to 20 times slower, and a
 * worker could stall for 5 seconds at a time, so a property that needs a third
 * of a second once took 5.3 seconds. The limit is there to catch a hang, not a
 * busy machine, so a property gets a limit scaled to the work it does, plus
 * room for a stall. vitest.config.ts gives every jsdom test the limit for a
 * quarter of a second of work.
 */

/** How many times slower than on a quiet machine a property may run before it counts as hung. */
export const LOAD_HEADROOM = 20;

/** Room for a worker that a busy machine stops running for a while, on top of the scaled work. */
export const STALL_ALLOWANCE_MS = 10_000;

/**
 * The time limit for a test that takes `quietMs` on a quiet machine. Pass the
 * time it was measured to take in a run of its whole file, rounded up, and
 * measure it again when its runs or its setup change. To measure, run the file
 * alone three times on an otherwise idle machine with
 * `npx vitest run <file> --reporter=verbose`, take the test's longest time
 * and round it up to the next 50 ms. The figures passed today were measured
 * that way while other work kept the machine busy, so they err high.
 */
export function scaledTimeout(quietMs: number): number {
	return STALL_ALLOWANCE_MS + quietMs * LOAD_HEADROOM;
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
 * __tests__/components/noDirectionRule.test.ts fails if one ever does.
 */
export function detachComponentStyles(): () => void {
	const styles = [...document.head.querySelectorAll('style')];
	for (const style of styles) style.remove();
	return () => document.head.append(...styles);
}
