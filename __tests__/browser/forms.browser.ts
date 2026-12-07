/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import FormsHarness from './FormsHarness.svelte';

type Scene = 'page' | 'glass-search' | 'glass-search-light' | 'glass-search-disabled' | 'glass-picker-light' | 'glass-picker-dark';

let app: ReturnType<typeof mount> | null = null;
let log: string[] = [];

async function render(scene: Scene) {
	const target = document.createElement('div');
	document.body.append(target);
	log = [];
	app = mount(FormsHarness, { target, props: { scene, log } });
	flushSync();
	await tick();
	return target;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	for (const name of ['data-reduced-transparency', 'data-reduced-motion', 'data-theme', 'data-contrast']) {
		document.documentElement.removeAttribute(name);
	}
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `check` holds, or gives up after `timeout` ms. */
async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(50);
}

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** A computed colour as 0 to 255 channels and an alpha. */
function channels(colour: string): number[] {
	const parts = colour.match(/[\d.]+/g)!.map(Number);
	// color(srgb r g b / a) is 0 to 1, rgb() and rgba() are 0 to 255.
	if (colour.startsWith('color(')) return [parts[0]! * 255, parts[1]! * 255, parts[2]! * 255, parts[3] ?? 1];
	return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
}

/** `top` painted over the opaque `under`. */
function over(top: number[], under: number[]): number[] {
	const a = top[3] ?? 1;
	return [0, 1, 2].map((i) => top[i]! * a + under[i]! * (1 - a));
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

/** The contrast of an element's text, or of a pseudo element's, over `under`. */
function textContrast(element: Element, under: number[], pseudo: string | null = null): number {
	return contrast(over(channels(getComputedStyle(element, pseudo).color), under), under);
}

/** Why an element makes the blur inside it see only itself, or null. */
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

function backdropRootAncestors(element: Element): string[] {
	const found: string[] = [];
	for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
		const reason = backdropRootReason(node);
		if (reason) found.push(`${node.tagName.toLowerCase()}.${[...node.classList].join('.')} (${reason})`);
	}
	return found;
}

/** The blur the glass surface's backdrop layer paints, or '' for none. */
function glassBlur(surface: Element): string {
	const style = getComputedStyle(surface, '::before');
	const value = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
	return value && value !== 'none' && !/^blur\(0px\)/.test(value) ? value : '';
}

