/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { commands } from 'vitest/browser';

/**
 * A test must not inherit the pointer an earlier test left behind. Before
 * setup.ts parked it, a userEvent click in forms.browser.ts left the pointer
 * where toneSurfaces.browser.ts later drew the action sheet's destructive
 * button, whose hover fill took its white label from 4.77:1 to 4.07:1 over a
 * mid grey page, but only when the two files ran in the same page in that
 * order.
 */

let target: HTMLButtonElement | null = null;

afterEach(() => {
	target?.remove();
	target = null;
});

/** A button over the whole frame, which any pointer on the page is over. */
async function fullFrameButton(): Promise<HTMLButtonElement> {
	target = document.createElement('button');
	target.type = 'button';
	target.style.cssText = 'position: fixed; inset: 0; margin: 0;';
	document.body.append(target);
	// Two frames, for an engine that updates hover on its next frame.
	for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
	return target;
}

describe('the real pointer between tests', { shuffle: false }, () => {
	it('is left in the middle of the frame by a test that moves it there', async () => {
		const button = await fullFrameButton();
		await commands.mouse([['move', innerWidth / 2, innerHeight / 2]]);
		expect(button.matches(':hover')).toBe(true);
	});

	// Depends on the test above running first in the same page, which is the
	// order this file runs in. Run on its own (for example with -t), it passes
	// even without setup.ts, because nothing has moved the pointer yet.
	it('is off the page when the next test starts, so nothing it draws is hovered', async () => {
		expect((await fullFrameButton()).matches(':hover')).toBe(false);
	});
});
