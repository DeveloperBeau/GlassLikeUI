import { describe, it, expect, afterEach } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import GlassInPlaceHarness from './GlassInPlaceHarness.svelte';

/**
 * A Menu or anchored Popover inside a Glass card floats in place, not in the
 * top layer. Safari on iOS 26 and later fills the strip under its toolbar
 * with the page background while anything but a modal dialog is in the top
 * layer, so a menu opened in a card showed a solid bar there.
 *
 * Glass used to isolate its surface and lift its content to z-index 2, to
 * keep the content over the lens rim on ::after. Either one is a stacking
 * context, which traps a panel's z-index inside the card, so a later card or
 * a fixed header could cover it and the panel went to the top layer instead.
 * The rim is now an element before the content, so the content is on top in
 * tree order with no z-index, and the card stops isolating while a panel
 * floats inside it. These
 * tests hold the panel in place, whole and on top, and the glass to the same
 * pixels as before.
 */

let app: ReturnType<typeof mount> | null = null;

type Props = { cardTop?: number; legacy?: boolean; release?: boolean; tint?: string; inDialog?: boolean };

function render(props: Props = {}) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(GlassInPlaceHarness, { target, props });
	flushSync();
	return target;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-reduced-transparency');
	window.scrollTo(0, 0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(50);
}

