import { compile } from 'svelte/compiler';
import { parseRules, type CssRule } from './cssCascade';

/** The compiled, scoped style rules of a component source, in source order. */
export function componentRules(source: string): CssRule[] {
	const css = compile(source, { filename: 'Component.svelte', css: 'external' }).css?.code ?? '';
	return parseRules(css);
}

/** A selector with the Svelte scoping classes removed, so tests read like the source. */
export function unscoped(selector: string): string {
	return selector
		.replace(/:where\(\.svelte-\w+\)/g, '')
		.replace(/\.svelte-\w+/g, '')
		.replace(/\s+/g, ' ');
}

/**
 * What the rules written with exactly this selector and at-rule add up to. A
 * later rule overrides an earlier one, as it would in the browser, so a test
 * cannot pass on a declaration that something further down takes back.
 */
export function declarationsOf(
	rules: CssRule[],
	selector: string,
	at: string | null = null
): Record<string, string> | undefined {
	const found = rules.filter((r) => r.at === at && unscoped(r.selector) === selector);
	return found.length ? Object.assign({}, ...found.map((r) => r.declarations)) : undefined;
}

/**
 * Specificity as a single comparable number (ids, classes, elements), for the
 * selector forms the library uses. Anything inside :where() counts nothing.
 */
export function specificity(selector: string): number {
	let rest = selector;
	for (let start = rest.indexOf(':where('); start !== -1; start = rest.indexOf(':where(')) {
		let depth = 0;
		let end = start + ':where'.length;
		do {
			if (rest[end] === '(') depth++;
			if (rest[end] === ')') depth--;
			end++;
		} while (depth > 0 && end < rest.length);
		rest = rest.slice(0, start) + rest.slice(end);
	}
	const pseudoElements = rest.match(/::[\w-]+(\([^)]*\))?/g) ?? [];
	rest = rest.replace(/::[\w-]+(\([^)]*\))?/g, '');
	const ids = rest.match(/#[\w-]+/g)?.length ?? 0;
	const classes = rest.match(/\.[\w-]+|\[[^\]]*\]|:(?!not\()[\w-]+/g)?.length ?? 0;
	const elements = rest.match(/(^|[\s>+~])[a-z][\w-]*/g)?.length ?? 0;
	return ids * 10000 + classes * 100 + elements + pseudoElements.length;
}
