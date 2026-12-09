/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import FormsHarness from './FormsHarness.svelte';
import GlassStageHarness from './GlassStageHarness.svelte';
import type { MouseStep } from './commands';
import { STEPPER_REPEAT_DELAY, STEPPER_REPEAT_INTERVAL } from '../../src/lib/actions/stepperLogic';

type Scene = 'page' | 'glass-search' | 'glass-search-light' | 'glass-search-disabled' | 'glass-picker-light' | 'glass-picker-dark' | 'form' | 'sheet' | 'announce';

let app: ReturnType<typeof mount> | null = null;
let log: string[] = [];
let bag: Record<string, unknown> = {};

async function render(scene: Scene) {
	const target = document.createElement('div');
	document.body.append(target);
	log = [];
	bag = {};
	app = mount(FormsHarness, { target, props: { scene, log, bag } });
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

/** Polls until `check` holds, and fails the test if it does not within `timeout` ms. */
async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check()) {
		if (performance.now() >= end) throw new Error(`until: still false after ${timeout} ms: ${check}`);
		await wait(50);
	}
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
			// The label is the hint, drawn over the input rather than set as its placeholder.
			expect(textContrast($('.probe-search .search-field-hint'), search), 'search hint').toBeGreaterThanOrEqual(4.5);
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

	for (const theme of ['dark', 'light'] as const) it(`give the field edges 3:1 under more contrast in the ${theme} theme`, async () => {
		document.documentElement.setAttribute('data-theme', theme);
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
		// The select and its chevrons shrink together, from their wrapper.
		expect(getComputedStyle($('.probe-picker .picker-control')).transitionDuration).toBe('0s');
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
		expect(textContrast($('.probe-glass-search .search-field-hint'), painted)).toBeGreaterThanOrEqual(4.5);
	});

	it('holds 4.5:1 for the placeholder on dark-toned glass over the striped backdrop', async () => {
		document.documentElement.setAttribute('data-theme', 'dark');
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		await render('glass-search');
		const surface = $('.probe-glass-search .glass-surface');
		await until(() => surface.hasAttribute('data-glass-tone-ready'));
		await wait(1200);
		// The blur averages the black and white stripes to mid grey.
		const painted = over(channels(getComputedStyle(surface).backgroundColor), [127.5, 127.5, 127.5]);
		const ratio = textContrast($('.probe-glass-search .search-field-hint'), painted);
		console.info(`glass search placeholder, tone ${surface.getAttribute('data-glass-tone')}, secondary ${surface.getAttribute('data-glass-tone-secondary')}: ${ratio.toFixed(2)}`);
		expect(ratio).toBeGreaterThanOrEqual(4.5);
	});

	it('keeps the clear button and its ring inside the glass capsule', async () => {
		await render('glass-search');
		$('.probe-glass-search input').focus();
		await userEvent.keyboard('tea{Tab}');
		const button = $('.probe-glass-search .search-field-clear');
		await until(() => document.activeElement === button);
		const surface = $('.probe-glass-search .glass-surface').getBoundingClientRect();
		const box = button.getBoundingClientRect();
		expect(box.left).toBeGreaterThanOrEqual(surface.left - 0.5);
		expect(box.right).toBeLessThanOrEqual(surface.right + 0.5);
		expect(box.top).toBeGreaterThanOrEqual(surface.top - 0.5);
		expect(box.bottom).toBeLessThanOrEqual(surface.bottom + 0.5);
		const style = getComputedStyle(button);
		expect(style.outlineStyle).toBe('solid');
		expect(Number.parseFloat(style.outlineOffset)).toBeLessThan(0);
		// The ring does not reach the text: the input ends before the button starts.
		expect($('.probe-glass-search input').getBoundingClientRect().right).toBeLessThanOrEqual(box.left + 0.5);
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

describe('form behaviour the review probed', () => {
	it('keeps the empty error live region in the accessibility tree, and fills it later', async () => {
		await render('form');
		const region = $('.probe-name .text-field-message');
		expect(getComputedStyle(region).display).not.toBe('none');
		expect(region.getAttribute('aria-live')).toBe('polite');
		$('.probe-set-error').click();
		await until(() => region.textContent!.includes('Too short.'));
		expect(getComputedStyle(region).display).not.toBe('none');
		expect($('.probe-name input').getAttribute('aria-describedby')).toContain('-error');
	});

	it('puts every first value back on a form reset, in the DOM and the bindings', async () => {
		await render('form');
		const input = $<HTMLInputElement>('.probe-name input');
		await userEvent.click(input);
		await userEvent.keyboard('Ada');
		$('.probe-stepper [role="spinbutton"]').focus();
		await userEvent.keyboard('{ArrowUp}');
		await userEvent.selectOptions($('.probe-picker select'), 'mint');
		await until(() => bag.name === 'Ada' && bag.guests === 3 && bag.flavour === 'mint');

		$<HTMLFormElement>('.probe-form').reset();
		await until(() => bag.name === '' && bag.guests === 2 && bag.flavour === 'vanilla');

		expect(input.value).toBe('');
		expect(document.querySelector('.probe-name .text-field-clear')).toBeNull();
		expect($<HTMLSelectElement>('.probe-picker select').value).toBe('vanilla');
		expect($('.probe-stepper [role="spinbutton"]').getAttribute('aria-valuenow')).toBe('2');
		expect([...new FormData($<HTMLFormElement>('.probe-form')).entries()]).toEqual([
			['name', ''],
			['guests', '2'],
			['flavour', 'vanilla']
		]);
	});

	it('stops a wrapping hold that never gets its pointerup when the window loses focus', async () => {
		await render('form');
		const plus = document.querySelectorAll<HTMLButtonElement>('.probe-wrap .stepper-button')[1]!;
		const box = plus.getBoundingClientRect();
		plus.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerId: 1, clientX: box.x + 5, clientY: box.y + 5 })
		);
		await wait(450);
		window.dispatchEvent(new Event('blur'));
		const stopped = bag.wrapping;
		await wait(1000);
		expect(bag.wrapping).toBe(stopped);
	});

	it('Escape in a field in a sheet clears first, and only an empty field lets the sheet close', async () => {
		await render('sheet');
		await wait(500);
		for (const field of ['.probe-sheet-search input', '.probe-sheet-text input']) {
			$<HTMLInputElement>(field).focus();
			await userEvent.keyboard('tea');
			await userEvent.keyboard('{Escape}');
			await until(() => $<HTMLInputElement>(field).value === '');
			await wait(100);
			expect(bag.sheetOpen, field).toBe(true);
		}
		// Escape on the focused clear button clears too, and keeps the sheet.
		$<HTMLInputElement>('.probe-sheet-text input').focus();
		await userEvent.keyboard('more');
		$('.probe-sheet-text .text-field-clear').focus();
		await userEvent.keyboard('{Escape}');
		await until(() => $<HTMLInputElement>('.probe-sheet-text input').value === '');
		await wait(100);
		expect(bag.sheetOpen).toBe(true);
		expect(document.activeElement).toBe($('.probe-sheet-text input'));
		await userEvent.keyboard('{Escape}');
		await until(() => bag.sheetOpen === false);
		expect(bag.sheetOpen).toBe(false);
	});
});

