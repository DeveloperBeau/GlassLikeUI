/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import { commands } from 'vitest/browser';
import ToneStatesHarness from './ToneStatesHarness.svelte';

/**
 * Hover and press on toned glass darken the control: well away from the light
 * label of the dark tone, so it only gains contrast, and faintly under the
 * dark label of the light tone, so it keeps 4.5:1. A label that holds 4.5:1
 * at rest (3:1 for a glyph) still holds under the pointer and while held,
 * with a real pointer in every engine. The painted colour is worked out
 * from the computed fills under the label, its pseudo-elements included, as in
 * toneSurfaces.browser.ts, since Firefox and WebKit in Playwright do not paint
 * backdrop-filter.
 */

type Scene = 'action-sheet' | 'alert' | 'menu' | 'submenu' | 'glass' | 'list' | 'tabs';

interface Setting {
	theme: 'dark' | 'light';
	page: string;
	fill: string | null;
}

/** Pages that suit the theme, pages that do not, and mid greys. */
const SETTINGS: Setting[] = [
	{ theme: 'dark', page: '#000000', fill: null },
	{ theme: 'dark', page: '#ffffff', fill: 'rgba(255, 255, 255, 0.6)' },
	{ theme: 'dark', page: '#808080', fill: 'rgba(128, 128, 128, 0.5)' },
	{ theme: 'dark', page: '#a0a0a0', fill: 'rgba(160, 160, 160, 0.3)' },
	{ theme: 'light', page: '#ffffff', fill: null },
	{ theme: 'light', page: '#ffffff', fill: 'rgba(28, 28, 30, 0.88)' },
	{ theme: 'light', page: '#808080', fill: 'rgba(128, 128, 128, 0.5)' },
	{ theme: 'light', page: '#606060', fill: 'rgba(100, 100, 100, 0.3)' }
];

interface Target {
	/** The control the pointer hovers and presses. */
	control: string;
	/** The element whose colour is the label, when not the control itself. */
	label?: string;
	/** A glyph needs 3:1, text 4.5:1. */
	glyph?: boolean;
	/** It has a press fill of its own, so held it is painted unlike hovered. */
	pressFill?: boolean;
}

/** The surface that takes the tone, and the controls on it. */
const CASES: [Scene, string, Target[]][] = [
	[
		'action-sheet',
		'.glass-action-sheet',
		[
			{ control: '.glass-action-sheet-button.destructive', pressFill: true },
			{ control: '.glass-action-sheet-button:not(.destructive):not(.cancel)', pressFill: true },
			{ control: '.glass-action-sheet-button.cancel', pressFill: true }
		]
	],
	['alert', '.glass-alert', [{ control: '.glass-alert-button.destructive', pressFill: true }, { control: '.glass-alert-button:not(.destructive)', pressFill: true }]],
	['menu', '.glass-menu-panel', [{ control: '.menu-item:not(.destructive)', pressFill: true }, { control: '.menu-submenu-trigger', pressFill: true }, { control: '.menu-item.destructive', pressFill: true }]],
	['submenu', '.glass-menu-panel', [{ control: '.menu-submenu-panel .menu-item', pressFill: true }]],
	[
		'glass',
		'.state-glass',
		[
			{ control: '.state-picker .picker-select', pressFill: true },
			{ control: '.state-stepper .stepper-button:last-of-type', glyph: true },
			{ control: '.state-segmented .segmented-item:not(.is-selected)' },
			{ control: '.state-icon', glyph: true },
			{ control: '.state-link' }
		]
	],
	['tabs', '.tab-bar-container', [{ control: '.tab-item:not(.active)' }]]
];

let app: ReturnType<typeof mount> | null = null;
let override: HTMLStyleElement | null = null;

async function render(scene: Scene, setting: Setting) {
	document.documentElement.setAttribute('data-theme', setting.theme);
	override = document.createElement('style');
	const fill = setting.fill ? `:root:root { --glass-sheet-bg: ${setting.fill}; }` : '';
	override.textContent = `${fill} .tone-page.tone-page { background: ${setting.page}; }`;
	document.head.append(override);
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ToneStatesHarness, { target, props: { scene: scene === 'submenu' ? 'menu' : scene } });
	flushSync();
	await tick();
	if (scene === 'menu' || scene === 'submenu') {
		document.querySelector<HTMLButtonElement>('.glass-menu-trigger')!.click();
		await tick();
	}
	if (scene === 'submenu') {
		// Its rows sit in the open submenu panel, which is a menu of its own.
		document.querySelector<HTMLButtonElement>('.menu-submenu-trigger')!.click();
		await tick();
	}
}

