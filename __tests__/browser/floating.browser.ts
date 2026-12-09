import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import FloatingHarness from './FloatingHarness.svelte';

let app: ReturnType<typeof mount> | null = null;

function render(props: { cardTop?: number; extraItems?: number } = {}) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(FloatingHarness, { target, props });
	flushSync();
	return target;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	window.scrollTo(0, 0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `check` holds, or gives up after `timeout` ms. Slow CI engines finish motion late. */
async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(50);
}

/** Waits for every animation on the element to finish. */
async function settled(el: Element): Promise<void> {
	await Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
}

/** Whether the point is painted by `el` or one of its descendants. */
function paints(el: Element, x: number, y: number): boolean {
	const hit = document.elementFromPoint(x, y);
	return hit !== null && el.contains(hit);
}

async function openMenu() {
	document.querySelector<HTMLButtonElement>('.glass-menu-trigger')!.click();
	await tick();
	await until(() => document.querySelector<HTMLElement>('.glass-menu-panel')?.dataset.floating === 'true');
	const panel = document.querySelector<HTMLElement>('.glass-menu-panel')!;
	// The grow from the button runs 400ms.
	await settled(panel);
	return panel;
}

describe('Menu in a real browser', () => {
	it('floats in place, over and past a clipping glass card', async () => {
		render();
		const panel = await openMenu();
		// The card lets go of its isolation while the panel is open, so the
		// panel stays out of the top layer (see glassInPlace.browser.ts).
		expect(panel.dataset.layer).toBe('page');
		expect(panel.matches(':popover-open')).toBe(false);
		const card = document.querySelector('.clip-card')!.getBoundingClientRect();
		const box = panel.getBoundingClientRect();
		// Taller than the room left in the card, so it reaches past the card's bottom.
		expect(box.bottom).toBeGreaterThan(card.bottom + 20);
		// Every part of it is drawn, the part past the card included, above the card's text.
		const x = box.left + box.width / 2;
		expect(paints(panel, x, box.top + 12)).toBe(true);
		expect(paints(panel, x, box.bottom - 6)).toBe(true);
		expect(paints(panel, x, (card.bottom + box.bottom) / 2)).toBe(true);
	});

	it('opens below its button, 8px under it', async () => {
		render();
		const panel = await openMenu();
		const trigger = document.querySelector('.glass-menu-trigger')!.getBoundingClientRect();
		expect(panel.dataset.side).toBe('bottom');
		expect(Math.round(panel.getBoundingClientRect().top - trigger.bottom)).toBe(8);
	});

	it('flips above its button when there is no room below', async () => {
		render({ cardTop: window.innerHeight - 130 });
		const panel = await openMenu();
		const trigger = document.querySelector('.glass-menu-trigger')!.getBoundingClientRect();
		expect(panel.dataset.side).toBe('top');
		expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(trigger.top);
		expect(panel.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
	});

	it('flips above its button near the bottom and, too tall for the room, scrolls inside instead of covering it', async () => {
		render({ cardTop: window.innerHeight - 130, extraItems: 20 });
		const panel = await openMenu();
		const trigger = document.querySelector('.glass-menu-trigger')!.getBoundingClientRect();
		const box = panel.getBoundingClientRect();
		expect(panel.dataset.side).toBe('top');
		// The gap above the button and the margin at the top of the viewport.
		expect(Math.round(trigger.top - box.bottom)).toBe(8);
		expect(Math.round(box.top)).toBe(8);
		expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
		// The last row is reached by scrolling the panel.
		const last = [...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')].at(-1)!;
		last.focus();
		await until(() => last.getBoundingClientRect().bottom <= panel.getBoundingClientRect().bottom + 1);
		expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(panel.getBoundingClientRect().bottom + 1);
		expect(paints(document.querySelector('.glass-menu-trigger')!, trigger.left + 4, trigger.top + trigger.height / 2)).toBe(true);
	});

	it('flips rather than collapsing when its button scrolls down to the bottom edge', async () => {
		render({ cardTop: 1300 });
		window.scrollTo(0, 1250);
		const panel = await openMenu();
		expect(panel.dataset.side).toBe('bottom');
		// Scrolling back up carries the button to about 30px above the bottom.
		const trigger = document.querySelector('.glass-menu-trigger')!;
		window.scrollTo(0, window.scrollY + trigger.getBoundingClientRect().bottom - (window.innerHeight - 30));
		await until(() => panel.dataset.side === 'top');
		await wait(100);
		expect(panel.dataset.side).toBe('top');
		expect(panel.getBoundingClientRect().height).toBeGreaterThanOrEqual(60);
		expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(trigger.getBoundingClientRect().top);
		expect(panel.contains(document.activeElement)).toBe(true);
	});

	it('scrolls away with its button rather than staying pinned over the page', async () => {
		render();
		const panel = await openMenu();
		window.scrollTo(0, 1000);
		await until(() => panel.getBoundingClientRect().top < 0);
		const trigger = document.querySelector('.glass-menu-trigger')!.getBoundingClientRect();
		expect(Math.round(panel.getBoundingClientRect().top - trigger.bottom)).toBe(8);
		window.scrollTo(0, 0);
		await until(() => panel.getBoundingClientRect().top > 0);
		expect(Math.round(panel.getBoundingClientRect().top - document.querySelector('.glass-menu-trigger')!.getBoundingClientRect().bottom)).toBe(8);
	});

	it('sets up its listeners once while open, not again every frame', async () => {
		render();
		const RealObserver = window.ResizeObserver;
		let observers = 0;
		window.ResizeObserver = class extends RealObserver {
			constructor(callback: ResizeObserverCallback) {
				super(callback);
				observers++;
			}
		};
		const realAdd = window.addEventListener.bind(window);
		let listeners = 0;
		window.addEventListener = ((...args: Parameters<typeof window.addEventListener>) => {
			if (args[0] === 'scroll' || args[0] === 'resize') listeners++;
			return realAdd(...args);
		}) as typeof window.addEventListener;
		try {
			await openMenu();
			const settledObservers = observers;
			const settledListeners = listeners;
			// At most one set while opening: a resize observer and two listeners.
			expect(settledObservers).toBeLessThanOrEqual(1);
			expect(settledListeners).toBeLessThanOrEqual(2);
			await wait(500);
			expect(observers - settledObservers).toBe(0);
			expect(listeners - settledListeners).toBe(0);
		} finally {
			window.ResizeObserver = RealObserver;
			window.addEventListener = realAdd;
		}
	});

	it('keeps an opened submenu inside the floating panel and on screen', async () => {
		render();
		const panel = await openMenu();
		const before = panel.getBoundingClientRect().height;
		document.querySelector<HTMLButtonElement>('.menu-submenu-trigger')!.click();
		await tick();
		await wait(100);
		const sub = document.querySelector<HTMLElement>('.menu-submenu-panel')!;
		expect(panel.getBoundingClientRect().height).toBeGreaterThan(before);
		const box = sub.getBoundingClientRect();
		expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
		expect(paints(sub, box.left + box.width / 2, box.bottom - 6)).toBe(true);
	});

	it('closes on Escape and on a press outside, and gives focus back', async () => {
		render();
		const panel = await openMenu();
		expect(panel.contains(document.activeElement)).toBe(true);
		panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
		expect(document.activeElement).toBe(document.querySelector('.glass-menu-trigger'));
		await openMenu();
		document.querySelector('.card-text')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
	});
});

describe('inset Sheet in a real browser', () => {
	it('slides up to its detent with its title showing, and the frame never scrolls', async () => {
		render();
		const opener = document.querySelector<HTMLButtonElement>('.open-sheet')!;
		opener.scrollIntoView({ block: 'center' });
		opener.focus();
		opener.click();
		await tick();
		const frame = document.querySelector<HTMLElement>('.sheet-inset-frame')!;
		const sheet = document.querySelector<HTMLElement>('.sheet-container')!;
		// The medium detent: the sheet's top edge settles half way down the
		// viewport. With the frame scrolled, WebKit drew it far above that.
		const atDetent = () => Math.abs(sheet.getBoundingClientRect().top - window.innerHeight / 2) < 2;
		await until(atDetent);
		// WebKit scrolled the frame a moment after the slide, so look again.
		await wait(300);
		expect(frame.scrollTop).toBe(0);
		expect(atDetent()).toBe(true);
		const title = document.querySelector('.sheet-title')!.getBoundingClientRect();
		expect(title.top).toBeGreaterThan(window.innerHeight / 2);
		expect(paints(sheet, title.left + title.width / 2, title.top + title.height / 2)).toBe(true);
	});
});

describe('ActionSheet on a phone in a real browser', () => {
	it('grows out of its anchor and settles centred', async () => {
		render();
		const opener = document.querySelector<HTMLButtonElement>('.open-actions')!;
		opener.click();
		await tick();
		const sheet = document.querySelector<HTMLElement>('.glass-action-sheet')!;
		expect(sheet.dataset.placement).toBe('centered');
		const [grow] = sheet.getAnimations();
		expect(grow).toBeDefined();
		// At its first frame the sheet lies over the button it came from.
		grow!.pause();
		grow!.currentTime = 0;
		const from = opener.getBoundingClientRect();
		const start = sheet.getBoundingClientRect();
		expect(Math.abs(start.left - from.left)).toBeLessThan(2);
		expect(Math.abs(start.top - from.top)).toBeLessThan(2);
		expect(Math.abs(start.width - from.width)).toBeLessThan(2);
		expect(Math.abs(start.height - from.height)).toBeLessThan(2);
		grow!.finish();
		const end = sheet.getBoundingClientRect();
		expect(Math.abs(end.left + end.width / 2 - window.innerWidth / 2)).toBeLessThan(2);
		expect(Math.abs(end.top + end.height / 2 - window.innerHeight / 2)).toBeLessThan(2);
	});
});
