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

async function render(width: number, props: { valueText: (value: number) => string; label?: string }) {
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

describe.each([320, 390])('Stepper value at %ipx', (width) => {
	it('keeps "2 guests" on one line, beside the buttons', async () => {
		await render(width, { valueText: (n: number) => `${n} guests` });
		expect(lines(value())).toBe(1);
		expect(value().textContent).toBe('2 guests');
		// Nothing is cut: the whole text shows.
		expect(value().scrollWidth).toBeLessThanOrEqual(value().clientWidth);
		const buttons = document.querySelector('.fit-stepper .stepper-buttons')!.getBoundingClientRect();
		expect(buttons.right).toBeLessThanOrEqual(width - 16 + 0.5);
	});

	it('cuts a value text too long for the row short on one line, and still reads all of it', async () => {
		const long = (n: number) => `${n} guests, two of them under twelve and one in a high chair`;
		await render(width, { valueText: long });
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
