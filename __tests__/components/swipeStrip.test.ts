/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import { detachComponentStyles, scaledTimeout } from '../helpers/fuzzBudget';
import { render } from '@testing-library/svelte';
import { compile } from 'svelte/compiler';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import ListRowWrapper from '../wrappers/ListRowWrapper.svelte';

/**
 * The strip must stay attached to the row content's edge while the row is
 * dragged past the action width. jsdom does not paint, so the layout rules are
 * asserted on the compiled CSS, and the wiring on the rendered DOM.
 */

const FUZZ_SEED = 20260613;

interface Rule {
	selector: string;
	body: string;
}

const css = compile(listRowSource, { filename: 'ListRow.svelte', css: 'external' }).css?.code ?? '';
const rules: Rule[] = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
	(m) => ({ selector: (m[1] ?? '').replace(/\s+/g, ' ').trim(), body: m[2] ?? '' })
);

/** One entry per selector, so a comma group is checked selector by selector. */
const split = (selector: string) => selector.split(/,(?![^(]*\))/).map((x) => x.trim());

const unscope = (s: string) =>
	s.replace(/:where\(\.svelte-[a-z0-9]+\)/g, '').replace(/\.svelte-[a-z0-9]+/g, '').trim();

const declaration = (body: string, property: string) =>
	new RegExp(`(?:^|;|\\s)${property}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim();

const find = (selector: string) =>
	rules.find((r) => split(r.selector).some((part) => unscope(part) === selector));

describe('swipe strip compiled CSS', () => {
	it('stretches each strip to the distance revealed on its edge with min-width', () => {
		for (const edge of ['leading', 'trailing']) {
			const strip = find(`.swipe-actions[data-swipe-edge='${edge}']`);
			expect(declaration(strip!.body, 'min-width')).toBe(`var(--swipe-reveal-${edge}, 0px)`);
			// A fixed width would pin the strip and reopen the gap.
			expect(declaration(strip!.body, 'width')).toBeUndefined();
		}
		expect(declaration(find('.swipe-actions')!.body, 'width')).toBeUndefined();
	});

	it('pins the strip to the edge it reveals from', () => {
		expect(declaration(find(".swipe-actions[data-swipe-edge='trailing']")!.body, 'inset-inline-end')).toBe('0');
		expect(declaration(find(".swipe-actions[data-swipe-edge='leading']")!.body, 'inset-inline-start')).toBe('0');
	});

	it('slides the content by the same --swipe-x the wrapper carries', () => {
		expect(declaration(find('.swipe-content')!.body, 'transform')).toBe('translateX(var(--swipe-x, 0))');
	});

	it('grows the edge-most action and centres its label', () => {
		const trailing = find(":where(.swipe-actions[data-swipe-edge='trailing'] > :last-child)");
		const leading = find(":where(.swipe-actions[data-swipe-edge='leading'] > :first-child)");
		for (const rule of [trailing, leading]) {
			expect(rule, 'no edge-most action rule').toBeDefined();
			expect(declaration(rule!.body, 'flex')).toBe('1 0 auto');
			expect(declaration(rule!.body, 'display')).toBe('flex');
			expect(declaration(rule!.body, 'align-items')).toBe('center');
			expect(declaration(rule!.body, 'justify-content')).toBe('center');
			expect(declaration(rule!.body, 'text-align')).toBe('center');
		}
	});

	// Callers must be able to restyle their own buttons.
	it('keeps the action rules at zero specificity', () => {
		const parts = rules.flatMap((r) => split(r.selector)).filter((p) => /> :(last|first)-child/.test(p));
		expect(parts).toHaveLength(2);
		for (const p of parts) expect(p.startsWith(':where(')).toBe(true);
	});

	it('only grows the edge-most action, not its neighbours', () => {
		const grows = rules.filter((r) => r.selector.includes('swipe-actions') && declaration(r.body, 'flex'));
		expect(grows).toHaveLength(1);
		for (const r of grows) expect(r.selector).toMatch(/> :(last|first)-child/);
		expect(rules.some((r) => /:nth-child|:not\(:last-child\)/.test(r.selector))).toBe(false);
	});

	it('animates the content and the strip together, but not while dragging', () => {
		const settled = rules.filter((r) => r.selector.includes('[data-swipe-state]') && declaration(r.body, 'transition'));
		const content = settled.find((r) => split(r.selector).some((p) => unscope(p).endsWith('.swipe-content')))!;
		const strip = settled.find((r) => split(r.selector).some((p) => unscope(p).endsWith('.swipe-actions')))!;
		for (const r of [content, strip]) {
			expect(r.selector).toContain(':not([data-swipe-dragging])');
		}
		// Both use the reduced-motion aware token, so they stop together.
		expect(declaration(content.body, 'transition')).toBe('transform var(--transition-fast)');
		const stripTransition = declaration(strip.body, 'transition')!;
		expect(stripTransition).toContain('min-width var(--transition-fast)');
		expect(stripTransition).toContain('clip-path var(--transition-fast)');
		// The strip comes back on screen at once when it opens, with no slide.
		expect(stripTransition).not.toContain('transform');
	});

	it('never animates the content while the pointer is down', () => {
		for (const r of rules.filter((r) => declaration(r.body, 'transition'))) {
			for (const part of split(r.selector)) {
				expect(unscope(part)).toContain(':not([data-swipe-dragging])');
			}
		}
	});
});

describe('swipe strip DOM wiring', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	function layout(widths: { row: number; strip: number }) {
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
			this: HTMLElement
		) {
			let width = 0;
			if (this.classList.contains('swipe-content') || this.classList.contains('swipe-row')) {
				width = widths.row;
			} else if (this.classList.contains('swipe-actions')) {
				width = Math.max(widths.strip, parseFloat(this.style.minWidth || '0') || 0);
			}
			return { width, height: 44, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 44 } as DOMRect;
		});
	}

	function fire(target: Element, type: string, clientX: number) {
		const ev = new Event(type, { bubbles: true, cancelable: true });
		Object.assign(ev, { pointerId: 1, button: 0, clientX, clientY: 10 });
		target.dispatchEvent(ev);
	}

	it('publishes the swipe state on the .swipe-row wrapper the strip lives in', () => {
		layout({ row: 320, strip: 80 });
		const { container } = render(ListRowWrapper, { props: { withSwipeActions: true } });
		const wrapper = container.querySelector('.swipe-row')!;
		expect(wrapper).toHaveAttribute('data-swipe-state', 'closed');
		expect(wrapper.querySelector('.swipe-actions')).not.toBeNull();
		expect(wrapper.querySelector('.swipe-content')).not.toBeNull();
	});

	// REGRESSION: the gap. Past the strip width the wrapper must report the full
	// revealed distance so the strip (min-width: var(--swipe-reveal)) fills it.
	it('reports the full revealed distance when over-dragged, so the strip fills the space', () => {
		layout({ row: 320, strip: 80 });
		const { container } = render(ListRowWrapper, { props: { withSwipeActions: true } });
		const wrapper = container.querySelector<HTMLElement>('.swipe-row')!;
		const content = container.querySelector<HTMLElement>('.swipe-content')!;

		fire(content, 'pointerdown', 300);
		fire(content, 'pointermove', 200);

		const x = parseFloat(wrapper.style.getPropertyValue('--swipe-x'));
		const reveal = parseFloat(wrapper.style.getPropertyValue('--swipe-reveal'));
		expect(Math.abs(x)).toBeGreaterThan(80);
		expect(reveal).toBe(Math.abs(x));
		// The trailing strip reads its own edge's distance; the leading one stays shut.
		expect(wrapper.style.getPropertyValue('--swipe-reveal-trailing')).toBe(`${reveal}px`);
		expect(wrapper.style.getPropertyValue('--swipe-reveal-leading')).toBe('0px');
		expect(wrapper).toHaveAttribute('data-swipe-dragging', 'true');
		// the content reads the same offset
		expect(content.style.getPropertyValue('--swipe-x')).toBe(wrapper.style.getPropertyValue('--swipe-x'));
	});

	it('settles open at exactly the strip width and clears the dragging marker', () => {
		layout({ row: 320, strip: 80 });
		const { container } = render(ListRowWrapper, { props: { withSwipeActions: true } });
		const wrapper = container.querySelector<HTMLElement>('.swipe-row')!;
		const content = container.querySelector('.swipe-content')!;
		fire(content, 'pointerdown', 300);
		fire(content, 'pointermove', 150);
		fire(content, 'pointerup', 150);
		expect(wrapper).toHaveAttribute('data-swipe-state', 'open');
		expect(wrapper.style.getPropertyValue('--swipe-reveal')).toBe('80px');
		expect(wrapper).not.toHaveAttribute('data-swipe-dragging');
	});

	it('mirrors for a leading strip', () => {
		layout({ row: 320, strip: 80 });
		const { container } = render(ListRowWrapper, {
			props: { withSwipeActions: true, swipeEdge: 'leading' }
		});
		const wrapper = container.querySelector<HTMLElement>('.swipe-row')!;
		const content = container.querySelector('.swipe-content')!;
		fire(content, 'pointerdown', 20);
		fire(content, 'pointermove', 250);
		expect(parseFloat(wrapper.style.getPropertyValue('--swipe-x'))).toBeGreaterThan(80);
		expect(wrapper.style.getPropertyValue('--swipe-reveal')).toBe(
			wrapper.style.getPropertyValue('--swipe-x')
		);
	});

	// Each run renders a row and reads its computed direction, which jsdom works
	// out from every stylesheet: slow here, cheap in a browser. No library rule
	// sets the direction (noDirectionRule.test.ts holds that), so the runs leave
	// the component styles out. The action
	// level property in swipeOverdrag covers the geometry at 300 runs.
	it('keeps the strip wide enough for every drag (seed ' + FUZZ_SEED + ')', () => {
		const restoreStyles = detachComponentStyles();
		try {
			fc.assert(
				fc.property(
					fc.integer({ min: 30, max: 200 }),
					fc.integer({ min: 250, max: 800 }),
					fc.integer({ min: 0, max: 2500 }),
					(strip, row, pull) => {
						vi.restoreAllMocks();
						layout({ row, strip });
						const { container, unmount } = render(ListRowWrapper, { props: { withSwipeActions: true } });
						const wrapper = container.querySelector<HTMLElement>('.swipe-row')!;
						const content = container.querySelector('.swipe-content')!;
						fire(content, 'pointerdown', 4000);
						fire(content, 'pointermove', 4000 - pull);
						const travelled = Math.abs(parseFloat(wrapper.style.getPropertyValue('--swipe-x')));
						const reveal = parseFloat(wrapper.style.getPropertyValue('--swipe-reveal'));
						unmount();
						// What the stylesheet lays out: min-width = reveal on a strip of natural width.
						expect(Math.max(strip, reveal)).toBeGreaterThanOrEqual(travelled - 1e-9);
						expect(travelled).toBeLessThanOrEqual(row + 1e-9);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 50 }
			);
		} finally {
			restoreStyles();
		}
	}, scaledTimeout(1300));
});

describe('closed swipe strips and assistive taps', () => {
	const closed = ":not([data-swipe-dragging]):not([data-swipe-state='open']):not([data-swipe-state='fullSwipe'])";

	it('moves a closed strip far off to the left, past any row however wide, whatever the direction or its edge', () => {
		const rule = find(`.swipe-row${closed} .swipe-actions`);
		expect(rule).toBeDefined();
		expect(declaration(rule!.body, 'transform')).toBe('translateX(-100000px)');
		// No rule keyed on the direction or the edge moves it, so a later change of dir cannot strand it.
		expect(rules.filter((r) => declaration(r.body, 'transform') && /swipe-actions/.test(r.selector))).toHaveLength(1);
	});

	it('moves it out only once the closing clip has run', () => {
		const rule = find(`.swipe-row${closed} .swipe-actions`)!;
		expect(declaration(rule.body, 'transition')).toContain('transform 0s linear 0.15s');
		expect(rules.filter((r) => /transform 0s linear 0\.15s/.test(r.body))).toHaveLength(1);
	});

	it('clips the row without making it a scroll container, so focus cannot scroll it sideways', () => {
		const row = find('.swipe-row')!;
		expect(row.body).toMatch(/overflow:\s*hidden;\s*overflow:\s*clip/);
	});
});