afterEach(async () => {
	await commands.mouse([['move', -1, -1], ['up']]);
	if (app) unmount(app);
	app = null;
	override?.remove();
	override = null;
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-theme');
	window.scrollTo(0, 0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 3000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(30);
}

/** Every animation and transition run out, and the tone checked again after. */
async function settled(): Promise<void> {
	await wait(50);
	await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
	await wait(300);
}

type Rgba = [number, number, number, number];

function channels(colour: string): Rgba {
	const parts = colour.match(/[\d.]+/g)!.map(Number);
	if (colour.startsWith('color(')) return [parts[0]! * 255, parts[1]! * 255, parts[2]! * 255, parts[3] ?? 1];
	return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
}

function luminance([r, g, b]: number[]): number {
	const lin = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
}

function contrast(a: number[], b: number[]): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi! + 0.05) / (lo! + 0.05);
}

/** The elements under a point, front first, with an inert page put back under the modal layers. */
function stackAt(x: number, y: number): Element[] {
	// An element whose ::after is hit too, as a pressed control's kept hit
	// area is, comes back twice: its fills are painted once.
	const stack = [...new Set(document.elementsFromPoint(x, y))];
	const tonePage = document.querySelector('.tone-page');
	if (tonePage && !stack.includes(tonePage)) {
		const box = tonePage.getBoundingClientRect();
		if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) {
			const body = stack.indexOf(document.body);
			stack.splice(body < 0 ? stack.length : body, 0, tonePage);
		}
	}
	return stack;
}

function solidGradient(image: string): Rgba | null {
	const match = /^linear-gradient\((rgba?\([^)]*\)|color\([^)]*\)), \1\)(, none)*$/.exec(image.trim());
	return match ? channels(match[1]!) : null;
}

/** The fills one element paints at a point, front first: ::after, ::before, background image, background colour. */
function fillsOf(element: Element, x: number, y: number): Rgba[] {
	const own = getComputedStyle(element);
	const opacity = Number.parseFloat(own.opacity);
	const fills: Rgba[] = [];
	for (const pseudo of ['::after', '::before']) {
		const style = getComputedStyle(element, pseudo);
		if (style.content === 'none' || style.display === 'none' || style.visibility === 'hidden') continue;
		// Only where the pseudo-element covers the point, as the Stepper's inset ::before does not everywhere.
		const box = element.getBoundingClientRect();
		const inset = ['top', 'right', 'bottom', 'left'].map((side) => Number.parseFloat(style.getPropertyValue(side)) || 0);
		if (style.position === 'absolute' && (y < box.top + inset[0]! || x > box.right - inset[1]! || y > box.bottom - inset[2]! || x < box.left + inset[3]!)) continue;
		const alpha = Number.parseFloat(style.opacity) * opacity;
		const image = solidGradient(style.backgroundImage);
		if (image) fills.push([image[0], image[1], image[2], image[3] * alpha]);
		const [r, g, b, a] = channels(style.backgroundColor);
		if (a > 0) fills.push([r, g, b, a * alpha]);
	}
	const image = solidGradient(own.backgroundImage);
	if (image && image[3] > 0) fills.push([image[0], image[1], image[2], image[3] * opacity]);
	const [r, g, b, a] = channels(own.backgroundColor);
	if (a > 0) fills.push([r, g, b, a * opacity]);
	return fills;
}

/** The modal dialog the point is painted by, whose ::backdrop dims everything outside it. */
function modalAt(stack: Element[]): Element | null {
	for (const element of stack) {
		const host = element.closest(':modal');
		if (host) return host;
	}
	return null;
}

function paintedAt(x: number, y: number): number[] {
	const layers: Rgba[] = [];
	const stack = stackAt(x, y);
	const host = modalAt(stack);
	let dimmed = !host;
	outer: for (const element of stack) {
		// The ::backdrop paints under the dialog and over everything outside it.
		if (!dimmed && !host!.contains(element)) {
			dimmed = true;
			const [r, g, b, a] = channels(getComputedStyle(host!, '::backdrop').backgroundColor);
			if (a > 0) layers.push([r, g, b, a]);
		}
		for (const fill of fillsOf(element, x, y)) {
			if (fill[3] <= 0) continue;
			layers.push(fill);
			if (fill[3] >= 1) break outer;
		}
	}
	let base = [255, 255, 255];
	for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0]! * (1 - a), g * a + base[1]! * (1 - a), b * a + base[2]! * (1 - a)];
	return base;
}