describe('the glass SearchField placeholder over the review stage', () => {
	// The placeholder reads --glass-fg-secondary. The adaptive tone reads the
	// stripes as the glass blur paints them, their even mix, so the secondary
	// step rises above 60%, which measured 3.37:1 here when each sample point
	// read the one stripe under it.
	it('holds 4.5:1 on dark-toned glass over black and white stripes', async () => {
		document.documentElement.setAttribute('data-theme', 'dark');
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		const target = document.createElement('div');
		document.body.append(target);
		app = mount(GlassStageHarness, { target, props: { backdrop: 'repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 6px)' } });
		flushSync();
		const surface = $('.probe-stage-search .glass-surface');
		await until(() => surface.hasAttribute('data-glass-tone-ready'));
		await wait(1200);
		const painted = over(channels(getComputedStyle(surface).backgroundColor), [127.5, 127.5, 127.5]);
		const ratio = textContrast($('.probe-stage-search .search-field-hint'), painted);
		console.info(`stage placeholder, tone ${surface.getAttribute('data-glass-tone')}, secondary ${surface.getAttribute('data-glass-tone-secondary')}: ${ratio.toFixed(2)}`);
		expect(ratio).toBeGreaterThanOrEqual(4.5);
	});
});

/** Real mouse moves, presses and waits, through Playwright (see commands.ts). */
const mouse = (steps: MouseStep[]) => commands.mouse(steps);

/**
 * Watches the plus button of the probe stepper: the order in which its value
 * changed and the pointer left it. A step's timer runs its own task, and the
 * value it writes reaches the DOM in that task's microtasks, so a step that
 * lands in this log after 'leave' was started after the pointer had gone.
 */
