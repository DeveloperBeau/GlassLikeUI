/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import { commands, page } from 'vitest/browser';
import ToneSurfacesHarness from './ToneSurfacesHarness.svelte';

/**
 * Text on the navigation bar, the sheet, the popover and the alert follows the
 * backdrop, as on Glass, and holds 4.5:1 there, over pages and fills that do
 * and do not suit the theme, and over mid grey. The painted colour is worked out from the
 * computed fills under the text, since Firefox and WebKit in Playwright do
 * not paint backdrop-filter.
 */

type Scene =
	| 'sheet'
	| 'sheet-small'
	| 'alert'
	| 'popover'
	| 'nav'
	| 'nav-button'
	| 'stripes'
	| 'action-sheet'
	| 'action-sheet-anchored'
	| 'menu'
	| 'menu-glass'
	| 'glass-list'
	| 'sheet-list'
	| 'glass-buttons'
	| 'sheet-buttons'
	| 'local-accent';

let app: ReturnType<typeof mount> | null = null;
let override: HTMLStyleElement | null = null;

interface Setting {
	theme: 'dark' | 'light';
	page: string;
	/** The page's own fill on the floating surfaces, or null for the theme's. */
	fill: string | null;
	/** The tone the floating surfaces must take, where the backdrop leaves no doubt. */
	tone?: 'light' | 'dark';
	/** The tone of the bare page, which the navigation bar takes: it has no fill at rest. */
	pageTone?: 'light' | 'dark';
}

/**
 * Each theme with its own fill over a page that suits it, with a fill of the
 * other theme over a page of the other, and over a mid grey page with a mid
 * grey fill, where neither tone has room to spare.
 */
const SETTINGS: Setting[] = [
	{ theme: 'dark', page: '#000000', fill: null, tone: 'dark', pageTone: 'dark' },
	{ theme: 'dark', page: '#ffffff', fill: 'rgba(255, 255, 255, 0.6)', tone: 'light', pageTone: 'light' },
	{ theme: 'dark', page: '#808080', fill: 'rgba(128, 128, 128, 0.5)' },
	{ theme: 'light', page: '#ffffff', fill: null, tone: 'light', pageTone: 'light' },
	{ theme: 'light', page: '#ffffff', fill: 'rgba(28, 28, 30, 0.88)', tone: 'dark', pageTone: 'light' },
	{ theme: 'light', page: '#808080', fill: 'rgba(128, 128, 128, 0.5)' },
	// Pages a modal makes inert, where the tone once read the canvas instead.
	{ theme: 'dark', page: '#a0a0a0', fill: 'rgba(160, 160, 160, 0.3)' },
	{ theme: 'light', page: '#606060', fill: 'rgba(100, 100, 100, 0.3)' },
	// Mid greys where the alert takes the light tone under a veil.
	{ theme: 'light', page: '#a0a0a0', fill: 'rgba(160, 160, 160, 0.3)' },
	{ theme: 'light', page: '#909090', fill: 'rgba(144, 144, 144, 0.3)' }
];

async function render(scene: Scene, setting: Setting) {
	document.documentElement.setAttribute('data-theme', setting.theme);
	override = document.createElement('style');
	// The page's own fill on the floating surfaces, and its own background.
	const fill = setting.fill ? `:root:root { --glass-sheet-bg: ${setting.fill}; }` : '';
	override.textContent = `${fill} .tone-page.tone-page { background: ${setting.page}; }`;
	document.head.append(override);
	const target = document.createElement('div');
	document.body.append(target);
	// An action sheet sits by its anchor only on a regular width.
	if (scene === 'action-sheet-anchored') await page.viewport(800, 844);
	app = mount(ToneSurfacesHarness, { target, props: { scene } });
	flushSync();
	await tick();
	if (scene === 'menu' || scene === 'menu-glass') {
		document.querySelector<HTMLButtonElement>('.glass-menu-trigger')!.click();
		await tick();
	}
	if (scene === 'menu') {
		// Then its submenu, whose rows sit on its own tint.
		document.querySelector<HTMLButtonElement>('.menu-submenu-trigger')!.click();
		await tick();
	}
}

