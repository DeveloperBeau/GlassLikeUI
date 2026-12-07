import { describe, it, expect, afterEach } from 'vitest';
import { page } from 'vitest/browser';
import { mount, unmount, flushSync } from 'svelte';
import StepperFitHarness from './StepperFitHarness.svelte';

/**
 * The Stepper's value on a phone: "2 guests" wrapped onto two lines at 390px.
 * It stays on one line at 320 and 390, and a value text too long for the row
 * is cut short with an ellipsis, while assistive technology still reads all of
 * it through aria-valuetext.
 */

let app: ReturnType<typeof mount> | null = null;

async function render(width: number, props: { valueText: (value: number) => string; label?: string; fill?: boolean; dir?: 'ltr' | 'rtl' }) {
	await page.viewport(width, 844);
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(StepperFitHarness, { target, props });
	flushSync();
	await document.fonts.ready;
}

afterEach(async () => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	await page.viewport(390, 844);
});

/** How many lines of text an element draws. */
function lines(element: Element): number {
	const range = document.createRange();
	range.selectNodeContents(element);
	const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
	return tops.size;
}

const value = () => document.querySelector<HTMLElement>('.fit-stepper .stepper-value')!;

const LONG = (n: number) => `${n} guests, two of them under twelve and one in a high chair`;

/** The stepper and its buttons lie inside the row's 16px margins, and the page does not scroll sideways. */
function fitsRow(width: number) {
	const stepper = document.querySelector('.fit-stepper')!.getBoundingClientRect();
	const buttons = document.querySelector('.fit-stepper .stepper-buttons')!.getBoundingClientRect();
	for (const box of [stepper, buttons]) {
		expect(box.left).toBeGreaterThanOrEqual(16 - 0.5);
		expect(box.right).toBeLessThanOrEqual(width - 16 + 0.5);
	}
	expect(document.scrollingElement!.scrollWidth).toBeLessThanOrEqual(width);
}

describe.each([
	[320, 'ltr'],
	[390, 'ltr'],
	[320, 'rtl'],
	[390, 'rtl']
] as const)('Stepper as wide as its content, at %ipx, %s', (width, dir) => {
	it('keeps "2 guests" whole on one line, inside the row', async () => {
		await render(width, { valueText: (n: number) => `${n} guests`, dir });
		expect(lines(value())).toBe(1);
		expect(value().scrollWidth).toBeLessThanOrEqual(value().clientWidth);
		fitsRow(width);
	});

	it('never grows past the row for a long value text: it is cut short on one line', async () => {
		await render(width, { valueText: LONG, dir });
		expect(lines(value())).toBe(1);
		expect(getComputedStyle(value()).textOverflow).toBe('ellipsis');
		expect(value().scrollWidth).toBeGreaterThan(value().clientWidth);
		expect(value().getAttribute('aria-valuetext')).toBe(LONG(2));
		fitsRow(width);
		// The label keeps at least its longest word.
		expect(document.querySelector('.fit-stepper .stepper-label')!.getBoundingClientRect().width).toBeGreaterThan(30);
	});
});

describe.each([320, 390])('Stepper stretched across the row, at %ipx', (width) => {
	it('keeps "2 guests" on one line, beside the buttons', async () => {
		await render(width, { valueText: (n: number) => `${n} guests`, fill: true });
		expect(lines(value())).toBe(1);
		expect(value().textContent).toBe('2 guests');
		// Nothing is cut: the whole text shows.
		expect(value().scrollWidth).toBeLessThanOrEqual(value().clientWidth);
		const buttons = document.querySelector('.fit-stepper .stepper-buttons')!.getBoundingClientRect();
		expect(buttons.right).toBeLessThanOrEqual(width - 16 + 0.5);
	});

	it('cuts a value text too long for the row short on one line, and still reads all of it', async () => {
		const long = (n: number) => `${n} guests, two of them under twelve and one in a high chair`;
		await render(width, { valueText: long, fill: true });
		expect(lines(value())).toBe(1);
		expect(getComputedStyle(value()).textOverflow).toBe('ellipsis');
		expect(value().scrollWidth).toBeGreaterThan(value().clientWidth);
		expect(value().getAttribute('aria-valuetext')).toBe(long(2));
		// The row still fits the screen, buttons included.
		const buttons = document.querySelector('.fit-stepper .stepper-buttons')!.getBoundingClientRect();
		expect(buttons.right).toBeLessThanOrEqual(width - 16 + 0.5);
		expect(document.scrollingElement!.scrollWidth).toBeLessThanOrEqual(width);
	});
});