function watchPlus() {
	const plus = document.querySelectorAll<HTMLButtonElement>('.probe-stepper .stepper-button')[1]!;
	const field = $('.probe-stepper [role="spinbutton"]');
	const events: string[] = [];
	const observer = new MutationObserver(() => events.push(`value ${field.getAttribute('aria-valuenow')}`));
	observer.observe(field, { attributes: true, attributeFilter: ['aria-valuenow'] });
	plus.addEventListener('pointerleave', () => events.push('leave'));
	return {
		plus,
		events,
		value: () => Number(field.getAttribute('aria-valuenow')),
		/** What changed after the pointer left. */
		afterLeave: () => events.slice(events.indexOf('leave') + 1),
		/** The value changes logged before the pointer left. */
		beforeLeave: () => events.slice(0, Math.max(events.indexOf('leave'), 0)),
		stop: () => observer.disconnect()
	};
}

/**
 * Waits in the page for longer than the first repeat and three more. A timer
 * set now fires after every repeat timer that would have fired in that time,
 * however slowly the page runs, so a hold still going would have stepped.
 */
const outlastRepeats = () => wait(STEPPER_REPEAT_DELAY + 3 * STEPPER_REPEAT_INTERVAL);

// The steps and the pointer are ordered by the page, not by the clock. A loaded
// machine can take longer than the repeat delay between two mouse steps, so a
// hold may step before the pointer leaves. The value is then exactly 2 plus the
// steps logged before the leave, and nothing may step after it, nor click on a
// release outside.
describe('Stepper with a real mouse', () => {
	it('does not step for a press dragged off the button and let go outside, as a native button does not click', async () => {
		await render('page');
		const watch = watchPlus();
		const box = watch.plus.getBoundingClientRect();
		await mouse([['move', box.x + 20, box.y + 20], ['down'], ['wait', 100], ['move', box.x + 20, box.y + 200]]);
		await until(() => watch.events.includes('leave'));
		const left = watch.value();
		await mouse([['up']]);
		await outlastRepeats();
		await tick();
		watch.stop();
		expect(watch.events).toContain('leave');
		expect(watch.afterLeave()).toEqual([]);
		expect(left).toBe(2 + watch.beforeLeave().length);
		expect(watch.value()).toBe(left);
		expect(bag.guests).toBe(left);
	});

	it('stops a hold once the pointer is dragged off the button', async () => {
		await render('page');
		const watch = watchPlus();
		const box = watch.plus.getBoundingClientRect();
		await mouse([['move', box.x + 20, box.y + 20], ['down'], ['wait', 50], ['move', box.x + 20, box.y + 300]]);
		await until(() => watch.events.includes('leave'));
		const left = watch.value();
		await outlastRepeats();
		const held = watch.value();
		await mouse([['up']]);
		await outlastRepeats();
		await tick();
		watch.stop();
		expect(watch.events).toContain('leave');
		expect(watch.afterLeave()).toEqual([]);
		expect(left).toBe(2 + watch.beforeLeave().length);
		expect(held).toBe(left);
		expect(watch.value()).toBe(left);
		expect(bag.guests).toBe(left);
	});

	it('still repeats while held on the button, and stops at max', async () => {
		await render('page');
		const watch = watchPlus();
		const box = watch.plus.getBoundingClientRect();
		await mouse([['move', box.x + 20, box.y + 20], ['down']]);
		await until(() => watch.value() === 4);
		// Held at max: the repeat has stopped, so nothing more comes.
		await outlastRepeats();
		await mouse([['up']]);
		await outlastRepeats();
		await tick();
		watch.stop();
		expect(watch.events).toEqual(['value 3', 'value 4']);
		expect(bag.guests).toBe(4);
	});
});