async function settled(el: Element): Promise<void> {
	await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = (name: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!;

/** Whether the point is painted by `el` or one of its descendants. */
function paints(el: Element, x: number, y: number): boolean {
	const hit = document.elementFromPoint(x, y);
	return hit !== null && el.contains(hit);
}

function inTopLayer(el: Element): boolean {
	try {
		return el.matches(':popover-open');
	} catch {
		return false;
	}
}

async function openMenu(name: string) {
	button(name).click();
	await tick();
	await until(() => document.querySelector(`.glass-menu-panel[data-floating='true']`) !== null);
	const panel = [...document.querySelectorAll<HTMLElement>('.glass-menu-panel')].at(-1)!;
	await settled(panel);
	return panel;
}

async function openPopover() {
	button('Details').click();
	await tick();
	const panel = $('.glass-popover-panel');
	await until(() => panel.parentElement!.style.visibility !== 'hidden');
	await settled(panel);
	return { panel, layer: panel.parentElement! };
}

/** Every point of the panel's box, on a grid, that is painted by something else. */
function coveredPoints(panel: HTMLElement): string[] {
	const box = panel.getBoundingClientRect();
	const covered: string[] = [];
	for (let y = box.top + 12; y < box.bottom - 10; y += 12) {
		for (let x = box.left + 16; x < box.right - 14; x += 24) {
			if (!paints(panel, x, y)) covered.push(`${Math.round(x)},${Math.round(y)} ${document.elementFromPoint(x, y)?.className}`);
		}
	}
	return covered;
}

function rect(selector: string) {
	return $(selector).getBoundingClientRect();
}

describe('a Menu in a Glass card floats in place, on top', () => {
	it('stays out of the top layer, over the card text, past the clipped card and over the later card', async () => {
		render();
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		expect(inTopLayer(panel)).toBe(false);
		expect(getComputedStyle(panel).position).toBe('fixed');
		expect(getComputedStyle(panel).zIndex).toBe('100000');
		const card = rect('.first-card');
		const later = rect('.later-card');
		const box = panel.getBoundingClientRect();
		// Taller than the room left in the card, it reaches well into the later card.
		expect(box.bottom).toBeGreaterThan(card.bottom + 40);
		expect(box.bottom).toBeGreaterThan(later.top + 20);
		expect(coveredPoints(panel)).toEqual([]);
		const x = box.left + box.width / 2;
		expect(paints(panel, x, (later.top + Math.min(box.bottom, later.bottom)) / 2)).toBe(true);
	});

	it('is drawn over a fixed bar with a z-index', async () => {
		render({ cardTop: 300 });
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		expect(inTopLayer(panel)).toBe(false);
		const bar = rect('.fixed-bar');
		const box = panel.getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(bar.top + 20);
		expect(coveredPoints(panel)).toEqual([]);
	});

	it('is drawn over a fixed header with a z-index once scrolled under it', async () => {
		render({ cardTop: 60 });
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		// The page scrolls until the panel, following its button, reaches up under the header.
		const top = panel.getBoundingClientRect().top;
		window.scrollTo(0, top - 20);
		await until(() => Math.abs(panel.getBoundingClientRect().top - 20) < 2, 1500);
		const header = rect('.fixed-header');
		const box = panel.getBoundingClientRect();
		expect(box.top).toBeLessThan(header.bottom - 10);
		expect(paints(panel, box.left + box.width / 2, (box.top + header.bottom) / 2)).toBe(true);
		expect(coveredPoints(panel)).toEqual([]);
	});

	it('gives the card its isolation back once closed', async () => {
		render();
		const surface = $('.first-card');
		expect(getComputedStyle(surface).isolation).toBe('isolate');
		await openMenu('Options');
		expect(getComputedStyle(surface).isolation).toBe('auto');
		expect(getComputedStyle(surface.querySelector('.glass-content')!).isolation).toBe('auto');
		await userEvent.keyboard('{Escape}');
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
		expect(getComputedStyle(surface).isolation).toBe('isolate');
		expect(getComputedStyle(surface.querySelector('.glass-content')!).isolation).toBe('isolate');
	});

	it('still goes in the top layer where the card holds fixed descendants', async () => {
		render();
		$('.first-card').style.transform = 'translateZ(0)';
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
		expect(inTopLayer(panel)).toBe(true);
	});

	it('stays usable in a glass card inside a modal dialog', async () => {
		render({ inDialog: true });
		button('Open dialog').click();
		await tick();
		const panel = await openMenu('Dialog options');
		expect(panel.dataset.layer).toBe('page');
		expect(inTopLayer(panel)).toBe(false);
		const dialog = rect('.modal');
		const box = panel.getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(dialog.bottom);
		expect(coveredPoints(panel)).toEqual([]);
		[...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')][0]!.click();
		await tick();
		expect($('.picked').textContent).toBe('Dialog options grid');
		expect($('.modal').matches(':modal')).toBe(true);
	});
});

describe('an anchored Popover in a Glass card floats in place, on top', () => {
	it('stays out of the top layer and is drawn whole over the later card', async () => {
		render();
		const { panel, layer } = await openPopover();
		expect(layer.dataset.layer).toBe('page');
		expect(inTopLayer(layer)).toBe(false);
		expect(getComputedStyle(layer).zIndex).toBe('100000');
		const later = rect('.later-card');
		const box = panel.getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(later.top + 20);
		expect(coveredPoints(panel)).toEqual([]);
	});

	it('is drawn over a fixed bar with a z-index', async () => {
		render({ cardTop: 300 });
		const { panel, layer } = await openPopover();
		expect(layer.dataset.layer).toBe('page');
		const bar = rect('.fixed-bar');
		const box = panel.getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(bar.top + 10);
		expect(coveredPoints(panel)).toEqual([]);
	});
});

/** The RGBA pixels of a screenshot of the element. */
async function pixels(element: HTMLElement): Promise<Uint8ClampedArray> {
	const base64 = await page.screenshot({ element, base64: true, save: false });
	const image = new Image();
	image.src = `data:image/png;base64,${base64}`;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = image.width;
	canvas.height = image.height;
	const context = canvas.getContext('2d')!;
	context.drawImage(image, 0, 0);
	return context.getImageData(0, 0, image.width, image.height).data;
}

/** How many channel values differ between two screenshots of one size. */
function differences(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
	expect(a.length).toBe(b.length);
	let count = 0;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) count++;
	return count;
}

/** Waits out the tone's first fade, so both shots see the settled text colour. */
async function settledCard() {
	const surface = $('.first-card');
	await until(() => surface.hasAttribute('data-glass-tone-ready'));
	await wait(400);
	await settled(surface);
}

// Chromium paints backdrop-filter into screenshots; the other engines' shots
// are not compared.
const chromium = /Chrome\//.test(navigator.userAgent);

describe.runIf(chromium)('the glass paints the same pixels as the 1.15.0 layering', () => {
	for (const [name, props, reduced] of [
		['clear glass', {}, false],
		['tinted glass', { tint: 'rgba(0, 122, 255, 0.35)' }, false],
		['reduced transparency', {}, true],
		['reduced transparency, tinted', { tint: 'rgba(0, 122, 255, 0.35)' }, true]
	] as const) {
		it(`${name}: the new layers, isolated or let go, match the old`, async () => {
			if (reduced) document.documentElement.setAttribute('data-reduced-transparency', 'true');
			render({ ...props, legacy: true });
			await settledCard();
			const before = await pixels($('.shot'));
			unmount(app!);
			app = null;
			document.body.innerHTML = '';
			render({ ...props });
			await settledCard();
			expect(getComputedStyle($('.first-card'), '::after').content).toBe('none');
			expect(getComputedStyle($('.first-card > .glass-content')).zIndex).toBe('auto');
			const after = await pixels($('.shot'));
			expect(differences(before, after)).toBe(0);
			unmount(app!);
			app = null;
			document.body.innerHTML = '';
			render({ ...props, release: true });
			await settledCard();
			expect(getComputedStyle($('.first-card')).isolation).toBe('auto');
			const released = await pixels($('.shot'));
			expect(differences(before, released)).toBe(0);
		});
	}
});
