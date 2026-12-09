import { describe, it, expect, afterEach } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import GlassInPlaceHarness from './GlassInPlaceHarness.svelte';
import lensCss from '$lib/styles/lens.css?inline';
import lens115Css from './glass115/lens.css?inline';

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

type Props = {
	cardTop?: number;
	legacy?: boolean;
	release?: boolean;
	tint?: string;
	inDialog?: boolean;
	extra?: 'none' | 'below' | 'dim' | 'blend' | 'badge' | 'zero';
	sticky?: boolean;
	part?: 'none' | 'button' | 'slider' | 'disclosure';
};

/** The lens.css of the build drawn: this one, or 1.15.0's with the 1.15.0 Glass. */
function useLens(css: string) {
	let style = document.getElementById('glass-in-place-lens');
	if (!style) {
		style = document.createElement('style');
		style.id = 'glass-in-place-lens';
		document.head.append(style);
	}
	style.textContent = css;
}

function render(props: Props = {}) {
	useLens(props.legacy ? lens115Css : lensCss);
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
	for (const style of document.querySelectorAll('style.test-rule')) style.remove();
	window.scrollTo(0, 0);
});

/** Adds a style sheet of the test's own, removed after the test. */
function addRule(css: string) {
	const style = document.createElement('style');
	style.className = 'test-rule';
	style.textContent = css;
	document.head.append(style);
}

/** Adds an element with the given style to the first card, at its top right corner. */
function addToCard(style: string, tag = 'div'): HTMLElement {
	const el = document.createElement(tag);
	el.setAttribute('style', style);
	$('.added').append(el);
	return el;
}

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

describe('the card gives its isolation back however the panel goes', () => {
	const isolation = () => [getComputedStyle($('.first-card')).isolation, getComputedStyle($('.first-card > .glass-content')).isolation];

	it('on a second press of the trigger', async () => {
		render();
		await openMenu('Options');
		expect(isolation()).toEqual(['auto', 'auto']);
		button('Options').click();
		await tick();
		await until(() => document.querySelector('.glass-menu-panel') === null);
		expect(isolation()).toEqual(['isolate', 'isolate']);
	});

	it('when the Menu is unmounted while open', async () => {
		render();
		await openMenu('Options');
		expect(isolation()).toEqual(['auto', 'auto']);
		button('Remove menu').click();
		flushSync();
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
		expect(isolation()).toEqual(['isolate', 'isolate']);
	});

	it('when the anchored Popover closes on Escape', async () => {
		render();
		await openPopover();
		expect(isolation()).toEqual(['auto', 'auto']);
		await userEvent.keyboard('{Escape}');
		await tick();
		await until(() => document.querySelector('.glass-popover-panel') === null);
		expect(isolation()).toEqual(['isolate', 'isolate']);
	});
});

/** A screenshot of the card's top right corner, where neither panel reaches. */
async function corner(): Promise<Uint8ClampedArray> {
	return pixels($('.probe-area'));
}

/** Fails where an open panel covers the probed corner, which would make the comparison moot. */
function cornerClear(panel: Element) {
	const a = panel.getBoundingClientRect();
	const b = $('.probe-area').getBoundingClientRect();
	expect(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom).toBe(true);
}

describe('content that relies on the card isolation paints the same while a panel is open', () => {
	for (const [name, extra] of [
		['a z-index: -1 child', 'below'],
		['a GlassDimLayer', 'dim'],
		['a mix-blend-mode: difference child', 'blend'],
		['a z-index: 1 badge', 'badge']
	] as const) {
		it(`${name}: the Menu goes in the top layer and the card is left isolated`, async () => {
			render({ extra });
			await settledCard();
			const rest = await corner();
			const panel = await openMenu('Options');
			expect(panel.dataset.layer).toBe('top');
			expect(getComputedStyle($('.first-card')).isolation).toBe('isolate');
			expect(getComputedStyle($('.first-card > .glass-content')).isolation).toBe('isolate');
			cornerClear(panel);
			expect(differences(rest, await corner())).toBe(0);
			await userEvent.keyboard('{Escape}');
			await tick();
			expect(differences(rest, await corner())).toBe(0);
		});

		it(`${name}: the anchored Popover does the same`, async () => {
			render({ extra });
			await settledCard();
			const rest = await corner();
			const { panel, layer } = await openPopover();
			expect(layer.dataset.layer).toBe('top');
			expect(getComputedStyle($('.first-card')).isolation).toBe('isolate');
			cornerClear(panel);
			expect(differences(rest, await corner())).toBe(0);
		});
	}

	it('a z-index: -1 child stays painted over the glass, by hit test, open and closed', async () => {
		render({ extra: 'below' });
		const probe = $('.probe');
		const box = probe.getBoundingClientRect();
		const x = box.left + box.width / 2;
		const y = box.top + box.height / 2;
		// Front first: the child is hit before the card's surface, not behind it.
		const aboveCard = () => {
			const stack = document.elementsFromPoint(x, y);
			return stack.indexOf(probe) !== -1 && stack.indexOf(probe) < stack.indexOf($('.first-card'));
		};
		expect(aboveCard()).toBe(true);
		await openMenu('Options');
		expect(aboveCard()).toBe(true);
		button('Options').click();
		await tick();
		await until(() => document.querySelector('.glass-menu-panel') === null);
		expect(aboveCard()).toBe(true);
	});

	it('a z-index: 1 badge stays under an earlier sticky header at z-index 1, open and closed', async () => {
		render({ extra: 'badge', sticky: true, cardTop: 100 });
		const badge = $('.probe.badge');
		const header = $('.sticky-header');
		// Scroll the badge up under the sticky header.
		window.scrollTo(0, badge.getBoundingClientRect().top - 50);
		await until(() => Math.abs(badge.getBoundingClientRect().top - 50) < 2, 1500);
		const box = badge.getBoundingClientRect();
		const hb = header.getBoundingClientRect();
		const x = box.left + box.width / 2;
		const y = (box.top + Math.min(box.bottom, hb.bottom)) / 2;
		expect(y).toBeLessThan(hb.bottom);
		expect(header.contains(document.elementFromPoint(x, y))).toBe(true);
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
		expect(header.contains(document.elementFromPoint(x, y))).toBe(true);
		await userEvent.keyboard('{Escape}');
		await tick();
		expect(header.contains(document.elementFromPoint(x, y))).toBe(true);
	});

	it('a z-index: 0 child needs no isolation, so the Menu still floats in place and the corner is unchanged', async () => {
		render({ extra: 'zero' });
		await settledCard();
		const rest = await corner();
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		expect(getComputedStyle($('.first-card')).isolation).toBe('auto');
		cornerClear(panel);
		expect(differences(rest, await corner())).toBe(0);
	});
});

