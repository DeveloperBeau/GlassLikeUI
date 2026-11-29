/**
 * The reduced-motion decision shared by the sheet's exit animation and its drag
 * action. Kept free of either so both can import it without a cycle.
 */

/** The media query that signals a reduced-motion preference. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * The slice of the browser that the reduced-motion decision reads. Passed in so
 * tests can supply doubles instead of a real `matchMedia` and document.
 */
export interface MotionEnvironment {
	matchMedia?: ((query: string) => { matches: boolean }) | undefined;
	root?: { getAttribute(name: string): string | null } | null | undefined;
}

/** The environment of the running page: `window.matchMedia` and the root element. */
export function browserMotionEnvironment(): MotionEnvironment {
	return {
		matchMedia:
			typeof window !== 'undefined' && typeof window.matchMedia === 'function'
				? (query) => window.matchMedia(query)
				: undefined,
		root: typeof document !== 'undefined' ? document.documentElement : undefined
	};
}

/**
 * Whether motion should be skipped: the OS asks for reduced motion, or the page
 * set `data-reduced-motion="true"` on the root (see a11ySync).
 */
export function prefersReducedMotion(env: MotionEnvironment = browserMotionEnvironment()): boolean {
	if (env.root?.getAttribute('data-reduced-motion') === 'true') return true;
	return env.matchMedia?.(REDUCED_MOTION_QUERY).matches === true;
}
