/**
 * Color design tokens
 * Centralized color constants for consistent theming
 */

/**
 * Text color CSS values. On a toned glass surface (see adaptiveTone) the
 * neutral ones follow the backdrop through --glass-fg and --glass-fg-secondary,
 * and accent through --glass-fg-accent, the accent mixed as far toward black or
 * white as it must be to hold 4.5:1 there. Elsewhere those are unset and the
 * theme colour is used. Tertiary maps to the secondary tone, the dimmest
 * colour that holds 4.5:1 there.
 */
export const TEXT_COLORS = {
	primary: 'var(--glass-fg, var(--color-text))',
	secondary: 'var(--glass-fg-secondary, var(--color-text-secondary))',
	tertiary: 'var(--glass-fg-secondary, var(--color-text-tertiary))',
	accent: 'var(--glass-fg-accent, var(--color-accent))',
	white: '#ffffff'
} as const;

/** Background color variants */
export const BG_COLORS = {
	primary: 'var(--color-bg)',
	secondary: 'var(--color-bg-secondary)',
	tertiary: 'var(--color-bg-tertiary)',
	accent: 'var(--color-accent)',
	transparent: 'transparent'
} as const;

// Type exports
export type TextColor = keyof typeof TEXT_COLORS;
export type BgColor = keyof typeof BG_COLORS;