describe('content added while a panel floats in place moves it to the top layer, still open', () => {
	const red = 'position: absolute; inset: 0; background: #dc2626;';
	for (const [name, style] of [
		['a z-index: -1 child', `${red} z-index: -1;`],
		['a mix-blend-mode child', 'position: absolute; inset: 0; background: #ffffff; mix-blend-mode: difference;'],
		['a z-index: 1 child', `${red} z-index: 1;`]
	] as const) {
		it(`${name}: the Menu moves, keeps focus, and the card paints as at rest`, async () => {
			render();
			await settledCard();
			const panel = await openMenu('Options');
			expect(panel.dataset.layer).toBe('page');
			const focused = document.activeElement;
			expect(panel.contains(focused)).toBe(true);
			addToCard(style);
			// The move runs before the change is painted.
			await tick();
			expect(panel.dataset.layer).toBe('top');
			expect(inTopLayer(panel)).toBe(true);
			expect(document.activeElement).toBe(focused);
			expect(getComputedStyle($('.first-card')).isolation).toBe('isolate');
			expect(getComputedStyle($('.first-card > .glass-content')).isolation).toBe('isolate');
			cornerClear(panel);
			const open = await corner();
			await userEvent.keyboard('{Escape}');
			await tick();
			expect(document.querySelector('.glass-menu-panel')).toBeNull();
			expect(differences(open, await corner())).toBe(0);
		});
	}

	it('a z-index: -1 child: the anchored Popover moves too', async () => {
		render();
		const { panel, layer } = await openPopover();
		expect(layer.dataset.layer).toBe('page');
		const focused = document.activeElement;
		addToCard(`${red} z-index: -1;`);
		await tick();
		expect(layer.dataset.layer).toBe('top');
		expect(inTopLayer(layer)).toBe(true);
		expect(document.activeElement).toBe(focused);
		expect(panel.isConnected).toBe(true);
	});

	it('a class change that gives a child a z-index moves it', async () => {
		addRule('.lifted-child { position: absolute; inset: 0; z-index: 2; background: #16a34a; }');
		render();
		const panel = await openMenu('Options');
		const child = addToCard('');
		await tick();
		expect(panel.dataset.layer).toBe('page');
		child.className = 'lifted-child';
		await tick();
		expect(panel.dataset.layer).toBe('top');
	});

	it('changes inside the panel itself, such as its position on scroll, do not move it', async () => {
		render();
		const panel = await openMenu('Options');
		panel.style.top = `${panel.getBoundingClientRect().top + 1}px`;
		panel.querySelector('[role^="menuitem"]')!.setAttribute('data-x', '1');
		await tick();
		expect(panel.dataset.layer).toBe('page');
	});

	it('a Button switching to loading keeps its spinner inside itself, so the Menu stays in place and the card paints as at rest', async () => {
		render({ part: 'button' });
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		button('Toggle loading').click();
		flushSync();
		await tick();
		expect($('.part .button').classList.contains('is-loading')).toBe(true);
		expect(panel.dataset.layer).toBe('page');
		const spinner = $('.part .button-spinner');
		const box = spinner.getBoundingClientRect();
		const stack = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2);
		// The spinner is drawn inside its button, over the card.
		expect(stack.indexOf(spinner)).toBeLessThan(stack.indexOf($('.first-card')));
	});
});

