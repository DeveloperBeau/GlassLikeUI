/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import lensCss from '../../src/lib/styles/lens.css?raw';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { parseRules, type CssRule } from '../helpers/cssCascade';

/**
 * A component places a Glass surface by passing it a class, such as TabView's
 * `.tab-bar-container { position: fixed }`. Glass's own `position: relative`
 * compiled to `.glass-surface.svelte-x` (two classes) and beat that one class
 * rule, so the default tab bar scrolled away with the page. jsdom does not
 * paint, so the cascade is asserted on the compiled CSS.
 */

const SOURCES: Record<string, string> = import.meta.glob('/src/lib/components/**/*.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});

const glassRules = componentRules(glassSource);
const lensRules = parseRules(lensCss);

/** The selector's last compound, the element the rule styles. */
const subject = (selector: string) => selector.trim().split(/\s*[\s>+~]\s*/).at(-1) ?? '';

/** Rules that set `position` on the surface element itself, not a pseudo-element or a child. */
function surfacePositionRules(rules: CssRule[]): CssRule[] {
	return rules.filter(
		(r) =>
			r.at === null &&
			r.declarations.position !== undefined &&
			subject(r.selector).includes('.glass-surface') &&
			!subject(r.selector).includes('::')
	);
}

const SURFACE_RULES = { 'Glass.svelte': surfacePositionRules(glassRules), 'lens.css': surfacePositionRules(lensRules) };

/** The plain classes a component passes to `<Glass class=...>`, without interpolated parts. */
function classesPassedToGlass(source: string): string[] {
	const found = new Set<string>();
	for (const tag of source.matchAll(/<Glass\b[^>]*?\bclass=(\{[^}]*\}|"[^"]*")/g)) {
		const value = tag[1]!;
		const literals = value.startsWith('{') ? [...value.matchAll(/'([^']*)'/g)].map((m) => m[1]!) : [value.slice(1, -1)];
		for (const literal of literals) {
			for (const token of literal.split(/\s+/)) {
				if (/^[a-z][\w-]*$/.test(token)) found.add(token);
			}
		}
	}
	return [...found];
}

/** Every consumer rule that sets `position` on an element carrying a class it passes to Glass. */
function consumerPlacements(): { file: string; selector: string; position: string }[] {
	const placements: { file: string; selector: string; position: string }[] = [];
	for (const [file, source] of Object.entries(SOURCES)) {
		if (file.endsWith('/Glass.svelte')) continue;
		const classes = classesPassedToGlass(source);
		if (!classes.length) continue;
		for (const rule of componentRules(source)) {
			const position = rule.declarations.position;
			if (rule.at !== null || position === undefined) continue;
			const target = subject(rule.selector);
			if (target.includes('::')) continue;
			if (classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(target))) {
				placements.push({ file, selector: rule.selector, position });
			}
		}
	}
	return placements;
}

describe('Glass surface position', () => {
	it.each(Object.entries(SURFACE_RULES))('%s still makes the surface a positioned box', (_name, rules) => {
		expect(rules.map((r) => r.declarations.position)).toContain('relative');
	});

	it.each(Object.entries(SURFACE_RULES))(
		'%s sets position with zero specificity, so a class passed to Glass can place it',
		(_name, rules) => {
			expect(rules.length).toBeGreaterThan(0);
			for (const rule of rules) expect([unscoped(rule.selector), specificity(rule.selector)]).toEqual([unscoped(rule.selector), 0]);
		}
	);
});

describe('components that place a Glass surface with a class', () => {
	const placements = consumerPlacements();

	it('finds the TabView bar rule, so the audit below is not empty', () => {
		expect(placements).toContainEqual({
			file: '/src/lib/components/interactive/TabView.svelte',
			selector: '.tab-bar-container',
			position: 'fixed'
		});
	});

	it.each(placements.map((p) => [`${p.file} ${unscoped(p.selector)}`, p] as const))('%s beats every Glass position rule', (_label, p) => {
		const strongest = Math.max(
			...[...SURFACE_RULES['Glass.svelte'], ...SURFACE_RULES['lens.css']].map((r) => specificity(r.selector))
		);
		expect(specificity(p.selector)).toBeGreaterThan(strongest);
	});

	it('leaves the default TabView bar fixed to the viewport, centred at the bottom', () => {
		const bar = componentRules(tabViewSource).find((r) => r.at === null && r.selector === '.tab-bar-container');
		expect(bar?.declarations).toMatchObject({
			position: 'fixed',
			bottom: 'var(--spacing-md)',
			left: '50%',
			transform: 'translateX(-50%)'
		});
	});
});