describe('a field reads its label once', () => {
	const snapshot = (selector: string) => commands.ariaSnapshot(selector);

	it('exposes one name per SearchField and an unnamed landmark, in every engine', async () => {
		await render('announce');

		expect(await snapshot('.probe-say-default')).toBe('- search:\n  - searchbox "Search the controls"');
		expect(await snapshot('.probe-say-glass')).toBe('- search:\n  - searchbox "Search the controls"');
		expect(await snapshot('.probe-say-rtl')).toBe('- search:\n  - searchbox "חיפוש"');
		expect(await snapshot('.probe-say-distinct')).toBe('- search "Mail":\n  - searchbox "Search mail"');
		for (const selector of ['.probe-say-default', '.probe-say-glass', '.probe-say-rtl']) {
			expect($(`${selector} input`).hasAttribute('placeholder'), selector).toBe(false);
		}
		expect($('.probe-say-distinct input').getAttribute('placeholder')).toBe('Names, places');
	});

	it('exposes the TextField label once when its placeholder repeats it, in every engine', async () => {
		await render('announce');

		expect(await snapshot('.probe-say-text')).toBe('- text: Email\n- textbox "Email"');
		expect($('.probe-say-text input').hasAttribute('placeholder')).toBe(false);
	});

	it('adds only the typed text and a named clear button once there is text, in every engine', async () => {
		await render('announce');
		await userEvent.click($('.probe-say-default input'));
		await userEvent.keyboard('tog');

		expect(await snapshot('.probe-say-default')).toBe('- search:\n  - searchbox "Search the controls": tog\n  - button "Clear"');
	});

	it("has one node named by the label in Chromium's own tree, with no placeholder or description", async (context) => {
		if (!navigator.userAgent.includes('Chrome')) context.skip();
		await render('announce');

		const tree = (await commands.chromiumAxTree()).filter((node) => !node.ignored);
		const saying = (text: string) => tree.filter((node) => [node.name, node.description, node.placeholder].includes(text));
		expect(saying('Search the controls').map((node) => node.role)).toEqual(['searchbox', 'searchbox']);
		for (const node of saying('Search the controls')) {
			expect(node.placeholder).toBe('');
			expect(node.description).toBe('');
		}
		const distinct = tree.find((node) => node.role === 'searchbox' && node.name === 'Search mail')!;
		expect(distinct.placeholder).toBe('Names, places');
		expect(tree.filter((node) => node.role === 'search').map((node) => node.name)).toEqual(['', 'Mail', '', '', '', '']);
		// The plain one and the one in the reset form.
		expect(saying('Email').filter((node) => node.role === 'textbox')).toHaveLength(2);
		expect(saying('Email').every((node) => node.placeholder === '')).toBe(true);
	});

	it('draws the hint where a placeholder would be, in the font and colour of one', async () => {
		await render('announce');
		const placeholder = getComputedStyle($('.probe-say-distinct input'), '::placeholder');
		for (const [selector, edge] of [
			['.probe-say-default', 'left'],
			['.probe-say-glass', 'left'],
			['.probe-say-rtl', 'right'],
			['.probe-say-text', 'left']
		] as const) {
			const input = $(`${selector} input`);
			const field = input.getBoundingClientRect();
			const style = getComputedStyle(input);
			const text = $(`${selector} [class*='-hint-text']`);
			const drawn = text.getBoundingClientRect();
			const start = edge === 'left' ? field.left + Number.parseFloat(style.paddingLeft) : field.right - Number.parseFloat(style.paddingRight);
			expect(Math.abs(drawn[edge] - start), `${selector} ${edge} edge`).toBeLessThanOrEqual(0.5);
			expect(Math.abs(drawn.top + drawn.height / 2 - (field.top + field.height / 2)), `${selector} middle`).toBeLessThanOrEqual(1);
			const hint = getComputedStyle(text);
			expect(hint.fontFamily, selector).toBe(style.fontFamily);
			expect(hint.fontSize, selector).toBe(style.fontSize);
			expect(hint.fontWeight, selector).toBe(style.fontWeight);
			if (selector !== '.probe-say-glass') expect(hint.color, selector).toBe(placeholder.color);
		}
	});

	it('lets a press on the hint reach the input, and hides the hint while there is text', async () => {
		await render('announce');
		const hint = $('.probe-say-default .search-field-hint-text').getBoundingClientRect();
		expect(document.elementFromPoint(hint.left + hint.width / 2, hint.top + hint.height / 2)).toBe($('.probe-say-default input'));

		await userEvent.click($('.probe-say-default input'));
		await userEvent.keyboard('t');
		expect(document.querySelector('.probe-say-default .search-field-hint')).toBeNull();
		await userEvent.keyboard('{Escape}');
		await until(() => document.querySelector('.probe-say-default .search-field-hint') !== null);
	});

	it('hides the hint over a value bound from outside and brings it back when it is emptied', async () => {
		await render('announce');
		const hintOf = (selector: string) => document.querySelector(`${selector} [class*='-hint ']`);
		expect(hintOf('.probe-say-default')).not.toBeNull();
		expect(hintOf('.probe-say-text')).not.toBeNull();

		$('.probe-say-set').click();
		await tick();
		expect($<HTMLInputElement>('.probe-say-default input').value).toBe('tog');
		expect($<HTMLInputElement>('.probe-say-text input').value).toBe('x@y.z');
		expect(hintOf('.probe-say-default')).toBeNull();
		expect(hintOf('.probe-say-text')).toBeNull();

		$('.probe-say-unset').click();
		await tick();
		expect(hintOf('.probe-say-default')).not.toBeNull();
		expect(hintOf('.probe-say-text')).not.toBeNull();
	});

	it('never leaves the hint over text a form reset puts back, not even for a frame', async () => {
		await render('announce');
		const fields = ['.probe-say-reset-search', '.probe-say-reset-text'];
		const hintOf = (selector: string) => document.querySelector(`${selector} [class*='-hint ']`);
		for (const selector of fields) {
			await userEvent.clear($(`${selector} input`));
			expect(hintOf(selector), selector).not.toBeNull();
		}

		const form = $<HTMLFormElement>('.probe-say-form');
		const shown = () => fields.map((selector) => `${$<HTMLInputElement>(`${selector} input`).value}|${hintOf(selector) ? 'hint' : ''}`);
		form.reset();
		// The browser may paint once this task and its microtasks end, before the
		// restore that waits a task. What it would paint then must have no hint.
		await tick();
		expect(shown()).toEqual(['tea|', 'ada@example.com|']);
		await wait(50);
		for (const selector of fields) expect(hintOf(selector), selector).toBeNull();
	});

	it('hides the hint while a number field holds text it cannot read', async () => {
		await render('announce');
		const input = $<HTMLInputElement>('.probe-say-number input');
		const hint = () => document.querySelector('.probe-say-number .text-field-hint');
		expect(hint()).not.toBeNull();

		await userEvent.click(input);
		await userEvent.keyboard('-');
		await until(() => input.validity.badInput || input.value !== '');
		expect(hint()).toBeNull();

		await userEvent.keyboard('{Backspace}');
		await until(() => hint() !== null);
		expect(input.value).toBe('');
	});

	it('cuts a long hint at the edge, as a native placeholder is, with no ellipsis', async () => {
		await render('announce');
		const text = $('.probe-say-long .search-field-hint-text');
		expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
		const style = getComputedStyle(text);
		expect(style.textOverflow).toBe('clip');
		expect(style.whiteSpace).toBe('nowrap');
		expect(style.overflowX).toBe('hidden');
		const input = $('.probe-say-long input').getBoundingClientRect();
		expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(input.right + 0.5);
	});

	it('never draws the hint over typed text while a reset to an empty first value is pending or cancelled', async () => {
		await render('announce');
		const input = $<HTMLInputElement>('.probe-say-reset-empty input');
		const hint = () => document.querySelector('.probe-say-reset-empty .search-field-hint');
		await userEvent.click(input);
		await userEvent.keyboard('abc');
		expect(hint()).toBeNull();

		const form = $<HTMLFormElement>('.probe-say-form');
		form.addEventListener('reset', (event) => event.preventDefault());
		const frames: string[] = [];
		let watching = true;
		const sample = () => {
			frames.push(`${input.value}|${hint() ? 'hint' : ''}`);
			if (watching) requestAnimationFrame(sample);
		};
		form.reset();
		await tick();
		sample();
		await wait(200);
		watching = false;
		expect(frames.length).toBeGreaterThan(2);
		expect(new Set(frames)).toEqual(new Set(['abc|']));
	});

	it('draws the number field hint again after a value set from outside replaces unreadable text and is emptied', async () => {
		await render('announce');
		const input = $<HTMLInputElement>('.probe-say-number input');
		const hint = () => document.querySelector('.probe-say-number .text-field-hint');
		await userEvent.click(input);
		await userEvent.keyboard('-');
		await until(() => hint() === null);

		$('.probe-say-set').click();
		await tick();
		expect(input.value).toBe('5');
		$('.probe-say-unset').click();
		await until(() => hint() !== null, 2000);
		expect(input.value).toBe('');
	});

	it('draws the number field hint again after a form reset clears unreadable text', async () => {
		await render('announce');
		const input = $<HTMLInputElement>('.probe-say-reset-number input');
		const hint = () => document.querySelector('.probe-say-reset-number .text-field-hint');
		await userEvent.click(input);
		await userEvent.keyboard('-');
		await until(() => hint() === null);

		$<HTMLFormElement>('.probe-say-form').reset();
		await until(() => hint() !== null, 2000);
		expect(input.value).toBe('');
		expect(input.validity.badInput).toBe(false);
	});
});
