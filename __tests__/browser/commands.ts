import type { BrowserCommand } from 'vitest/node';

/** A point in the test page's own CSS pixels. */
export interface TouchPoint {
	x: number;
	y: number;
}

/**
 * Drags one finger through `points` with real touch input, through Chromium's
 * DevTools protocol. Unlike a synthetic event, the browser runs its own touch
 * handling: touch-action, scrolling, and the pointercancel it sends when it
 * takes a touch over for a pan. Chromium only: Playwright drives no touch
 * moves in Firefox or WebKit. Points are in the test frame's coordinates and
 * are moved onto the page that holds it.
 */
export const touchDrag: BrowserCommand<[points: TouchPoint[], stepMs?: number]> = async (context, points, stepMs = 16) => {
	if (context.provider.name !== 'playwright') throw new Error('touchDrag needs the playwright provider');
	const page = (context as unknown as { page: import('playwright').Page }).page;
	const frame = await (context as unknown as { frame: () => Promise<import('playwright').Frame> }).frame();
	const box = (await (await frame.frameElement()).boundingBox())!;
	const scale = await frame.evaluate(() => window.innerWidth).then((width) => box.width / width);
	const cdp = await page.context().newCDPSession(page);
	try {
		await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
		const at = (p: TouchPoint) => [{ x: box.x + p.x * scale, y: box.y + p.y * scale, id: 1 }];
		const [first, ...rest] = points;
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(first!) });
		for (const p of rest) {
			await new Promise((resolve) => setTimeout(resolve, stepMs));
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) });
		}
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	} finally {
		await cdp.detach();
	}
};

declare module 'vitest/browser' {
	interface BrowserCommands {
		touchDrag: (points: TouchPoint[], stepMs?: number) => Promise<void>;
	}
}
