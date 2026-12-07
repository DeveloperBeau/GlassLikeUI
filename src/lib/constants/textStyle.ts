/**
 * Colours and alignments for the Text component. Internal: the component
 * imports this module directly and the barrel does not export it.
 */

/**
 * Text colour CSS values by `color` prop. On a toned glass surface (see
 * adaptiveTone) the neutral and accent colours follow the backdrop through
 * --glass-fg, --glass-fg-secondary and --glass-fg-accent, as Label and
 * SymbolImage do. Elsewhere those tokens are unset and the theme colour is
 * used. Tertiary maps to the secondary tone, the dimmest colour that holds
 * 4.5:1 there. White and danger are explicit colours and do not follow the
 * tone.
 */
export const TEXT_STYLE_COLORS = {
	primary: 'var(--glass-fg, var(--color-text))',
	secondary: 'var(--glass-fg-secondary, var(--color-text-secondary))',
	tertiary: 'var(--glass-fg-secondary, var(--color-text-tertiary))',
	accent:
		'var(--glass-fg-accent, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white))))',
	white: '#ffffff',
	danger:
		'var(--color-danger-text, color-mix(in srgb, var(--color-danger, #d23c3c) var(--glass-danger-text-strength, 25%), var(--glass-text-toward, white)))'
} as const;

/**
 * Text alignment CSS values by `alignment` prop. Leading and trailing are the
 * logical start and end, so they swap under a right to left layout, as in
 * SwiftUI.
 */
export const TEXT_STYLE_ALIGNMENTS = {
	leading: 'start',
	center: 'center',
	trailing: 'end'
} as const;

/** A `color` value Text accepts. */
export type TextStyleColor = keyof typeof TEXT_STYLE_COLORS;

/** An `alignment` value Text accepts. */
export type TextStyleAlignment = keyof typeof TEXT_STYLE_ALIGNMENTS;
