/**
 * The accessible name of a control that shows only a glyph, such as
 * IconButton. Internal: the component imports this module directly and the
 * barrel does not export it.
 */

/** The ways a caller can name an icon-only control. */
export interface AccessibleNameSources {
	label?: string | null | undefined;
	ariaLabel?: string | null | undefined;
	ariaLabelledby?: string | null | undefined;
}

/** The text with surrounding space removed, or undefined when nothing is left. */
export function nonEmpty(text: string | null | undefined): string | undefined {
	const trimmed = text?.trim();
	return trimmed ? trimmed : undefined;
}

/**
 * The value for the `aria-label` attribute: `aria-label` when given, else
 * `label`. Undefined when both are empty, so the attribute is left out rather
 * than written empty, which would name the button with nothing.
 */
export function ariaLabelFor({ label, ariaLabel }: AccessibleNameSources): string | undefined {
	return nonEmpty(ariaLabel) ?? nonEmpty(label);
}

/** Whether any of the sources gives the control a name. */
export function hasAccessibleName(sources: AccessibleNameSources): boolean {
	return ariaLabelFor(sources) !== undefined || nonEmpty(sources.ariaLabelledby) !== undefined;
}

/** Whether warnings are on: everywhere except a production build. */
export function isDevelopment(): boolean {
	const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
	return !env || env.NODE_ENV !== 'production';
}

/**
 * Warns in development when the control has no name, naming the component and
 * the props that would give it one. Returns whether it warned.
 */
export function warnIfUnnamed(component: string, sources: AccessibleNameSources): boolean {
	if (hasAccessibleName(sources) || !isDevelopment()) return false;
	console.warn(
		`[glasslikeui] ${component}: the button has no accessible name. Pass label, aria-label or aria-labelledby.`
	);
	return true;
}
