/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { userEvent, cdp, page } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import GlassHarness from './GlassHarness.svelte';
import { syncAccessibilityPreferences } from '$lib';

type Scene = 'sheet' | 'sheet-flush' | 'sheet-nonmodal' | 'action-sheet' | 'action-sheet-anchored' | 'alert' | 'popover' | 'glass-in-glass' | 'buttons' | 'swipe' | 'tone';

let app: ReturnType<typeof mount> | null = null;

async function render(scene: Scene) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(GlassHarness, { target, props: { scene } });
	flushSync();
	await tick();
	return target;
}

afterEach(async () => {
	await page.viewport(390, 844);
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	document.body.removeAttribute('style');
	for (const name of ['data-reduced-transparency', 'data-theme', 'data-contrast']) {
		document.documentElement.removeAttribute(name);
	}
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `check` holds, or gives up after `timeout` ms. */
async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(50);
}

/** Waits for every animation in the document to finish, so nothing is mid fade. */
async function settled(): Promise<void> {
	await wait(50);
	await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
	// CSS transitions on the sheet run 0.4s.
	await wait(500);
}

const userAgent = navigator.userAgent;
const isChromium = /Chrome\//.test(userAgent);

/**
 * Why an element is a backdrop root for the elements inside it (Filter
 * Effects 2): a filter, an opacity under 1, a mask, a clip-path, a
 * backdrop-filter or a blend mode. Null when it is none of these. A
 * backdrop-filter inside such an element blurs only what that element paints,
 * not the page behind it.
 */
function backdropRootReason(element: Element): string | null {
	const style = getComputedStyle(element);
	const backdrop = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
	if (backdrop && backdrop !== 'none') return `backdrop-filter: ${backdrop}`;
	if (style.filter && style.filter !== 'none') return `filter: ${style.filter}`;
	if (Number.parseFloat(style.opacity) < 1) return `opacity: ${style.opacity}`;
	const mask = style.maskImage || style.getPropertyValue('-webkit-mask-image');
	if (mask && mask !== 'none') return `mask-image: ${mask}`;
	if (style.clipPath && style.clipPath !== 'none') return `clip-path: ${style.clipPath}`;
	if (style.mixBlendMode && style.mixBlendMode !== 'normal') return `mix-blend-mode: ${style.mixBlendMode}`;
	return null;
}

/** The ancestors of `element`, up to and not including the root element, that are backdrop roots. */
function backdropRootAncestors(element: Element): string[] {
	const found: string[] = [];
	for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
		const reason = backdropRootReason(node);
		if (reason) found.push(`${node.tagName.toLowerCase()}.${[...node.classList].join('.')} (${reason})`);
	}
	return found;
}

/** Whether the element, or its ::before, carries a backdrop-filter that blurs. */
function blurs(element: Element, pseudo: string | null = null): boolean {
	const style = getComputedStyle(element, pseudo);
	if (pseudo && style.content === 'none') return false;
	// No box, nothing painted: a centred ActionSheet's groups are display: contents.
	if (style.display === 'none' || style.display === 'contents') return false;
	const value = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
	return !!value && value !== 'none' && !/^blur\(0px\)/.test(value);
}

/** Every element in the document that paints a blur of its own, or through its ::before. */
function blurLayers(): Element[] {
	return [...document.querySelectorAll('body *')].filter((element) => blurs(element) || blurs(element, '::before'));
}

