import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import { sheetYForFraction, DEFAULT_DETENT_FRACTIONS, type SheetDetentName } from '../../src/lib/actions/dragSnapMath';

/**
 * The sheet is a full viewport tall and pushed down to its detent, so the same
 * distance of it is below the screen. The content gives that much up, or its
 * end could never be scrolled into view.
 */

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const sheet = (container: HTMLElement) =>
	container.querySelector('.sheet-container') as HTMLElement;
const hidden = (container: HTMLElement) =>
	sheet(container).style.getPropertyValue('--sheet-hidden-height');

function pointer(target: Element, type: string, clientY: number) {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(event, { pointerId: 1, button: 0, clientX: 0, clientY });
	target.dispatchEvent(event);
}

describe('the height of the sheet below the screen', () => {
	it.each(Object.keys(DEFAULT_DETENT_FRACTIONS) as SheetDetentName[])(
		'matches the %s detent',
		async (name) => {
			const { container } = render(SheetWrapper, { props: { isOpen: true, detents: [name] } });
			await tick();
			expect(hidden(container)).toBe(sheetYForFraction(DEFAULT_DETENT_FRACTIONS[name]));
		}
	);

	it('follows a drag once it snaps, and holds still while the finger moves', async () => {
		vi.stubGlobal('innerHeight', 1000);
		// Slow enough that the release is not read as a flick.
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000));
		const { container } = render(SheetWrapper, {
			props: { isOpen: true, detents: ['medium', 'large'] }
		});
		await tick();
		const handle = container.querySelector('.sheet-handle-container')!;

		pointer(handle, 'pointerdown', 500);
		pointer(handle, 'pointermove', 150);
		await tick();
		expect(hidden(container)).toBe(sheetYForFraction(0.5));

		pointer(handle, 'pointerup', 150);
		await tick();
		expect(hidden(container)).toBe(sheetYForFraction(0.9));
	});
});