describe('form controls on the page', () => {
	it('give every control a target of at least 44px', async () => {
		await render('page');
		const targets = [
			'.probe-name .text-field-box',
			'.probe-search .search-field-box',
			'.probe-picker .picker-select',
			...[...document.querySelectorAll('.probe-stepper .stepper-button')].map((_, i) => `.probe-stepper .stepper-button:nth-of-type(${i + 1})`)
		];
		for (const selector of targets) {
			const box = $(selector).getBoundingClientRect();
			expect(box.height, selector).toBeGreaterThanOrEqual(44);
		}
		for (const button of document.querySelectorAll('.probe-stepper .stepper-button')) {
			const box = button.getBoundingClientRect();
			expect(box.width).toBeGreaterThanOrEqual(44);
			expect(box.height).toBeGreaterThanOrEqual(44);
		}
		await userEvent.click($('.probe-name input'));
		await userEvent.keyboard('Ada');
		const clear = $('.probe-name .text-field-clear').getBoundingClientRect();
		expect(clear.width).toBeGreaterThanOrEqual(44);
		expect(clear.height).toBeGreaterThanOrEqual(44);
	});

	for (const theme of ['dark', 'light'] as const) {
		it(`hold 4.5:1 for text and 3:1 for glyphs in the ${theme} theme`, async () => {
			document.documentElement.setAttribute('data-theme', theme);
			await render('page');
			const page = channels(getComputedStyle($('.page')).backgroundColor);
			const onFill = (selector: string) => over(channels(getComputedStyle($(selector)).backgroundColor), page);

			const field = onFill('.probe-name .text-field-box');
			expect(textContrast($('.probe-name .text-field-label'), page), 'label').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-name input'), field, '::placeholder'), 'placeholder').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-email input'), onFill('.probe-email .text-field-box')), 'value').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-name .text-field-help'), page), 'help').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-email .text-field-error'), page), 'error').toBeGreaterThanOrEqual(4.5);

			const search = onFill('.probe-search .search-field-box');
			expect(textContrast($('.probe-search input'), search, '::placeholder'), 'search placeholder').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-search .search-field-glyph'), search), 'magnifier').toBeGreaterThanOrEqual(3);

			const capsule = onFill('.probe-stepper .stepper-buttons');
			expect(textContrast($('.probe-stepper .stepper-value'), page), 'stepper value').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-stepper .stepper-button'), capsule), 'stepper glyph').toBeGreaterThanOrEqual(3);

			// The bare value sits on the page itself.
			expect(channels(getComputedStyle($('.probe-picker .picker-select')).backgroundColor)[3]).toBe(0);
			const value = textContrast($('.probe-picker .picker-select'), page);
			console.info(`picker value contrast, ${theme} theme: ${value.toFixed(2)}`);
			expect(value, 'picker value').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-picker .picker-glyph'), page), 'chevrons').toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-picker .picker-label'), page), 'picker label').toBeGreaterThanOrEqual(4.5);
		});
	}

	it('give the field edges 3:1 under more contrast', async () => {
		document.documentElement.setAttribute('data-contrast', 'more');
		await render('page');
		const page = channels(getComputedStyle($('.page')).backgroundColor);
		for (const [selector, edge] of [
			['.probe-name .text-field-box', 'borderTopColor'],
			['.probe-search .search-field-box', 'borderTopColor'],
			['.probe-stepper .stepper-buttons', 'borderTopColor'],
			['.probe-picker .picker-select', 'borderTopColor']
		] as const) {
			const colour = over(channels(getComputedStyle($(selector))[edge]), page);
			expect(contrast(colour, page), selector).toBeGreaterThanOrEqual(3);
		}
	});

	it('draw the shared focus ring on the right part', async () => {
		await render('page');
		await userEvent.keyboard('{Shift}');
		const ringed = (ring: string) => {
			const style = getComputedStyle($(ring));
			expect(style.outlineStyle, ring).toBe('solid');
			expect(style.outlineWidth, ring).toBe('2px');
		};
		$('.probe-name input').focus();
		ringed('.probe-name .text-field-box');
		$('.probe-search input').focus();
		ringed('.probe-search .search-field-box');
		// Tab from the search field, as a keyboard user does: the stepper's
		// buttons are out of the Tab order, so the spin button is next.
		await userEvent.keyboard('{Tab}');
		await until(() => document.activeElement?.getAttribute('role') === 'spinbutton');
		expect(document.activeElement).toBe($('.probe-stepper [role="spinbutton"]'));
		ringed('.probe-stepper .stepper-buttons');
		$('.probe-picker select').focus();
		ringed('.probe-picker select');
	});

	it('TextField: types through the binding and clears on Escape', async () => {
		await render('page');
		await userEvent.click($('.probe-name input'));
		await userEvent.keyboard('Grace');
		await until(() => $('.probe-values').textContent!.startsWith('Grace|'));
		expect($('.probe-values').textContent).toBe('Grace||2|vanilla');
		await userEvent.keyboard('{Escape}');
		await until(() => $<HTMLInputElement>('.probe-name input').value === '');
		expect($('.probe-values').textContent).toBe('||2|vanilla');
		expect(document.activeElement).toBe($('.probe-name input'));
	});

	it('TextField: Tab reaches the clear button after the input, rings it alone, and Enter clears back to the input', async () => {
		await render('page');
		await userEvent.click($('.probe-name input'));
		await userEvent.keyboard('Ada');
		await userEvent.keyboard('{Tab}');
		await until(() => document.activeElement === $('.probe-name .text-field-clear'));
		expect(document.activeElement).toBe($('.probe-name .text-field-clear'));
		expect(getComputedStyle($('.probe-name .text-field-clear')).outlineStyle).toBe('solid');
		expect(getComputedStyle($('.probe-name .text-field-box')).outlineStyle).toBe('none');
		await userEvent.keyboard('{Enter}');
		await until(() => $<HTMLInputElement>('.probe-name input').value === '');
		expect(document.activeElement).toBe($('.probe-name input'));
		expect(document.querySelector('.probe-name .text-field-clear')).toBeNull();
	});

	it('SearchField: Tab reaches the clear button, and Space clears back to the input', async () => {
		await render('page');
		await userEvent.click($('.probe-search input'));
		await userEvent.keyboard('tea{Tab}');
		await until(() => document.activeElement === $('.probe-search .search-field-clear'));
		expect(getComputedStyle($('.probe-search .search-field-clear')).outlineStyle).toBe('solid');
		await userEvent.keyboard(' ');
		await until(() => $<HTMLInputElement>('.probe-search input').value === '');
		expect(document.activeElement).toBe($('.probe-search input'));
	});

	it('TextField: the clear button empties the field and keeps focus there', async () => {
		await render('page');
		await userEvent.click($('.probe-name input'));
		await userEvent.keyboard('Ada');
		await userEvent.click($('.probe-name .text-field-clear'));
		await until(() => $<HTMLInputElement>('.probe-name input').value === '');
		expect(document.activeElement).toBe($('.probe-name input'));
	});

	it('SearchField: submits on Enter and clears on Escape', async () => {
		await render('page');
		await userEvent.click($('.probe-search input'));
		await userEvent.keyboard('tea{Enter}');
		await until(() => log.length > 0);
		expect(log).toEqual(['submit:tea']);
		await userEvent.keyboard('{Escape}');
		await until(() => $<HTMLInputElement>('.probe-search input').value === '');
		expect($('.probe-values').textContent).toBe('||2|vanilla');
	});

	it('Stepper: steps with the keys and the buttons, stopping at the bounds', async () => {
		await render('page');
		const spin = $('.probe-stepper [role="spinbutton"]');
		spin.focus();
		await userEvent.keyboard('{ArrowUp}');
		await until(() => spin.getAttribute('aria-valuenow') === '3');
		await userEvent.keyboard('{End}');
		await until(() => spin.getAttribute('aria-valuenow') === '4');
		const [minus, plus] = [...document.querySelectorAll<HTMLButtonElement>('.probe-stepper .stepper-button')];
		expect(plus!.disabled).toBe(true);
		await userEvent.click(minus!);
		await until(() => spin.getAttribute('aria-valuenow') === '3');
		expect(plus!.disabled).toBe(false);
		await userEvent.keyboard('{Home}');
		await until(() => spin.getAttribute('aria-valuenow') === '1');
		expect(minus!.disabled).toBe(true);
	});

	it('Picker: chooses through the native select', async () => {
		await render('page');
		await userEvent.selectOptions($('.probe-picker select'), 'mint');
		await until(() => $('.probe-values').textContent!.endsWith('|mint'));
		expect($('.probe-values').textContent).toBe('||2|mint');
	});

	it('animate nothing under reduced motion', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		await render('page');
		expect(getComputedStyle($('.probe-stepper .stepper-button'), '::before').transitionDuration).toBe('0s');
		expect(getComputedStyle($('.probe-picker select')).transitionDuration).toBe('0s');
		expect(getComputedStyle($('.probe-name .text-field-box')).transitionDuration).toBe('0s');
	});
});