describe('nested glass keeps its blur', () => {
	for (const scene of ['sheet', 'sheet-flush', 'sheet-nonmodal'] as const) {
		it(`${scene}: the sheet's blur is not inside another backdrop root`, async () => {
			await render(scene);
			const sheet = document.querySelector<HTMLElement>('.sheet-container')!;
			await until(() => Math.abs(sheet.getBoundingClientRect().top - window.innerHeight / 2) < 2);
			await settled();
			expect(blurs(sheet)).toBe(true);
			expect(backdropRootAncestors(sheet)).toEqual([]);
			// The backdrop is drawn under the sheet, not around it.
			const backdrop = document.querySelector<HTMLElement>('.sheet-backdrop')!;
			expect(backdrop.contains(sheet)).toBe(false);
		});
	}

	it('sheet: a press on the backdrop above the sheet still closes it, and Tab stays in the sheet', async () => {
		await render('sheet');
		const sheet = document.querySelector<HTMLElement>('.sheet-container')!;
		await until(() => Math.abs(sheet.getBoundingClientRect().top - window.innerHeight / 2) < 2);
		await settled();
		// The page behind is inert, the backdrop beside the sheet is not.
		expect(document.querySelector('.stage')!.closest('[inert]')).not.toBeNull();
		expect(document.querySelector('.sheet-backdrop')!.closest('[inert]')).toBeNull();
		// Tab wraps inside the sheet.
		for (let i = 0; i < 6; i++) {
			await userEvent.keyboard('{Tab}');
			expect(sheet.contains(document.activeElement)).toBe(true);
		}
		const hit = document.elementFromPoint(window.innerWidth / 2, 40);
		expect(hit?.classList.contains('sheet-backdrop')).toBe(true);
		(hit as HTMLElement).click();
		await tick();
		expect(sheet.dataset.sheetState).toBe('closing');
		await until(() => document.querySelector('.sheet-container') === null);
		expect(document.querySelector('.stage')!.closest('[inert]')).toBeNull();
	});

	it('sheet: the backdrop paints under the sheet and the sheet over it', async () => {
		await render('sheet');
		const sheet = document.querySelector<HTMLElement>('.sheet-container')!;
		await until(() => Math.abs(sheet.getBoundingClientRect().top - window.innerHeight / 2) < 2);
		await settled();
		const box = sheet.getBoundingClientRect();
		expect(sheet.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 80))).toBe(true);
		expect(document.elementFromPoint(box.left + box.width / 2, box.top - 40)?.classList.contains('sheet-backdrop')).toBe(true);
	});

	for (const scene of ['action-sheet', 'action-sheet-anchored', 'alert', 'popover', 'glass-in-glass'] as const) {
		it(`${scene}: no blur layer sits inside another backdrop root once shown`, async () => {
			if (scene === 'action-sheet-anchored') await page.viewport(1024, 844);
			await render(scene);
			await settled();
			if (scene === 'action-sheet-anchored') {
				expect(document.querySelector('.glass-action-sheet.anchored')).not.toBeNull();
			}
			const layers = blurLayers();
			expect(layers.length).toBeGreaterThan(0);
			for (const layer of layers) expect(backdropRootAncestors(layer), layer.className).toEqual([]);
		});
	}
});

describe('reduced transparency', () => {
	it('glass buttons keep no blur on any layer under data-reduced-transparency', async () => {
		document.documentElement.setAttribute('data-reduced-transparency', 'true');
		await render('buttons');
		const probes = [...document.querySelectorAll('.probe')];
		expect(probes.length).toBe(4);
		for (const probe of probes) {
			for (const pseudo of [null, '::before', '::after']) {
				const style = getComputedStyle(probe, pseudo);
				const value = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
				expect(value === '' || value === 'none', `${probe.className} ${pseudo}`).toBe(true);
			}
		}
	});

	it.runIf(isChromium)('glass buttons keep no blur on any layer under the media query', async () => {
		await cdp().send('Emulation.setEmulatedMedia', {
			features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }]
		});
		try {
			expect(matchMedia('(prefers-reduced-transparency: reduce)').matches).toBe(true);
			await render('buttons');
			for (const probe of document.querySelectorAll('.probe')) {
				for (const pseudo of [null, '::before', '::after']) {
					expect(getComputedStyle(probe, pseudo).backdropFilter, `${probe.className} ${pseudo}`).toBe('none');
				}
			}
		} finally {
			await cdp().send('Emulation.setEmulatedMedia', { features: [] });
		}
	});

	it('syncAccessibilityPreferences leaves a set attribute alone where the engine has no such media query', () => {
		const supported =
			matchMedia('(prefers-reduced-transparency: reduce)').matches ||
			matchMedia('(prefers-reduced-transparency: no-preference)').matches;
		document.documentElement.setAttribute('data-reduced-transparency', 'true');
		const stop = syncAccessibilityPreferences();
		try {
			if (supported) {
				// Chromium answers the query, and nothing asks for reduced transparency here.
				expect(document.documentElement.hasAttribute('data-reduced-transparency')).toBe(false);
			} else {
				// WebKit and Firefox do not: the page's own setting stays.
				expect(document.documentElement.getAttribute('data-reduced-transparency')).toBe('true');
			}
		} finally {
			stop();
		}
	});
});