afterEach(async () => {
	// A test that held the pointer down or left it over a part lets it go.
	await commands.mouse([['up'], ['move', -1, -1]]);
	await page.viewport(390, 844);
	if (app) unmount(app);
	app = null;
	override?.remove();
	override = null;
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-theme');
	window.scrollTo(0, 0);
});

async function frames(count: number) {
	for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 3000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(30);
}

async function settled(): Promise<void> {
	await wait(50);
	await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
	await wait(500);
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

/** The colour painted under a point: every fill in the stack, from the white canvas up. */
/**
 * The elements under a point, front first. A modal makes the page inert, and
 * hit testing skips inert elements, so the page is put back under the modal
 * layers by hand: this test knows where it is.
 */
function stackAt(x: number, y: number): Element[] {
	// Once each: an element whose ::after covers the point, such as a held
	// row's hit layer, is listed again for it, and its fill paints once.
	const stack = [...new Set(document.elementsFromPoint(x, y))];
	const page = document.querySelector('.tone-page');
	if (page && !stack.includes(page)) {
		const box = page.getBoundingClientRect();
		if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) {
			const body = stack.indexOf(document.body);
			stack.splice(body < 0 ? stack.length : body, 0, page);
		}
	}
	return stack;
}

/** The colour of a gradient of one colour, such as the veil the Alert lays over its glass, or null. */
function solidGradient(image: string): Rgba | null {
	// The colour layer of a background shorthand reads back as a trailing none.
	const match = /^linear-gradient\((rgba?\([^)]*\)|color\([^)]*\)), \1\)(, none)*$/.exec(image.trim());
	return match ? channels(match[1]!) : null;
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
	for (const element of stack) {
		// The ::backdrop paints under the dialog and over everything outside it.
		if (!dimmed && !host!.contains(element)) {
			dimmed = true;
			const [r, g, b, a] = channels(getComputedStyle(host!, '::backdrop').backgroundColor);
			if (a > 0) layers.push([r, g, b, a]);
		}
		const style = getComputedStyle(element);
		const opacity = Number.parseFloat(style.opacity);
		// The background image paints over the background colour.
		const veil = solidGradient(style.backgroundImage);
		if (veil && veil[3] * opacity > 0) layers.push([veil[0], veil[1], veil[2], veil[3] * opacity]);
		const [r, g, b, a] = channels(style.backgroundColor);
		const alpha = a * opacity;
		if (alpha > 0) layers.push([r, g, b, alpha]);
		if (alpha >= 1) break;
	}
	let base = [255, 255, 255];
	for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0]! * (1 - a), g * a + base[1]! * (1 - a), b * a + base[2]! * (1 - a)];
	return base;
}

function textContrast(selector: string): number {
	const text = document.querySelector<HTMLElement>(selector)!;
	expect(text, selector).not.toBeNull();
	const box = text.getBoundingClientRect();
	const colour = channels(getComputedStyle(text).color);
	return contrast(colour, paintedAt(box.left + box.width / 2, box.top + box.height / 2));
}

const CASES: [Scene, string, string[]][] = [
	['nav', 'header.navigation-bar', ['.nav-title-compact']],
	['sheet', '.sheet-container', ['.sheet-title', '.sheet-text']],
	['sheet-small', '.sheet-container', ['.sheet-title']],
	['popover', '.glass-popover-panel', ['.glass-popover-title', '.popover-text']],
	['alert', '.glass-alert', ['.glass-alert-title', '.glass-alert-message', '.glass-alert-button.destructive', '.glass-alert-button:not(.destructive)']],
	[
		'action-sheet',
		'.glass-action-sheet',
		['.glass-action-sheet-title', '.glass-action-sheet-message', '.glass-action-sheet-button.destructive', '.glass-action-sheet-button:not(.destructive):not(.cancel)', '.glass-action-sheet-button.cancel']
	],
	[
		'action-sheet-anchored',
		'.glass-action-sheet-group',
		['.glass-action-sheet-title', '.glass-action-sheet-message', '.glass-action-sheet-button.destructive', '.glass-action-sheet-button:not(.destructive):not(.cancel)']
	],
	[
		'menu',
		'.glass-menu-panel',
		['.menu-section-title', '.glass-menu-panel > .menu-section .menu-item:not(.destructive)', '.menu-submenu-trigger', '.menu-submenu-panel .menu-item', '.menu-item.destructive']
	]
];