/** The label's colour as painted: its own alpha, and the opacity of it and every ancestor. */
function labelColour(label: Element, under: number[]): number[] {
	const [r, g, b, a] = channels(getComputedStyle(label).color);
	let alpha = a;
	for (let el: Element | null = label; el; el = el.parentElement) alpha *= Number.parseFloat(getComputedStyle(el).opacity);
	return [r * alpha + under[0]! * (1 - alpha), g * alpha + under[1]! * (1 - alpha), b * alpha + under[2]! * (1 - alpha)];
}

function measure(target: Target): number {
	const control = document.querySelector<HTMLElement>(target.control)!;
	const label = target.label ? control.querySelector(target.label) ?? document.querySelector(target.label)! : control;
	const box = control.getBoundingClientRect();
	const under = paintedAt(box.left + box.width / 2, box.top + box.height / 2);
	return contrast(labelColour(label, under), under);
}

const ENGINE = /Firefox\//.test(navigator.userAgent) ? 'firefox' : /Chrome\//.test(navigator.userAgent) ? 'chromium' : 'webkit';

/**
 * Rest, hover and press for each control, logged, and each held to its floor.
 * On the dark tone hover and press may not lower the contrast either.
 */
async function checkStates(scene: Scene, setting: Setting, targets: Target[], tone: string) {
	for (const target of targets) {
		const control = document.querySelector<HTMLElement>(target.control);
		expect(control, target.control).not.toBeNull();
		const box = control!.getBoundingClientRect();
		const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
		await commands.mouse([['move', -1, -1]]);
		await settled();
		const rest = measure(target);
		await commands.mouse([['move', x, y]]);
		await settled();
		const hover = measure(target);
		await commands.mouse([['down']]);
		await settled();
		const pressed = measure(target);
		await commands.mouse([['move', -1, -1], ['up']]);
		console.log(`STATES ${ENGINE} | ${setting.theme} ${setting.page} ${setting.fill ?? 'theme fill'} | ${scene} ${target.control} | tone ${tone} | rest ${rest.toFixed(2)} hover ${hover.toFixed(2)} pressed ${pressed.toFixed(2)}`);
		const floor = target.glyph ? 3 : 4.5;
		for (const [state, value] of [['rest', rest], ['hover', hover], ['pressed', pressed]] as const) {
			expect.soft(value, `${target.control} ${state}`).toBeGreaterThanOrEqual(floor);
		}
		// A control with a press fill of its own shows it while held, under a
		// mouse too, where :hover still matches.
		if (target.pressFill) expect.soft(Math.abs(pressed - hover), `${target.control} pressed looks hovered`).toBeGreaterThan(0.01);
		// On the dark tone the shading leans away from the light label, so the
		// label never loses contrast under the pointer or while held. The light
		// tone darkens faintly instead, held only to the floor above.
		if (tone === 'dark') {
			expect.soft(hover, `${target.control} hover against rest`).toBeGreaterThanOrEqual(rest - 0.005);
			expect.soft(pressed, `${target.control} pressed against rest`).toBeGreaterThanOrEqual(rest - 0.005);
		}
	}
}

describe.each(SETTINGS)('hover and press on toned glass, $theme theme over $page, fill $fill', (setting) => {
	for (const [scene, surfaceSelector, targets] of CASES) {
		it(`${scene}: every label holds at rest, under the pointer and while held`, async () => {
			await render(scene, setting);
			await until(() => !!document.querySelector(surfaceSelector)?.hasAttribute('data-glass-tone'), 10000);
			const surface = document.querySelector<HTMLElement>(surfaceSelector)!;
			expect(surface.hasAttribute('data-glass-tone'), `${surfaceSelector} was never toned`).toBe(true);
			await settled();
			await checkStates(scene, setting, targets, surface.getAttribute('data-glass-tone')!);
		});
	}
});

/**
 * With the adaptive tone off, each surface keeps the theme's colours and the
 * theme's own hover and press fills, over a page that suits the theme. The
 * inset List is an opaque card, never toned, so it is checked here.
 */
const THEMED: [Scene, Target[]][] = [
	...CASES.map(([scene, , targets]) => [scene, targets] as [Scene, Target[]]),
	['list', [{ control: '.list-row', label: '.row-title' }]]
];

