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
 * are moved onto the page that holds it. `holdMs` keeps the finger down at
 * the last point that long before it lifts, so a test that does not await
 * the command can read the page mid-drag.
 */
export const touchDrag: BrowserCommand<[points: TouchPoint[], stepMs?: number, holdMs?: number]> = async (
	context,
	points,
	stepMs = 16,
	holdMs = 0
) => {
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
		if (holdMs > 0) await new Promise((resolve) => setTimeout(resolve, holdMs));
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	} finally {
		await cdp.detach();
	}
};


/** One node of Chromium's accessibility tree, as the DevTools protocol reports it. */
export interface AxNode {
	role: string;
	name: string;
	ignored: boolean;
	ignoredReasons: string[];
	/** The accessible description, or '' for none. */
	description: string;
	/** The placeholder Chromium exposes after the name, or '' for none. */
	placeholder: string;
	/** Whether a disclosure is open, or undefined for a node that has no such state. */
	expanded?: boolean | undefined;
}

/**
 * The full accessibility tree of the test frame, from Chromium's own
 * accessibility code through the DevTools protocol, with each node's role,
 * name, description, placeholder and whether Chromium ignores it. Chromium
 * only.
 */
export const chromiumAxTree: BrowserCommand<[]> = async (context) => {
	const page = (context as unknown as { page: import('playwright').Page }).page;
	const frame = await (context as unknown as { frame: () => Promise<import('playwright').Frame> }).frame();
	const cdp = await page.context().newCDPSession(page);
	try {
		await cdp.send('Accessibility.enable');
		const { frameTree } = await cdp.send('Page.getFrameTree');
		const url = frame.url();
		type Tree = { frame: { id: string; url: string }; childFrames?: Tree[] };
		const find = (tree: Tree): string | undefined =>
			tree.frame.url === url ? tree.frame.id : tree.childFrames?.map(find).find(Boolean);
		const frameId = find(frameTree as Tree);
		const { nodes } = await cdp.send('Accessibility.getFullAXTree', frameId ? { frameId } : {});
		return nodes.map(
			(n): AxNode => ({
				role: String(n.role?.value ?? ''),
				name: String(n.name?.value ?? ''),
				ignored: n.ignored,
				ignoredReasons: (n.ignoredReasons ?? []).map((r) => r.name),
				description: String(n.description?.value ?? ''),
				placeholder: String(
					n.name?.sources?.find((source) => source.attribute === 'placeholder' || source.attribute === 'aria-placeholder')
						?.attributeValue?.value ?? ''
				),
				expanded: n.properties?.find((property) => property.name === 'expanded')?.value.value as boolean | undefined
			})
		);
	} finally {
		await cdp.detach();
	}
};

/**
 * Playwright's ARIA snapshot of the element matching `selector` in the test
 * frame: the roles and names it exposes, worked out from the engine's own
 * layout and computed styles. It runs in every engine, WebKit and Firefox
 * included, which give no access to their native accessibility tree here.
 */
export const ariaSnapshot: BrowserCommand<[selector: string]> = async (context, selector) => {
	const frame = await (context as unknown as { frame: () => Promise<import('playwright').Frame> }).frame();
	return frame.locator(selector).ariaSnapshot();
};

declare module 'vitest/browser' {
	interface BrowserCommands {
		touchDrag: (points: TouchPoint[], stepMs?: number, holdMs?: number) => Promise<void>;
		chromiumAxTree: () => Promise<AxNode[]>;
		ariaSnapshot: (selector: string) => Promise<string>;
		mouse: (steps: MouseStep[]) => Promise<void>;
		forcedColors: (value: 'active' | 'none') => Promise<void>;
	}
}

/** One step of `mouse`: a move to a point, a press, a release, or a wait in ms. */
export type MouseStep = ['move', number, number] | ['down'] | ['up'] | ['wait', number];

/**
 * Real mouse input through Playwright, in any engine, with points in the test
 * frame's coordinates. Unlike synthetic events, the browser decides hit
 * testing, pointerleave and whether a release makes a click, which a press
 * dragged off a button needs.
 */
export const mouse: BrowserCommand<[steps: MouseStep[]]> = async (context, steps) => {
	if (context.provider.name !== 'playwright') throw new Error('mouse needs the playwright provider');
	const page = (context as unknown as { page: import('playwright').Page }).page;
	const frame = await (context as unknown as { frame: () => Promise<import('playwright').Frame> }).frame();
	const box = (await (await frame.frameElement()).boundingBox())!;
	for (const step of steps) {
		if (step[0] === 'move') await page.mouse.move(box.x + step[1], box.y + step[2]);
		else if (step[0] === 'down') await page.mouse.down();
		else if (step[0] === 'up') await page.mouse.up();
		else await new Promise((resolve) => setTimeout(resolve, step[1]));
	}
};

/**
 * Turns Windows forced colours on or off for the test page. Playwright
 * emulates it in Chromium and Firefox; a test reads matchMedia to see whether
 * the engine took it.
 */
export const forcedColors: BrowserCommand<[value: 'active' | 'none']> = async (context, value) => {
	if (context.provider.name !== 'playwright') throw new Error('forcedColors needs the playwright provider');
	const page = (context as unknown as { page: import('playwright').Page }).page;
	await page.emulateMedia({ forcedColors: value });
};
