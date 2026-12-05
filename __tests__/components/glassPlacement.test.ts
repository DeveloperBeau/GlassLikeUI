/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { parse } from 'svelte/compiler';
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

/** The index just past the parenthesis that closes the one at `open`. */
function closeParen(text: string, open: number): number {
	let depth = 0;
	for (let i = open; i < text.length; i++) {
		if (text[i] === '(') depth++;
		if (text[i] === ')' && --depth === 0) return i + 1;
	}
	return text.length;
}

/**
 * The selector's last compound, the element the rule styles. Combinators
 * inside parentheses, as in `:has(> .x)`, do not split it.
 */
function subject(selector: string): string {
	let start = 0;
	for (let i = 0; i < selector.length; i++) {
		if (selector[i] === '(') {
			i = closeParen(selector, i) - 1;
		} else if (/[\s>+~]/.test(selector[i]!)) {
			start = i + 1;
		}
	}
	return selector.slice(start);
}

/** A compound without its `:has()` and `:not()` arguments, which name other elements or exclude this one. */
function ownSelectors(compound: string): string {
	let rest = compound;
	for (let at = rest.search(/:(has|not)\(/); at !== -1; at = rest.search(/:(has|not)\(/)) {
		rest = rest.slice(0, at) + rest.slice(closeParen(rest, rest.indexOf('(', at)));
	}
	return rest;
}

/** Whether a rule styles an element with this class itself, not a pseudo-element or another element. */
function styles(rule: CssRule, className: string): boolean {
	if (rule.at?.startsWith('@keyframes')) return false;
	const target = subject(rule.selector);
	return !target.includes('::') && new RegExp(`\\.${className}(?![\\w-])`).test(ownSelectors(target));
}

/** Rules that set `position` on the surface element itself, at any media query. */
function surfacePositionRules(rules: CssRule[]): CssRule[] {
	return rules.filter((r) => r.declarations.position !== undefined && styles(r, 'glass-surface'));
}

const SURFACE_RULES = { 'Glass.svelte': surfacePositionRules(glassRules), 'lens.css': surfacePositionRules(lensRules) };

type Part = { type: string; data?: string; expression?: unknown };

/** Every string literal in an expression, such as both arms of a ternary. */
function stringLiterals(node: unknown, out: string[] = []): string[] {
	if (!node || typeof node !== 'object') return out;
	const n = node as { type?: string; value?: unknown };
	if (n.type === 'Literal' && typeof n.value === 'string') out.push(n.value);
	for (const [key, value] of Object.entries(node)) {
		if (key !== 'loc' && key !== 'metadata') stringLiterals(value, out);
	}
	return out;
}

/**
 * The whole class names in a `class` attribute value. A name joined to an
 * interpolation, as `list-{style}`, is only partly known and is left out.
 */
function classNames(value: true | Part | Part[]): string[] {
	if (value === true) return [];
	const parts = Array.isArray(value) ? value : [value];
	const names: string[] = [];
	parts.forEach((part, i) => {
		if (part.type === 'ExpressionTag') {
			for (const literal of stringLiterals(part.expression)) names.push(...literal.split(/\s+/));
			return;
		}
		const tokens = (part.data ?? '').split(/(\s+)/);
		if (i > 0 && !/^\s/.test(part.data ?? '')) tokens.shift();
		if (i < parts.length - 1 && !/\s$/.test(part.data ?? '')) tokens.pop();
		names.push(...tokens);
	});
	return names.filter((t) => /^[a-z][\w-]*$/i.test(t));
}

/** The classes a component passes to `<Glass class=...>`, read from the parsed template. */
function classesPassedToGlass(source: string): string[] {
	const found = new Set<string>();
	const visit = (node: unknown): void => {
		if (!node || typeof node !== 'object') return;
		const n = node as { type?: string; name?: string; attributes?: { type: string; name: string; value: true | Part | Part[] }[] };
		if (n.type === 'Component' && n.name === 'Glass') {
			for (const a of n.attributes ?? []) {
				if (a.type === 'Attribute' && a.name === 'class') classNames(a.value).forEach((c) => found.add(c));
			}
		}
		for (const [key, value] of Object.entries(node)) {
			if (key !== 'loc' && key !== 'metadata' && key !== 'instance' && key !== 'module' && key !== 'css') visit(value);
		}
	};
	visit(parse(source, { modern: true }).fragment);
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
			if (position !== undefined && classes.some((c) => styles(rule, c))) {
				placements.push({ file, selector: rule.selector, position });
			}
		}
	}
	return placements;
}

describe('test helpers', () => {
	it('reads every class a component passes to Glass, whatever comes before it', () => {
		const source = `<script>import Glass from './Glass.svelte';</script>
<Glass onclick={() => go()} class={on ? 'one two' : 'three'}>a</Glass>
<div><Glass class="four list-{style} {extra} five">b</Glass></div>
<Glass class={\`six-\${x}\`}>c</Glass>`;
		expect(classesPassedToGlass(source).sort()).toEqual(['five', 'four', 'one', 'three', 'two']);
	});

	it('finds the styled element past combinators inside :has() and :where()', () => {
		expect(subject('.a :where(.b > .c):has(> .d .e)')).toBe(':where(.b > .c):has(> .d .e)');
		expect(styles({ at: null, selector: '.a:has(> .glass-surface)', declarations: {} }, 'glass-surface')).toBe(false);
		expect(styles({ at: null, selector: '.x :where(.glass-surface)', declarations: {} }, 'glass-surface')).toBe(true);
		expect(styles({ at: '@media (max-width: 1px)', selector: '.glass-surface', declarations: {} }, 'glass-surface')).toBe(true);
		expect(styles({ at: null, selector: '.glass-surface::before', declarations: {} }, 'glass-surface')).toBe(false);
	});
});

describe('Glass surface position', () => {
	it.each(Object.entries(SURFACE_RULES))('%s still makes the surface a positioned box', (_name, rules) => {
		expect(rules.map((r) => r.declarations.position)).toEqual(['relative']);
	});

	it.each(Object.entries(SURFACE_RULES))(
		'%s sets position with zero specificity, so a class passed to Glass can place it',
		(_name, rules) => {
			expect(rules.map((r) => [unscoped(r.selector), specificity(r.selector)])).toEqual([[':where(.glass-surface)', 0]]);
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
			bottom: 'calc(var(--spacing-md) + env(safe-area-inset-bottom, 0px))',
			left: '50%',
			transform: 'translateX(-50%)'
		});
	});
});