describe('what the walk cannot see on open counts as needing the card isolation', () => {
	it('a :hover rule that gives a child a z-index', async () => {
		addRule('.hover-child:hover { position: relative; z-index: 3; }');
		render();
		addToCard('', 'div').className = 'hover-child';
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
	});

	it('the same rule on a child inside an isolated wrapper is held there, so the Menu stays in place', async () => {
		addRule('.hover-child:hover { position: relative; z-index: 3; }');
		render();
		const wrapper = addToCard('isolation: isolate');
		wrapper.append(Object.assign(document.createElement('div'), { className: 'hover-child' }));
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
	});

	it('a :focus-within rule under :not() that sets a blend mode', async () => {
		addRule('.focus-parent:not(:focus-within) .focus-child { mix-blend-mode: multiply; }');
		render();
		const parent = addToCard('');
		parent.className = 'focus-parent';
		parent.append(Object.assign(document.createElement('div'), { className: 'focus-child' }));
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
	});

	it('a custom element with a closed shadow root', async () => {
		if (!customElements.get('closed-card-part')) {
			customElements.define(
				'closed-card-part',
				class extends HTMLElement {
					constructor() {
						super();
						this.attachShadow({ mode: 'closed' }).innerHTML = '<div style="position: relative; z-index: -1">hidden</div>';
					}
				}
			);
		}
		render();
		$('.added').append(document.createElement('closed-card-part'));
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
	});

	it('a slotted flex item with a z-index, laid out by the flex box past the slot', async () => {
		for (const [display, layer] of [
			['flex', 'top'],
			['block', 'page']
		] as const) {
			render();
			const host = addToCard('');
			host.attachShadow({ mode: 'open' }).innerHTML = `<div style="display: ${display}"><slot></slot></div>`;
			host.append(Object.assign(document.createElement('span'), { textContent: 'item' }));
			(host.firstElementChild as HTMLElement).style.zIndex = '1';
			const panel = await openMenu('Options');
			expect(panel.dataset.layer, display).toBe(layer);
			await userEvent.keyboard('{Escape}');
			await tick();
			unmount(app!);
			app = null;
			document.body.innerHTML = '';
		}
	});

	it('a card with more than 1500 elements, past what the walk reads', async () => {
		render();
		const many = addToCard('display: none');
		many.style.display = 'block';
		many.style.visibility = 'hidden';
		many.innerHTML = '<span></span>'.repeat(1600);
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
	});

	it('a hidden subtree with display: none is skipped, so a large one does not count', async () => {
		render();
		const many = addToCard('display: none');
		many.innerHTML = '<span style="position: relative; z-index: 1"></span>'.repeat(1600);
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
	});
});

describe('library controls keep their z-index to themselves', () => {
	for (const part of ['button', 'slider', 'disclosure'] as const) {
		it(`${part}: a Menu in a card holding one floats in place`, async () => {
			render({ part });
			const panel = await openMenu('Options');
			expect(panel.dataset.layer).toBe('page');
		});

		it(`${part}: looks and hit-tests the same as without its isolation`, async () => {
			render({ part });
			await settledCard();
			const control = $('.part');
			const box = control.getBoundingClientRect();
			const points = [0.2, 0.5, 0.8].flatMap((fx) => [0.3, 0.7].map((fy) => [box.left + box.width * fx, box.top + box.height * fy] as const));
			const hits = () => points.map(([x, y]) => document.elementFromPoint(x, y));
			const isolated = await pixels(control);
			const isolatedHits = hits();
			addRule('.part .button, .part .slider, .part .disclosure-header { isolation: auto !important; }');
			await wait(50);
			const before = $('.part .button, .part .slider, .part .disclosure-header');
			expect(getComputedStyle(before).isolation).toBe('auto');
			expect(differences(isolated, await pixels(control))).toBe(0);
			expect(hits()).toEqual(isolatedHits);
		});
	}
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

describe.runIf(chromium)('the glass paints the same pixels as the 1.15.0 build', () => {
	for (const [name, props, reduced] of [
		['clear glass', {}, false],
		['tinted glass', { tint: 'rgba(0, 122, 255, 0.35)' }, false],
		['reduced transparency', {}, true],
		['reduced transparency, tinted', { tint: 'rgba(0, 122, 255, 0.35)' }, true]
	] as const) {
		it(`${name}: the new layers, isolated or let go, match the 1.15.0 Glass and lens.css`, async () => {
			if (reduced) document.documentElement.setAttribute('data-reduced-transparency', 'true');
			render({ ...props, legacy: true });
			await settledCard();
			expect(getComputedStyle($('.first-card > .glass-content')).zIndex).toBe('2');
			expect(document.querySelector('.first-card > .glass-rim')).toBeNull();
			const before = await pixels($('.shot'));
			unmount(app!);
			app = null;
			document.body.innerHTML = '';
			render({ ...props });
			await settledCard();
			// The baseline was the 1.15.0 build: its rim on ::after, its content at z-index 2.
			expect(getComputedStyle($('.first-card > .glass-content')).zIndex).toBe('auto');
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