describe('the Picker on glass', () => {
	for (const scene of ['glass-picker-light', 'glass-picker-dark'] as const) {
		it(`${scene}: the accent value holds 4.5:1 on the toned glass`, async () => {
			// The tone cross-fades the text. Reduced motion settles it at once.
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			await render(scene);
			const surface = $('.probe-glass-picker');
			await until(() => surface.hasAttribute('data-glass-tone-ready') && surface.hasAttribute('data-glass-tone-accent'));
			expect(surface.getAttribute('data-glass-tone')).toBe(scene === 'glass-picker-light' ? 'light' : 'dark');
			const stage = channels(getComputedStyle($('.stage')).backgroundColor);
			const painted = over(channels(getComputedStyle(surface).backgroundColor), stage);
			const value = textContrast($('.probe-glass-picker .picker-select'), painted);
			console.info(`picker value contrast on glass, ${scene}: ${value.toFixed(2)}`);
			expect(value).toBeGreaterThanOrEqual(4.5);
			expect(textContrast($('.probe-glass-picker .picker-glyph'), painted)).toBeGreaterThanOrEqual(4.5);
		});
	}
});

describe('the glass SearchField', () => {
	for (const scene of ['glass-search', 'glass-search-disabled'] as const) {
		it(`${scene}: blurs the page, with no backdrop root around the glass`, async () => {
			await render(scene);
			const surface = $('.probe-glass-search .glass-surface');
			expect(glassBlur(surface)).not.toBe('');
			expect(backdropRootAncestors(surface)).toEqual([]);
		});
	}

	it('drops the blur under reduced transparency', async () => {
		document.documentElement.setAttribute('data-reduced-transparency', 'true');
		await render('glass-search');
		expect(glassBlur($('.probe-glass-search .glass-surface'))).toBe('');
	});

	it('follows the glass tone over a light backdrop', async () => {
		// The tone cross-fades the text colour. Reduced motion makes it switch at
		// once, so the colour read below is the settled one.
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		await render('glass-search-light');
		const surface = $('.probe-glass-search .glass-surface');
		const input = $('.probe-glass-search input');
		await until(() => surface.getAttribute('data-glass-tone') === 'light');
		expect(surface.getAttribute('data-glass-tone')).toBe('light');
		await until(() => getComputedStyle(input).color === 'rgb(0, 0, 0)');
		const stage = channels(getComputedStyle($('.stage')).backgroundColor);
		const painted = over(channels(getComputedStyle(surface).backgroundColor), stage);
		expect(channels(getComputedStyle($('.probe-glass-search input')).color).slice(0, 3)).toEqual([0, 0, 0]);
		expect(textContrast($('.probe-glass-search input'), painted, '::placeholder')).toBeGreaterThanOrEqual(4.5);
	});

	it('rings the capsule inside the glass, which clips', async () => {
		await render('glass-search');
		await userEvent.keyboard('{Shift}');
		$('.probe-glass-search input').focus();
		const box = $('.probe-glass-search .search-field-box');
		await until(() => box.hasAttribute('data-focus-ring'));
		expect(box.getAttribute('data-focus-ring')).toBe('inset');
		expect(getComputedStyle(box).outlineStyle).toBe('solid');
		expect(Number.parseFloat(getComputedStyle(box).outlineOffset)).toBeLessThan(0);
	});
});