describe.each([SETTINGS[0]!, SETTINGS[4]!])('hover and press with the adaptive tone off, $theme theme over $page', (setting) => {
	for (const [scene, targets] of THEMED) {
		it(`${scene}: every label holds at rest, under the pointer and while held`, async () => {
			document.documentElement.setAttribute('data-glass-adaptive', 'off');
			try {
				await render(scene, setting);
				await settled();
				expect(document.querySelector('[data-glass-tone]'), 'nothing is toned').toBeNull();
				await checkStates(scene, setting, targets, 'theme');
			} finally {
				document.documentElement.removeAttribute('data-glass-adaptive');
			}
		});
	}
});

/** Toned glass over a mid grey page, where every control below is on screen. */
const PRESS_SETTING = SETTINGS[2]!;

/** The controls that shrink while held, and the scene that shows each. */
const PRESSES: [Scene, string][] = [
	['action-sheet', '.glass-action-sheet-button:not(.destructive):not(.cancel)'],
	['alert', '.glass-alert-button:not(.destructive)'],
	['menu', '.menu-item:not(.destructive)'],
	['menu', '.menu-submenu-trigger'],
	['glass', '.state-stepper .stepper-button:last-of-type'],
	['glass', '.state-segmented .segmented-item:not(.is-selected)'],
	['glass', '.state-icon']
];

/** The scale a control is drawn at, 1 when none is set. */
function scaleOf(element: Element): number {
	const value = getComputedStyle(element).scale;
	return value === 'none' ? 1 : Number.parseFloat(value);
}

describe('the press shrink', () => {
	for (const [scene, selector] of PRESSES) {
		it(`${selector}: shrinks while held, and a press just inside its edge still clicks it`, async () => {
			await render(scene, PRESS_SETTING);
			await settled();
			const control = document.querySelector<HTMLElement>(selector)!;
			expect(control, selector).not.toBeNull();
			const box = control.getBoundingClientRect();
			let clicked = false;
			const onClick = (event: Event) => {
				if (event.target instanceof Element && event.target.closest(selector) === control) clicked = true;
			};
			// Capture, so a control that closes its surface on click is still seen.
			document.addEventListener('click', onClick, { capture: true });
			try {
				// The first whole pixel inside the left edge, as Firefox moves the
				// pointer by whole pixels: less than 1px in, which for a control
				// wider than about 67px is outside the box the shrink pulls in by
				// 1.5% of its size on each side.
				await commands.mouse([['move', Math.ceil(box.left + 0.01), Math.round(box.top + box.height / 2)], ['down']]);
				await settled();
				expect(scaleOf(control)).toBeCloseTo(0.97, 3);
				await commands.mouse([['up']]);
				await settled();
				expect(clicked, 'the release outside the shrunk box did not click it').toBe(true);
			} finally {
				document.removeEventListener('click', onClick, { capture: true });
			}
		});
	}

	// Chromium opens the native list on mousedown and never matches :active
	// on the select, so the Picker marks its own press. Its release lands in
	// the list, not on the page, so only the press is checked.
	it('.state-picker: shrinks the select and its chevrons and fills the select while held', async () => {
		await render('glass', PRESS_SETTING);
		await settled();
		const wrapper = document.querySelector<HTMLElement>('.state-picker .picker-control')!;
		const select = wrapper.querySelector<HTMLSelectElement>('.picker-select')!;
		const box = select.getBoundingClientRect();
		await commands.mouse([['move', Math.round(box.left + box.width / 2), Math.round(box.top + box.height / 2)]]);
		await settled();
		const hovered = getComputedStyle(select).backgroundColor;
		await commands.mouse([['down']]);
		await settled();
		expect(scaleOf(wrapper)).toBeCloseTo(0.97, 3);
		expect(scaleOf(select)).toBe(1);
		expect(getComputedStyle(select).backgroundColor, 'the press fill').not.toBe(hovered);
	});

	it.each([
		['the root', () => document.documentElement],
		['a section of the page', () => document.body]
	])('does not shrink under reduced motion set on %s', async (_where, marked) => {
		marked().setAttribute('data-reduced-motion', 'true');
		try {
			await render('action-sheet', PRESS_SETTING);
			await settled();
			const control = document.querySelector<HTMLElement>(PRESSES[0]![1])!;
			const box = control.getBoundingClientRect();
			await commands.mouse([['move', box.left + box.width / 2, box.top + box.height / 2], ['down']]);
			await settled();
			expect(scaleOf(control)).toBe(1);
		} finally {
			marked().removeAttribute('data-reduced-motion');
		}
	});
});
