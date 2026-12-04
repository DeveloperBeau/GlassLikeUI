/**
 * What a badge shows, worked out from the value a caller gives it, as plain
 * functions so mutation testing reaches them (Stryker cannot instrument .svelte
 * files). Shared by Badge and the per-tab badge of TabView. Internal.
 */

/** A badge value: a count, a short text, `true` for a dot, or nothing. */
export type BadgeValue = number | string | boolean | null | undefined;

/** What a badge draws: nothing, a dot, or a short text such as a count. */
export type BadgeDisplay = { kind: 'hidden' } | { kind: 'dot' } | { kind: 'text'; text: string };

/** The largest count a badge shows before it reads as the maximum and a plus, as on iOS. */
export const DEFAULT_BADGE_MAX = 99;

/** The words read for a dot badge when the caller gives none. */
export const DEFAULT_DOT_BADGE_LABEL = 'New';

const HIDDEN: BadgeDisplay = { kind: 'hidden' };

/** The cap in use: a whole number of at least 1, else the default. */
function badgeCap(max: number): number {
	return Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_BADGE_MAX;
}

/**
 * What a badge shows for a value. A count below 1 (or not a number) hides the
 * badge, as a zero badge does on iOS, and a count over `max` reads "99+". A
 * text shows trimmed, and an empty one hides. `true` is a dot and `false` hides.
 */
export function badgeDisplay(value: BadgeValue, max: number = DEFAULT_BADGE_MAX): BadgeDisplay {
	if (typeof value === 'number') {
		if (!Number.isFinite(value) || value < 1) return HIDDEN;
		const count = Math.floor(value);
		const cap = badgeCap(max);
		return { kind: 'text', text: count > cap ? `${cap}+` : String(count) };
	}
	if (typeof value === 'string') {
		const text = value.trim();
		return text ? { kind: 'text', text } : HIDDEN;
	}
	return value === true ? { kind: 'dot' } : HIDDEN;
}

/**
 * The words assistive technology reads for a badge: the caller's `label` when
 * there is one, else the text the badge shows, or the default dot words for a
 * dot. Empty when the badge is hidden.
 */
export function badgeSpokenText(display: BadgeDisplay, label?: string): string {
	if (display.kind === 'hidden') return '';
	const own = label?.trim();
	if (own) return own;
	return display.kind === 'dot' ? DEFAULT_DOT_BADGE_LABEL : display.text;
}
