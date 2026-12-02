/// <reference types="vite/client" />
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { compile } from 'svelte/compiler';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import SheetButtonsWrapper from '../wrappers/SheetButtonsWrapper.svelte';

/**
 * Where the close button sits in the header. It leads by default, as on iOS 26
 * sheets, and closePlacement="trailing" keeps the pre-1.9 placement. The DOM
 * order follows the placement, so Tab reaches the button where it is drawn.
 * Grid columns are logical, so in RTL the leading side is the right.
 */

afterEach(() => {
	document.body.innerHTML = '';
});

type Placement = 'leading' | 'trailing';

const header = (c: HTMLElement) => c.querySelector<HTMLElement>('.sheet-header')!;
const parts = (c: HTMLElement) =>
	[...header(c).children].map((el) =>
		el.classList.contains('sheet-close-btn')
			? 'close'
			: el.classList.contains('sheet-title')
				? 'title'
				: el.classList.contains('sheet-spacer')
					? 'spacer'
					: el.tagName
	);
// jsdom keeps the grid-column shorthand as written and leaves the longhands unset.
const column = (c: HTMLElement, selector: string) =>
	getComputedStyle(header(c).querySelector(selector)!).gridColumn;

function open(closePlacement?: Placement, target?: HTMLElement) {
	return render(SheetWrapper, {
		...(target ? { target } : {}),
		props: { isOpen: true, title: 'Options', ...(closePlacement ? { closePlacement } : {}) }
	});
}

describe('Sheet close placement', () => {
	describe('default', () => {
		it('leads: the close button comes first, then the title, then the spacer', () => {
			const { container } = open();
			expect(parts(container)).toEqual(['close', 'title', 'spacer']);
			expect(header(container).dataset.closePlacement).toBe('leading');
		});

		it('draws the close button in the first column and the spacer in the last', () => {
			const { container } = open();
			expect(column(container, '.sheet-close-btn')).toBe('1');
			expect(column(container, '.sheet-title')).toBe('2');
			expect(column(container, '.sheet-spacer')).toBe('3');
		});
	});

	describe("closePlacement='leading'", () => {
		it('puts the close button first in the DOM, so it is first in Tab order', () => {
			const { container } = open('leading');
			expect(parts(container)).toEqual(['close', 'title', 'spacer']);
			const focusable = header(container).querySelectorAll('button, [tabindex]');
			expect(focusable[0]).toBe(screen.getByRole('button', { name: 'Close' }));
		});

		it('places the close button in column 1 and the spacer in column 3', () => {
			const { container } = open('leading');
			expect(column(container, '.sheet-close-btn')).toBe('1');
			expect(column(container, '.sheet-spacer')).toBe('3');
		});
	});

	describe("closePlacement='trailing'", () => {
		it('keeps the pre-1.9 order: spacer, title, close button', () => {
			const { container } = open('trailing');
			expect(parts(container)).toEqual(['spacer', 'title', 'close']);
			expect(header(container).dataset.closePlacement).toBe('trailing');
		});

		it('places the spacer in column 1 and the close button in column 3', () => {
			const { container } = open('trailing');
			expect(column(container, '.sheet-spacer')).toBe('1');
			expect(column(container, '.sheet-title')).toBe('2');
			expect(column(container, '.sheet-close-btn')).toBe('3');
		});
	});

	describe('title', () => {
		it.each<Placement>(['leading', 'trailing'])(
			'stays in the middle column between equal side columns (%s)',
			(placement) => {
				const { container } = open(placement);
				const style = getComputedStyle(header(container));
				expect(style.display).toBe('grid');
				const tracks = style.gridTemplateColumns.match(/^(\S+) minmax\(0(px)?, 1fr\) (\S+)$/);
				expect(tracks).not.toBeNull();
				expect(tracks![1]).toBe(tracks![3]);
				expect(column(container, '.sheet-title')).toBe('2');
				expect(getComputedStyle(header(container).querySelector('.sheet-title')!).textAlign).toBe('center');
			}
		);

		it.each<Placement>(['leading', 'trailing'])(
			'keeps its id, so the dialog stays labelled by it (%s)',
			(placement) => {
				const { container } = open(placement);
				const title = header(container).querySelector('.sheet-title')!;
				expect(title.id).not.toBe('');
				expect(container.querySelector('[role="dialog"]')!.getAttribute('aria-labelledby')).toBe(title.id);
			}
		);
	});

	describe('mirroring', () => {
		// The side columns are 36px and the button 32px. The trailing button sits
		// at the start of its column, 4px in from the end padding; the leading one
		// sits at the end of its column, 4px in from the start padding. The
		// alignment is logical, so RTL mirrors both.
		const justify = (c: HTMLElement) =>
			getComputedStyle(header(c).querySelector('.sheet-close-btn')!).justifySelf;

		it('aligns the trailing close button to the start of its column, as before 1.9.1', () => {
			const { container } = open('trailing');
			expect(justify(container)).toBe('start');
		});

		it('aligns the leading close button to the end of its column, the mirror of trailing', () => {
			const { container } = open('leading');
			expect(justify(container)).toBe('end');
		});

		it('sizes the button narrower than its column, so the alignment shows as a 4px inset', () => {
			const { container } = open('leading');
			const tracks = getComputedStyle(header(container)).gridTemplateColumns.split(' ');
			const button = getComputedStyle(header(container).querySelector('.sheet-close-btn')!);
			expect(parseFloat(tracks[0]!) - parseFloat(button.width)).toBe(4);
		});
	});

	describe('right to left', () => {
		it.each<Placement>(['leading', 'trailing'])(
			'keeps the same DOM order and logical columns under dir="rtl" (%s)',
			(placement) => {
				const host = document.createElement('div');
				host.setAttribute('dir', 'rtl');
				document.body.append(host);
				const { container } = open(placement, host);
				const expected = placement === 'leading' ? ['close', 'title', 'spacer'] : ['spacer', 'title', 'close'];
				expect(parts(container)).toEqual(expected);
				// Grid line 1 is the inline start: the right edge in RTL.
				expect(column(container, '.sheet-close-btn')).toBe(placement === 'leading' ? '1' : '3');
			}
		);

		it('uses no physical left or right placement in the header, so RTL mirrors it', () => {
			const css = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
			const headerRules = [...css.matchAll(/([^{}]*)\{([^}]*)\}/g)].filter(([, selector]) =>
				/sheet-(header|title|spacer|close-btn)/.test(selector!)
			);
			expect(headerRules.length).toBeGreaterThan(0);
			for (const [, , body] of headerRules) {
				expect(body).not.toMatch(/(^|[;\s])(left|right|float|direction)\s*:/);
				expect(body).not.toMatch(/-(left|right)\s*:/);
				expect(body).not.toMatch(/:\s*(left|right)\b/);
			}
		});
	});

	describe('focus', () => {
		it.each<Placement>(['leading', 'trailing'])(
			'still moves focus to the sheet itself on open, not to the close button (%s)',
			(placement) => {
				const { container } = open(placement);
				expect(document.activeElement).toBe(container.querySelector('.sheet-container'));
			}
		);

		it('makes the close button the first stop in the whole sheet by default', () => {
			render(SheetButtonsWrapper, { props: { count: 2 } });
			const buttons = [...document.querySelectorAll<HTMLElement>('.sheet-container button')];
			expect(buttons[0]).toHaveClass('sheet-close-btn');
		});
	});
});