/** The destructive label of each surface that has one, which must stay red where a red holds. */
const DESTRUCTIVE: Partial<Record<Scene, string>> = {
	alert: '.glass-alert-button.destructive',
	'action-sheet': '.glass-action-sheet-button.destructive',
	'action-sheet-anchored': '.glass-action-sheet-button.destructive',
	menu: '.menu-item.destructive'
};

describe.each(SETTINGS)('adaptive tone on the navigation bar and the floating surfaces, $theme theme over $page, fill $fill', (setting) => {
	for (const [scene, surfaceSelector, texts] of CASES) {
		it(`${scene}: is toned for the backdrop, and its text holds 4.5:1`, async () => {
			await render(scene, setting);
			let surface: HTMLElement | null = null;
			// Bounded well above the few frames it takes, for a loaded CI machine.
			await until(() => {
				surface = document.querySelector<HTMLElement>(surfaceSelector);
				return !!surface?.hasAttribute('data-glass-tone');
			}, 15000);
			expect(surface, `${surfaceSelector} was never toned`).not.toBeNull();
			const expected = scene === 'nav' ? setting.pageTone : setting.tone;
			if (expected) expect(surface!.getAttribute('data-glass-tone')).toBe(expected);
			await settled();
			// The tone is checked again as the dimmed backdrop finishes fading in.
			// Wait, bounded, for the settled state, then hold every text to it.
			await until(() => texts.every((selector) => textContrast(selector) >= 4.5), 3000);
			for (const selector of texts) expect(textContrast(selector), selector).toBeGreaterThanOrEqual(4.5);
			// The destructive label stays recognisably red under the light tone,
			// where a dark red holds on its light capsule: red well above green
			// and blue. (Under the dark tone only a near white can hold on a mid
			// grey capsule.)
			const destructive = DESTRUCTIVE[scene];
			if (destructive && surface!.getAttribute('data-glass-tone') === 'light') {
				const [r, g, b] = channels(getComputedStyle(document.querySelector(destructive)!).color);
				// As on the Alert: under the light tone the destructive label stays
				// clearly red. The menu's label sits on its glass, so over a mid grey
				// the menu veils its glass until it does.
				expect(r! - Math.max(g!, b!), 'the destructive label is not red').toBeGreaterThanOrEqual(60);
			}
			// Chromium paints the sheet, blur and all, in a screenshot: hold the
			// body text to the pixels too, not only to the computed fills.
			if (scene === 'sheet' && /Chrome\//.test(navigator.userAgent)) {
				const painted = await paintedColour(document.querySelector<HTMLElement>('.sheet-patch')!);
				const colour = channels(getComputedStyle(document.querySelector('.sheet-text')!).color);
				expect(contrast(colour, painted), 'painted sheet').toBeGreaterThanOrEqual(4.5);
			}
			// The same for the alert: its glass, read where no text is, under its
			// title, and a plain button's capsule under its label. The capsule is
			// visibly lighter than the glass.
			if (scene === 'alert' && /Chrome\//.test(navigator.userAgent)) {
				const glass = await commonColour(document.querySelector<HTMLElement>('.glass-alert-text')!);
				const button = document.querySelector<HTMLElement>('.glass-alert-button:not(.destructive)')!;
				const capsule = await commonColour(button);
				const title = channels(getComputedStyle(document.querySelector('.glass-alert-title')!).color);
				const label = channels(getComputedStyle(button).color);
				expect(contrast(title, glass), 'painted alert glass').toBeGreaterThanOrEqual(4.5);
				expect(contrast(label, capsule), 'painted capsule').toBeGreaterThanOrEqual(4.5);
				if (document.querySelector('.glass-alert')?.getAttribute('data-glass-tone') === 'dark') {
					expect(luminance(capsule)).toBeGreaterThan(luminance(glass));
				}
			}
			// The same for the action sheet and the menu: the painted glass under
			// the header or a row, and the painted capsule under each sheet label.
			if ((scene === 'action-sheet' || scene === 'action-sheet-anchored') && /Chrome\//.test(navigator.userAgent)) {
				const glass = await commonColour(document.querySelector<HTMLElement>('.glass-action-sheet-header')!);
				const title = channels(getComputedStyle(document.querySelector('.glass-action-sheet-title')!).color);
				expect(contrast(title, glass), 'painted sheet glass').toBeGreaterThanOrEqual(4.5);
				for (const selector of ['.glass-action-sheet-button.destructive', '.glass-action-sheet-button:not(.destructive):not(.cancel)']) {
					const button = document.querySelector<HTMLElement>(selector)!;
					const capsule = await commonColour(button);
					expect(contrast(channels(getComputedStyle(button).color), capsule), `painted ${selector}`).toBeGreaterThanOrEqual(4.5);
				}
			}
			if (scene === 'menu' && /Chrome\//.test(navigator.userAgent)) {
				for (const selector of ['.menu-item.destructive', '.menu-submenu-panel .menu-item']) {
					const row = document.querySelector<HTMLElement>(selector)!;
					const under = await commonColour(row);
					expect(contrast(channels(getComputedStyle(row).color), under), `painted ${selector}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		});
	}
});

describe('the navigation bar while its scroll edge fades in', () => {
	it('takes the tone of the edge fill by the end of the fade, not at the next 500ms check', async () => {
		// The dark theme bar over a white page: dark text at rest, and light text
		// once its dark scroll edge fill has faded in over the 0.25s transition.
		await render('nav', { theme: 'dark', page: '#ffffff', fill: null });
		const bar = document.querySelector<HTMLElement>('header.navigation-bar')!;
		await until(() => bar.getAttribute('data-glass-tone') === 'light');
		expect(bar.getAttribute('data-glass-tone')).toBe('light');
		let faded = false;
		bar.addEventListener('transitionend', (event) => {
			if (event.propertyName === 'opacity') faded = true;
		});
		window.scrollTo(0, 200);
		await until(() => faded, 3000);
		expect(faded, 'the scroll edge never finished fading in').toBe(true);
		// Two frames after the fade ends: the tone was followed through it, and
		// does not wait for the 500ms check of floating surfaces.
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(bar.getAttribute('data-glass-tone')).toBe('dark');
	});
});

/** The colour that covers most of an element as painted: its fill, not its text. */
async function commonColour(element: HTMLElement): Promise<number[]> {
	const base64 = await page.screenshot({ element, base64: true, save: false });
	const image = new Image();
	image.src = `data:image/png;base64,${base64}`;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = image.width;
	canvas.height = image.height;
	const context = canvas.getContext('2d')!;
	context.drawImage(image, 0, 0);
	const { data } = context.getImageData(0, 0, image.width, image.height);
	const counts = new Map<string, number>();
	for (let i = 0; i < data.length; i += 4) {
		const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
	return top![0].split(',').map(Number);
}

/** The average colour of an element as painted, read from a screenshot of it. */
async function paintedColour(element: HTMLElement): Promise<number[]> {
	// With save off, the screenshot comes back as the base64 of a PNG.
	const base64 = await page.screenshot({ element, base64: true, save: false });
	const image = new Image();
	image.src = `data:image/png;base64,${base64}`;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = image.width;
	canvas.height = image.height;
	const context = canvas.getContext('2d')!;
	context.drawImage(image, 0, 0);
	const { data } = context.getImageData(0, 0, image.width, image.height);
	const sum = [0, 0, 0];
	for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
	return sum.map((total) => total / (data.length / 4));
}

describe('secondary text on glass over stripes finer than the blur', () => {
	it('holds 4.5:1 over the mix the blur paints', async () => {
		await render('stripes', { theme: 'dark', page: '#000000', fill: null });
		const glass = document.querySelector<HTMLElement>('.stripe-glass')!;
		await until(() => glass.hasAttribute('data-glass-tone'));
		expect(glass.getAttribute('data-glass-tone')).toBe('dark');
		await settled();
		const [r, g, b, a] = channels(getComputedStyle(document.querySelector('.stripe-secondary')!).color);
		const over = (under: number[]) => [r! * a! + under[0]! * (1 - a!), g! * a! + under[1]! * (1 - a!), b! * a! + under[2]! * (1 - a!)];
		// As modelled: the glass fill over the stripes' even mix of black and white.
		const [fr, fg, fb, fa] = channels(getComputedStyle(glass).backgroundColor);
		const mixed = [fr, fg, fb].map((c) => c! * fa! + 127.5 * (1 - fa!));
		expect(contrast(over(mixed), mixed)).toBeGreaterThanOrEqual(4.5);
		// Chromium paints the blur in the screenshot: hold to the painted glass too.
		if (/Chrome\//.test(navigator.userAgent)) {
			const painted = await paintedColour(document.querySelector<HTMLElement>('.stripe-patch')!);
			expect(contrast(over(painted), painted)).toBeGreaterThanOrEqual(4.5);
		}
	});
});

describe('the navigation bar through its scroll edge fade', () => {
	it('follows the edge fill while the fade runs: held at 80%, the tone flips within two frames', async () => {
		await render('nav', { theme: 'dark', page: '#ffffff', fill: null });
		const bar = document.querySelector<HTMLElement>('header.navigation-bar')!;
		await until(() => bar.getAttribute('data-glass-tone') === 'light');
		expect(bar.getAttribute('data-glass-tone')).toBe('light');
		window.scrollTo(0, 200);
		// The edge fades in on ::before. Find that transition and hold it.
		let fade: Animation | undefined;
		await until(() => {
			fade = bar
				.getAnimations({ subtree: true })
				.find((animation) => animation instanceof CSSTransition && animation.transitionProperty === 'opacity');
			return fade !== undefined;
		});
		expect(fade, 'the scroll edge never started to fade in').toBeDefined();
		// Held at its start, with every check the scroll queued run and done:
		// the bare page, black text.
		fade!.pause();
		fade!.currentTime = 0;
		await frames(6);
		expect(bar.getAttribute('data-glass-tone')).toBe('light');
		// The page reports itself hidden, which stops the 500ms check of
		// floating glass, so nothing but a check that follows the fade runs.
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
		try {
			// At 80% the edge fill is past the point where white text holds.
			const duration = Number(fade!.effect!.getComputedTiming().duration);
			fade!.currentTime = duration * 0.8;
			await frames(2);
			expect(fade!.playState).toBe('paused');
			expect(bar.getAttribute('data-glass-tone')).toBe('dark');
		} finally {
			Reflect.deleteProperty(document, 'visibilityState');
			document.dispatchEvent(new Event('visibilitychange'));
			fade!.finish();
		}
	});
});

describe('the Alert destructive label with a page colour of its own', () => {
	it.each(['dark', 'light'] as const)('%s theme: a page --color-danger-text wins over the measured danger text', async (theme) => {
		await render('alert', { theme, page: theme === 'dark' ? '#000000' : '#ffffff', fill: null });
		const style = document.createElement('style');
		style.textContent = ':root:root { --color-danger-text: #ff00ff; }';
		document.head.append(style);
		try {
			const alert = document.querySelector<HTMLElement>('.glass-alert')!;
			await until(() => alert.hasAttribute('data-glass-tone-danger'), 8000);
			expect(alert.hasAttribute('data-glass-tone-danger')).toBe(true);
			expect(channels(getComputedStyle(document.querySelector('.glass-alert-button.destructive')!).color).slice(0, 3)).toEqual([255, 0, 255]);
		} finally {
			style.remove();
		}
	});
});

describe('page theming on a toned Alert', () => {
	it("keeps the page's own --glass-highlight on the capsules of an alert toned for the theme", async () => {
		await render('alert', { theme: 'light', page: '#ffffff', fill: null });
		const style = document.createElement('style');
		style.textContent = ':root:root { --glass-highlight: rgb(200, 255, 200); }';
		document.head.append(style);
		try {
			const alert = document.querySelector<HTMLElement>('.glass-alert')!;
			await until(() => alert.getAttribute('data-glass-tone') === 'light', 8000);
			expect(alert.getAttribute('data-glass-tone')).toBe('light');
			const button = document.querySelector('.glass-alert-button:not(.destructive)')!;
			expect(channels(getComputedStyle(button).backgroundColor).slice(0, 3)).toEqual([200, 255, 200]);
		} finally {
			style.remove();
		}
	});

	it("keeps the page's own --glass-danger-text-strength where it holds 4.5:1", async () => {
		await render('alert', { theme: 'light', page: '#ffffff', fill: null });
		const style = document.createElement('style');
		style.textContent = ':root:root { --glass-danger-text-strength: 50%; }';
		document.head.append(style);
		try {
			const alert = document.querySelector<HTMLElement>('.glass-alert')!;
			await until(() => alert.getAttribute('data-glass-tone-danger') === '50', 8000);
			expect(alert.getAttribute('data-glass-tone-danger')).toBe('50');
		} finally {
			style.remove();
		}
	});
});

describe('Glass inside a toned menu', () => {
	it.each(['dark', 'light'] as const)('%s theme: takes none of the menu private tone values, so it is measured as plain glass', async (theme) => {
		// A mid grey page, where the menu itself veils its glass to keep its red.
		await render('menu-glass', { theme, page: '#808080', fill: 'rgba(128, 128, 128, 0.5)' });
		const panel = document.querySelector<HTMLElement>('.glass-menu-panel')!;
		const glass = document.querySelector<HTMLElement>('.menu-glass')!;
		await until(() => panel.hasAttribute('data-glass-tone') && glass.hasAttribute('data-glass-tone'), 15000);
		await settled();
		expect(panel.hasAttribute('data-glass-tone-danger')).toBe(true);
		const style = getComputedStyle(glass);
		for (const name of [
			'--_glass-tone-keep-red',
			'--_glass-tone-label-fill-light',
			'--_glass-tone-label-fill-dark',
			'--_glass-tone-danger-strength-light',
			'--_glass-tone-danger-strength-dark',
			'--_glass-tone-veil',
			'--_glass-tone-danger-mix'
		]) {
			expect(style.getPropertyValue(name).trim(), name).toBe('');
		}
		// So it is measured as plain glass: no danger step and no veil.
		expect(glass.hasAttribute('data-glass-tone-danger')).toBe(false);
		expect(glass.hasAttribute('data-glass-tone-veil')).toBe(false);
	});
});

/**
 * Parts placed on toned glass by the page, rather than drawn by the surface:
 * a plain List's rows on a Glass or a Sheet, and a plain Button in the
 * navigation bar. They must follow the tone, not the theme, at rest, under
 * the pointer and while held, over every backdrop above. Text needs 4.5:1,
 * a glyph 3:1.
 */
interface PlacedTarget {
	/** The control the pointer hovers and presses. */
	control: string;
	/** The element whose colour is measured. */
	label: string;
	glyph?: boolean;
	/** Measure the control's border against the glass around it instead, at 3:1. */
	border?: boolean;
}

const ROW = '.list-row.interactive';
const ROW_TARGETS: PlacedTarget[] = [
	{ control: ROW, label: `${ROW} .row-title` },
	{ control: ROW, label: `${ROW} .row-subtitle` },
	{ control: ROW, label: `${ROW} svg`, glyph: true },
	{ control: '.list-row:not(.interactive)', label: '.list-row:not(.interactive) .row-title' },
	{ control: '.list-row:not(.interactive)', label: '.list-row:not(.interactive) .row-trailing' }
];

/** The scene, the surface that takes the tone, whether it follows the bare page, and its targets. */
const BUTTON_TARGETS: PlacedTarget[] = ['plain', 'outlined', 'tinted'].flatMap((variant) =>
	[`.placed-${variant}`, `.placed-${variant}-destructive`].flatMap((selector) => [
		{ control: selector, label: selector },
		...(variant === 'outlined' ? [{ control: selector, label: selector, border: true }] : [])
	])
);

const PLACED: [Scene, string, 'page' | 'fill', PlacedTarget[]][] = [
	[
		'nav-button',
		'header.navigation-bar',
		'page',
		[
			{ control: '.nav-plain-button', label: '.nav-plain-button' },
			{ control: '.nav-destructive-button', label: '.nav-destructive-button' }
		]
	],
	['glass-list', '.list-glass', 'page', ROW_TARGETS],
	['sheet-list', '.sheet-container', 'fill', ROW_TARGETS],
	['glass-buttons', '.buttons-glass', 'page', BUTTON_TARGETS],
	['sheet-buttons', '.sheet-container', 'fill', BUTTON_TARGETS]
];

const ENGINE = /Firefox\//.test(navigator.userAgent) ? 'firefox' : /Chrome\//.test(navigator.userAgent) ? 'chromium' : 'webkit';

/** The label's colour as painted over a colour: its own alpha and the opacity of it and every ancestor. */
function paintedLabel(label: Element, under: number[]): number[] {
	const [r, g, b, a] = channels(getComputedStyle(label).color);
	let alpha = a;
	for (let element: Element | null = label; element; element = element.parentElement) alpha *= Number.parseFloat(getComputedStyle(element).opacity);
	return [r * alpha + under[0]! * (1 - alpha), g * alpha + under[1]! * (1 - alpha), b * alpha + under[2]! * (1 - alpha)];
}

function labelContrast(selector: string): number {
	const label = document.querySelector<HTMLElement>(selector)!;
	const box = label.getBoundingClientRect();
	const under = paintedAt(box.left + box.width / 2, box.top + box.height / 2);
	return contrast(paintedLabel(label, under), under);
}

/** A control's border against the glass just outside it. */
function borderContrast(selector: string): number {
	const control = document.querySelector<HTMLElement>(selector)!;
	const box = control.getBoundingClientRect();
	const outside = paintedAt(box.left - 2, box.top + box.height / 2);
	const [r, g, b, a] = channels(getComputedStyle(control).borderLeftColor);
	const border = [r * a + outside[0]! * (1 - a), g * a + outside[1]! * (1 - a), b * a + outside[2]! * (1 - a)];
	return contrast(border, outside);
}

const measurePlaced = (target: PlacedTarget) => (target.border ? borderContrast(target.label) : labelContrast(target.label));

describe.each(SETTINGS)('parts a page places on toned glass, $theme theme over $page, fill $fill', (setting) => {
	for (const [scene, surfaceSelector, follows, targets] of PLACED) {
		it(`${scene}: every label follows the tone, at rest, under the pointer and while held`, async () => {
			await render(scene, setting);
			await until(() => !!document.querySelector(surfaceSelector)?.hasAttribute('data-glass-tone'), 15000);
			const surface = document.querySelector<HTMLElement>(surfaceSelector)!;
			expect(surface.hasAttribute('data-glass-tone'), `${surfaceSelector} was never toned`).toBe(true);
			const expected = follows === 'page' ? setting.pageTone : setting.tone;
			if (expected) expect(surface.getAttribute('data-glass-tone')).toBe(expected);
			await settled();
			const tone = surface.getAttribute('data-glass-tone');
			for (const target of targets) {
				const label = document.querySelector(target.label);
				expect(label, target.label).not.toBeNull();
				const box = document.querySelector<HTMLElement>(target.control)!.getBoundingClientRect();
				await commands.mouse([['move', -1, -1]]);
				await settled();
				const rest = measurePlaced(target);
				await commands.mouse([['move', box.left + box.width / 2, box.top + box.height / 2]]);
				await settled();
				const hover = measurePlaced(target);
				await commands.mouse([['down']]);
				await settled();
				const pressed = measurePlaced(target);
				// Released over the control: Firefox keeps :active on a press let go off the page.
				await commands.mouse([['up'], ['move', -1, -1]]);
				console.log(
					`PLACED ${ENGINE} | ${setting.theme} ${setting.page} ${setting.fill ?? 'theme fill'} | ${scene} ${target.label}${target.border ? ' border' : ''} | tone ${tone} | rest ${rest.toFixed(2)} hover ${hover.toFixed(2)} pressed ${pressed.toFixed(2)}`
				);
				const floor = target.glyph || target.border ? 3 : 4.5;
				expect.soft(rest, `${target.label} at rest`).toBeGreaterThanOrEqual(floor);
				expect.soft(hover, `${target.label} hovered`).toBeGreaterThanOrEqual(floor);
				expect.soft(pressed, `${target.label} pressed`).toBeGreaterThanOrEqual(floor);
			}
			// Each target takes about two seconds: three states, each settled.
		}, 60000);
	}
});

/**
 * More contrast and reduced transparency keep the parts above on the tone
 * their glass takes, over a page that does not suit the theme. Forced colours
 * turn the tone off, so the system colours apply.
 */
describe.each([
	['data-contrast', 'more'],
	['data-reduced-transparency', 'true']
])('parts a page places on toned glass with %s="%s"', (attribute, value) => {
	const settings = [SETTINGS[1]!, SETTINGS[4]!];
	for (const setting of settings) {
		for (const [scene, surfaceSelector, , targets] of PLACED) {
			it(`${scene}, ${setting.theme} theme over ${setting.page}: every label holds at rest`, async () => {
				document.documentElement.setAttribute(attribute, value);
				try {
					await render(scene, setting);
					await until(() => !!document.querySelector(surfaceSelector)?.hasAttribute('data-glass-tone'), 15000);
					expect(document.querySelector(surfaceSelector)!.hasAttribute('data-glass-tone'), `${surfaceSelector} was never toned`).toBe(true);
					await settled();
					for (const target of targets) {
						expect(measurePlaced(target), target.label).toBeGreaterThanOrEqual(target.glyph || target.border ? 3 : 4.5);
					}
				} finally {
					document.documentElement.removeAttribute(attribute);
				}
			});
		}
	}
});

describe('parts a page places on glass under forced colours', () => {
	afterEach(async () => {
		await commands.forcedColors('none');
	});

	for (const [scene, surfaceSelector, , targets] of PLACED) {
		it(`${scene}: the glass is not toned and the labels take the system colours`, async () => {
			await commands.forcedColors('active');
			// WebKit matches the query but paints authored colours, as Safari has no forced colours.
			const red = document.createElement('span');
			red.style.color = 'rgb(255, 0, 0)';
			document.body.append(red);
			const forced = matchMedia('(forced-colors: active)').matches && getComputedStyle(red).color !== 'rgb(255, 0, 0)';
			red.remove();
			if (!forced) return;
			await render(scene, SETTINGS[1]!);
			await settled();
			expect(document.querySelector(surfaceSelector)!.hasAttribute('data-glass-tone')).toBe(false);
			const probe = document.createElement('span');
			document.body.append(probe);
			const system = (name: string) => {
				probe.style.color = name;
				return getComputedStyle(probe).color;
			};
			const allowed = ['CanvasText', 'ButtonText', 'LinkText', 'GrayText'].map(system);
			// A glyph is painted with its stroke, which an SVG keeps as authored
			// unless SymbolImage hands it the system colour.
			for (const target of targets.filter((t) => !t.border)) {
				const style = getComputedStyle(document.querySelector(target.label)!);
				expect(allowed, target.label).toContain(target.glyph ? style.stroke : style.color);
			}
		});
	}
});

describe('a destructive plain Button in a toned navigation bar', () => {
	it.each(['dark', 'light'] as const)('%s theme: keeps its own danger text, not the accent the bar measured', async (theme) => {
		await render('nav-button', { theme, page: theme === 'dark' ? '#000000' : '#ffffff', fill: null });
		const bar = document.querySelector<HTMLElement>('header.navigation-bar')!;
		await until(() => bar.hasAttribute('data-glass-tone-accent'), 15000);
		expect(bar.hasAttribute('data-glass-tone-accent')).toBe(true);
		await settled();
		const [r, g, b] = channels(getComputedStyle(document.querySelector('.nav-destructive-button')!).color);
		expect(r, 'the destructive label is not red').toBeGreaterThan(Math.max(g!, b!) + 30);
	});
});


describe('a plain Button in a toned bar inside a wrapper with its own accent', () => {
	it.each([SETTINGS[1]!, SETTINGS[3]!])('$theme theme over $page: keeps that accent, as on the bare page', async (setting) => {
		await render('local-accent', setting);
		const bar = document.querySelector<HTMLElement>('header.navigation-bar')!;
		await until(() => bar.hasAttribute('data-glass-tone-accent'), 15000);
		expect(bar.hasAttribute('data-glass-tone-accent')).toBe(true);
		await settled();
		const colour = (selector: string) => getComputedStyle(document.querySelector(selector)!).color;
		// Set inline, and from a stylesheet on a wrapper marked glass-accent-scope.
		expect(colour('.bar-inline-accent')).toBe(colour('.bare-inline-accent'));
		expect(colour('.bar-scope-accent')).toBe(colour('.bare-scope-accent'));
		// The bar's own accent text, measured for the bar's accent, is not it.
		expect(colour('.bar-inline-accent')).not.toBe(getComputedStyle(bar).getPropertyValue('--glass-fg-accent'));
	});
});

