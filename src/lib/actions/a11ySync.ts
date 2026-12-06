/**
 * Sync browser accessibility preferences (reduced transparency, more contrast,
 * reduced motion) onto data-attributes on the document root. Call once at app
 * startup so the library's CSS fallbacks activate in browsers that don't
 * support the matching @media queries natively.
 *
 * A preference the browser cannot report is left alone: its attribute is
 * neither set nor removed, so a value the page set itself, such as an in-app
 * reduced transparency setting, stays. Safari (WebKit 27.2) and Firefox 159
 * do not report `prefers-reduced-transparency`.
 *
 * Returns a cleanup function. Call it to detach the listeners.
 */

interface Mapping {
	media: string;
	/** The query that matches when the preference is not set, to tell "not set" from "not reported". */
	unset: string;
	attr: string;
	value?: string;
}

const MAPPINGS: Mapping[] = [
	{ media: '(prefers-reduced-transparency: reduce)', unset: '(prefers-reduced-transparency: no-preference)', attr: 'data-reduced-transparency' },
	{ media: '(prefers-contrast: more)', unset: '(prefers-contrast: no-preference)', attr: 'data-contrast', value: 'more' },
	{ media: '(prefers-reduced-motion: reduce)', unset: '(prefers-reduced-motion: no-preference)', attr: 'data-reduced-motion' }
];

/**
 * Whether the browser reports this preference. One that does matches one of
 * its values. One that does not, or does not know the feature, matches none.
 * `prefers-contrast` has more values than these two, so `less` and `custom`
 * count as reported too.
 */
function reportsPreference(matches: (query: string) => boolean, mapping: Pick<Mapping, 'media' | 'unset'>): boolean {
	if (matches(mapping.media) || matches(mapping.unset)) return true;
	const feature = mapping.media.slice(1, mapping.media.indexOf(':'));
	return matches(`(${feature})`);
}

export function syncAccessibilityPreferences(): () => void {
	if (
		typeof window === 'undefined' ||
		typeof document === 'undefined' ||
		typeof window.matchMedia !== 'function'
	) {
		return () => {};
	}

	const matches = (query: string) => window.matchMedia(query).matches;
	const cleanups = MAPPINGS.map(({ media, unset, attr, value }) => {
		// Not reported: leave whatever the page set. Nothing will ever change it.
		if (!reportsPreference(matches, { media, unset })) return () => {};
		const mql = window.matchMedia(media);

		const apply = () => {
			if (mql.matches) {
				document.documentElement.setAttribute(attr, value ?? 'true');
			} else {
				document.documentElement.removeAttribute(attr);
			}
		};

		apply();

		if (typeof mql.addEventListener === 'function') {
			mql.addEventListener('change', apply);
			return () => mql.removeEventListener('change', apply);
		}

		// Legacy Safari support
		if (typeof mql.addListener === 'function') {
			mql.addListener(apply);
			return () => mql.removeListener(apply);
		}

		return () => {};
	});

	return () => {
		for (const fn of cleanups) fn();
	};
}
