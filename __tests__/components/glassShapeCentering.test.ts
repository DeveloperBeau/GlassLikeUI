/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { render } from '@testing-library/svelte';
import { compile } from 'svelte/compiler';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import lensCss from '../../src/lib/styles/lens.css?raw';
import GlassLabelWrapper from '../wrappers/GlassLabelWrapper.svelte';
import { GLASS_LONE_LABEL_ELEMENTS, GLASS_SHAPES } from '../../src/lib/constants/shapes';

/**
 * jsdom does not paint, so centring is asserted on the compiled CSS, the same
 * way layering.test.ts does it. The cause being guarded: WebKit resolves
 * `height: 100%` on .glass-content against the aspect-ratio box without
 * removing the padding, so a circle label sat one padding-width below centre,
 * and rect and capsule content was never centred at all.
 */

const FUZZ_SEED = 20260611;

interface Rule {
	selector: string;
	body: string;
}

function parse(css: string): Rule[] {
	const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
	return [...noComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
		selector: (m[1] ?? '').replace(/\s+/g, ' ').trim(),
		body: m[2] ?? ''
	}));
}

const scopedCss = compile(glassSource, { filename: 'Glass.svelte', css: 'external' }).css?.code ?? '';
const scoped = parse(scopedCss);
const lens = parse(lensCss);

/** Strip the svelte hash so scoped and global selectors compare equal. */
const unscope = (selector: string) =>
	selector
		.replace(/:where\(\.svelte-[a-z0-9]+\)/g, '')
		.replace(/\.svelte-[a-z0-9]+/g, '')
		.replace(/\s+/g, ' ')
		.trim();