describe('swipe actions from the keyboard', () => {
	/** Tabs `count` times and lists the class of each focused element. */
	async function tabs(count: number, shift = false): Promise<string[]> {
		const seen: string[] = [];
		for (let i = 0; i < count; i++) {
			await userEvent.keyboard(shift ? '{Shift>}{Tab}{/Shift}' : '{Tab}');
			const active = document.activeElement as HTMLElement | null;
			seen.push(active === document.body || !active ? 'body' : active.className.split(' ').find((name) => /^(pin|delete|unread|list-row|before-list|after-list)$/.test(name)) ?? active.className);
		}
		return seen;
	}

	it('Tab from the row reaches its actions, and Shift+Tab comes back, with the engine defaults', async () => {
		await render('swipe');
		document.querySelector<HTMLElement>('.list-row')!.focus();
		expect(document.activeElement?.classList.contains('list-row')).toBe(true);
		const forward = await tabs(2);
		expect(forward).toEqual(['pin', 'delete']);
		// Focus inside the trailing strip opens it.
		expect(document.querySelector('.swipe-row')!.getAttribute('data-swipe-state')).toBe('open');
		const back = await tabs(3, true);
		expect(back).toEqual(['pin', 'list-row', 'unread']);
	});

	it('gives back the tabindex it added when the row goes', async () => {
		await render('swipe');
		const pin = document.querySelector<HTMLElement>('.pin')!;
		expect(pin.getAttribute('tabindex')).toBe('0');
		if (app) unmount(app);
		app = null;
		expect(pin.hasAttribute('tabindex')).toBe(false);
	});
});

describe('adaptive tone follows the fill the engine paints', () => {
	function channels(colour: string): number[] {
		const parts = colour.match(/[\d.]+/g)!.map(Number);
		// color(srgb r g b / a) is 0 to 1, rgb() and rgba() are 0 to 255.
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

	// 0.3 is the default dark fill. 0.55 is a heavier one a page sets for an
	// engine, as the showcase does for WebKit, which paints a mid grey over a
	// light backdrop: the tone must read it from the computed style.
	for (const fill of [0.3, 0.55]) {
		for (const more of [false, true]) {
			it(`holds 4.5:1 over a light backdrop in the dark theme, fill ${fill}${more ? ', more contrast' : ''}`, async () => {
				document.documentElement.setAttribute('data-theme', 'dark');
				if (more) document.documentElement.setAttribute('data-contrast', 'more');
				const override = document.createElement('style');
				// Outranks the library's more contrast value, as the showcase rule does.
				override.textContent = `:root:root:root { --glass-opacity: ${fill}; }`;
				document.head.append(override);
				try {
					await render('tone');
					const surface = document.querySelector<HTMLElement>('.tone-glass')!;
					await until(() => surface.hasAttribute('data-glass-tone'));
					await settled();
					const [r, g, b, a] = channels(getComputedStyle(surface).backgroundColor);
					expect(a).toBeCloseTo(fill, 2);
					const stage = channels(getComputedStyle(document.querySelector('.tone-stage')!).backgroundColor);
					const painted = [0, 1, 2].map((i) => [r, g, b][i]! * a! + stage[i]! * (1 - a!));
					const text = channels(getComputedStyle(document.querySelector('.tone-title')!).color);
					expect(contrast(text, painted)).toBeGreaterThanOrEqual(4.5);
				} finally {
					override.remove();
				}
			});
		}
	}
});