function declaration(body: string, property: string): string | undefined {
	return new RegExp(`(?:^|;|\\s)${property}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim();
}

const centres = (r: Rule) =>
	declaration(r.body, 'display') === 'flex' &&
	declaration(r.body, 'align-items') === 'center' &&
	declaration(r.body, 'justify-content') === 'center';

const SETS = { 'Glass.svelte': scoped, 'lens.css': lens } as const;

describe.each(Object.entries(SETS))('%s centring rules', (_name, rules) => {
	it.each(['capsule', 'circle'] as const)('centres a %s surface on both axes', (shape) => {
		const rule = rules.find(
			(r) => unscope(r.selector) === `:where(.glass-surface[data-glass-shape='${shape}'])`
				|| unscope(r.selector).split(',').map((s) => s.trim()).includes(`:where(.glass-surface[data-glass-shape='${shape}'])`)
		);
		expect(rule, `no centring rule for ${shape}`).toBeDefined();
		expect(centres(rule!)).toBe(true);
	});

	it.each(['capsule', 'circle'] as const)(
		'lets the %s content size itself instead of a percentage height',
		(shape) => {
			const rule = rules.find((r) =>
				unscope(r.selector).includes(`[data-glass-shape='${shape}']) > .glass-content`)
			);
			expect(rule, `no content rule for ${shape}`).toBeDefined();
			expect(declaration(rule!.body, 'height')).toBe('auto');
			expect(declaration(rule!.body, 'text-align')).toBe('center');
			expect(declaration(rule!.body, 'max-width')).toBe('100%');
		}
	);

	it('keeps the circle content a centring flex box, as it was published', () => {
		const rule = rules.find((r) => {
			const s = unscope(r.selector);
			return s === ":where(.glass-surface[data-glass-shape='circle']) > .glass-content";
		});
		expect(rule).toBeDefined();
		expect(centres(rule!)).toBe(true);
	});

	it('applies the override after the base .glass-content height, so it wins the cascade', () => {
		const baseAt = rules.findIndex((r) => unscope(r.selector) === '.glass-content' && declaration(r.body, 'height') === '100%');
		const overrideAt = rules.findIndex((r) => unscope(r.selector).includes('[data-glass-shape=\'circle\']) > .glass-content'));
		expect(baseAt).toBeGreaterThanOrEqual(0);
		expect(overrideAt).toBeGreaterThan(baseAt);
	});

	it('uses zero-specificity :where() so callers can still override', () => {
		for (const r of rules.filter(centres)) {
			// Every selector in the group starts inside :where( ... ).
			for (const part of unscope(r.selector).split(/,(?![^(]*\))/)) {
				expect(part.trim().startsWith(':where('), `not zero specificity: ${part}`).toBe(true);
			}
		}
	});

	// A rect panel (div, VStack, paragraph) must keep its normal flow.
	it('never applies flex centring to rect content unguarded', () => {
		const flexRules = rules.filter((r) => declaration(r.body, 'display') === 'flex');
		expect(flexRules.length).toBeGreaterThan(0);
		for (const r of flexRules) {
			const s = unscope(r.selector);
			const guarded =
				/data-glass-shape='(capsule|circle)'/.test(s) || (s.includes(':has(') && s.includes(':only-child'));
			expect(guarded, `unguarded flex rule: ${s}`).toBe(true);
		}
	});

	it('does not centre or shrink the unshaped content or surface', () => {
		for (const r of rules) {
			const s = unscope(r.selector);
			if (s === '.glass-surface' || s === '.glass-content') {
				expect(declaration(r.body, 'display')).toBeUndefined();
				expect(declaration(r.body, 'text-align')).toBeUndefined();
				expect(declaration(r.body, 'max-width')).toBeUndefined();
			}
		}
		const base = rules.find((r) => unscope(r.selector) === '.glass-content' && declaration(r.body, 'height'));
		expect(declaration(base!.body, 'height')).toBe('100%');
	});

	it('limits rect centring to a lone text-level child', () => {
		const rule = rules.find((r) => unscope(r.selector).includes(':has(') && centres(r));
		expect(rule, 'no :has() rule').toBeDefined();
		const s = unscope(rule!.selector);
		expect(s).toContain(':only-child');
		expect(s).toContain('> .glass-content >');
		const listed = /:where\(([^()]*)\):only-child/.exec(s)?.[1]?.split(',').map((t) => t.trim());
		expect(listed).toEqual([...GLASS_LONE_LABEL_ELEMENTS]);
	});
});

describe('lens.css and Glass.svelte agree', () => {
	it('declare the same centring rules', () => {
		const pick = (rules: Rule[]) =>
			rules
				.filter((r) => /data-glass-shape|:only-child/.test(unscope(r.selector)))
				.map((r) => `${unscope(r.selector)} => ${r.body.split(';').map((d) => d.replace(/\s+/g, ' ').trim()).filter(Boolean).sort().join('; ')}`)
				.sort();
		expect(pick(scoped).length).toBeGreaterThanOrEqual(5);
		expect(pick(lens)).toEqual(pick(scoped));
	});
});

describe(`lone label element guard (fast-check seed ${FUZZ_SEED})`, () => {
	const listed = (rules: Rule[]) => {
		const rule = rules.find((r) => unscope(r.selector).includes(':has(') && centres(r));
		return new Set(
			/:where\(([^()]*)\):only-child/.exec(unscope(rule!.selector))?.[1]?.split(',').map((t) => t.trim()) ?? []
		);
	};
	const BLOCK = ['div', 'p', 'section', 'article', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'form', 'table', 'nav', 'main', 'pre', 'button', 'a', 'input'];

	it.each(Object.entries(SETS))('%s accepts every label element and rejects every other', (_n, rules) => {
		const accepted = listed(rules);
		fc.assert(
			fc.property(fc.constantFrom(...GLASS_LONE_LABEL_ELEMENTS), (tag) => {
				expect(accepted.has(tag)).toBe(true);
			}),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
		fc.assert(
			fc.property(fc.constantFrom(...BLOCK), (tag) => {
				expect(accepted.has(tag)).toBe(false);
			}),
			{ seed: FUZZ_SEED, numRuns: 100 }
		);
	});

	it('keeps the exported list free of block-level tags', () => {
		for (const tag of BLOCK) expect(GLASS_LONE_LABEL_ELEMENTS as readonly string[]).not.toContain(tag);
	});
});

describe('label markup per shape', () => {
	it.each(GLASS_SHAPES)('renders the %s label inside the content wrapper', (shape) => {
		const { container } = render(GlassLabelWrapper, { props: { shape } });
		const surface = container.querySelector('.glass-surface');
		expect(surface?.getAttribute('data-glass-shape')).toBe(shape);
		const label = container.querySelector('.shape-label');
		expect(label?.textContent).toBe('Label');
		expect(label?.parentElement).toHaveClass('glass-content');
		expect(label?.parentElement?.parentElement).toBe(surface);
	});

	it('keeps text-only content inside the wrapper too', () => {
		const { container } = render(GlassLabelWrapper, { props: { shape: 'rect', child: 'text' } });
		expect(container.querySelector('.glass-content')?.textContent?.trim()).toBe('Label');
	});

	// Rendered DOM against the library's own selector: a lone span is a label,
	// a div or a pair of children is a panel.
	it.each([
		['span', true],
		['div', false],
		['two', false],
		['text', false]
	] as const)('a rect holding %s: lone-label guard matches = %s', (child, expected) => {
		const { container } = render(GlassLabelWrapper, { props: { shape: 'rect', child } });
		const surface = container.querySelector('.glass-surface')!;
		const guard = `:has(> .glass-content > :where(${GLASS_LONE_LABEL_ELEMENTS.join(', ')}):only-child)`;
		expect(surface.matches(guard)).toBe(expected);
	});
});
