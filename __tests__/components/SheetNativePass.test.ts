/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import SheetSpreadWrapper from '../wrappers/SheetSpreadWrapper.svelte';
import { SHEET_EXIT_FALLBACK_MS } from '../../src/lib/actions/sheetExit';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { sheetYForFraction } from '../../src/lib/actions/dragSnapMath';

const LARGE_Y = sheetYForFraction(0.9);

/**
 * The native pass on Sheet: the grabber as a keyboard slider over the detents,
 * custom fraction and height detents, the non-modal sheet and the inset sheet.
 * Time is faked and the viewport is 1000px tall.
 */

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
	Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.documentElement.removeAttribute('data-reduced-motion');
	document.body.style.overflow = '';
	document.body.innerHTML = '';
});

const sheet = () => document.querySelector<HTMLElement>('.sheet-container')!;
const grabber = () => document.querySelector<HTMLElement>('.sheet-handle-container')!;
const sheetY = () => sheet().style.getPropertyValue('--sheet-y');
const hidden = () => sheet().style.getPropertyValue('--sheet-hidden-height');

async function settle() {
	await vi.advanceTimersByTimeAsync(20);
	await tick();
}

async function press(key: string, el: Element = grabber()) {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
	el.dispatchEvent(event);
	await tick();
	return event;
}

describe('Grabber from the keyboard', () => {
	it('is a vertical slider over the detents, in the Tab order', async () => {
		render(SheetWrapper, { props: { detents: ['small', 'medium', 'large'], initialDetent: 'medium' } });
		await settle();
		const g = grabber();
		expect(g).toHaveAttribute('role', 'slider');
		expect(g).toHaveAttribute('tabindex', '0');
		expect(g).toHaveAttribute('aria-label', 'Sheet size');
		expect(g).toHaveAttribute('aria-orientation', 'vertical');
		expect(g).toHaveAttribute('aria-valuemin', '1');
		expect(g).toHaveAttribute('aria-valuemax', '3');
		expect(g).toHaveAttribute('aria-valuenow', '2');
		expect(g).toHaveAttribute('aria-valuetext', 'Medium');
	});

	it('grows the sheet one detent on ArrowUp and reports it', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, { props: { onDetentChange } });
		await settle();
		expect(sheetY()).toBe('50vh');
		const event = await press('ArrowUp');
		expect(event.defaultPrevented).toBe(true);
		expect(onDetentChange).toHaveBeenCalledWith('large');
		expect(sheetY()).toBe(LARGE_Y);
		expect(grabber()).toHaveAttribute('aria-valuenow', '2');
		expect(grabber()).toHaveAttribute('aria-valuetext', 'Large');
	});

	it('shrinks on ArrowDown and jumps with Home and End', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: ['small', 'medium', 'large'], initialDetent: 'large', onDetentChange }
		});
		await settle();
		await press('ArrowDown');
		expect(onDetentChange).toHaveBeenLastCalledWith('medium');
		await press('Home');
		expect(onDetentChange).toHaveBeenLastCalledWith('small');
		expect(sheetY()).toBe('75vh');
		await press('End');
		expect(onDetentChange).toHaveBeenLastCalledWith('large');
	});

	it('stays put at either end without reporting a change', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, { props: { initialDetent: 'large', onDetentChange } });
		await settle();
		const event = await press('ArrowUp');
		expect(event.defaultPrevented).toBe(true);
		expect(onDetentChange).not.toHaveBeenCalled();
		expect(sheetY()).toBe(LARGE_Y);
	});

	it('leaves other keys alone, and Escape still closes', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { props: { onClose } });
		await settle();
		expect((await press('Enter')).defaultPrevented).toBe(false);
		await press('Escape');
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('moves without animation under reduced motion', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		render(SheetWrapper);
		await settle();
		await press('ArrowUp');
		expect(sheet().style.transition).toBe('none');
		expect(sheetY()).toBe(LARGE_Y);
	});

	it('is a plain grabber, out of the Tab order, with one detent or no dragging', async () => {
		const one = render(SheetWrapper, { props: { detents: ['large'] } });
		expect(grabber()).not.toHaveAttribute('role');
		expect(grabber()).not.toHaveAttribute('tabindex');
		one.unmount();
		render(SheetWrapper, { props: { draggable: false } });
		expect(grabber()).not.toHaveAttribute('role');
		expect(grabber()).not.toHaveAttribute('tabindex');
	});

	it('reads out the words given in labels', async () => {
		render(SheetWrapper, {
			props: {
				detents: [{ height: 300 }, 'fullscreen'],
				initialDetent: { height: 300 },
				labels: { size: 'Taille', fullscreen: 'Plein', pixels: (n: number) => `${n} px` }
			}
		});
		await settle();
		expect(grabber()).toHaveAttribute('aria-label', 'Taille');
		expect(grabber()).toHaveAttribute('aria-valuetext', '300 px');
		await press('End');
		expect(grabber()).toHaveAttribute('aria-valuetext', 'Plein');
	});

	it('is absent with showHandle off', () => {
		render(SheetWrapper, { props: { showHandle: false } });
		expect(document.querySelector('.sheet-handle-container')).toBeNull();
		expect(document.querySelector('[role="slider"]')).toBeNull();
	});

	it('draws the shared focus ring on the pill', () => {
		const rules = componentRules(sheetSource);
		const ring = declarationsOf(rules, ':where(.sheet-handle-container:focus-visible .sheet-handle)');
		expect(ring?.outline).toContain('--glass-focus-ring-color');
		expect(ring?.['box-shadow']).toContain('--glass-focus-ring-halo-color');

		// The row around the pill only drops its own outline: the sheet clips it.
		const onRow = rules.filter(
			(r) => 'outline' in r.declarations && /\.sheet-handle-container(?![\w-])/.test(r.selector) && !/\.sheet-handle(?![\w-])/.test(r.selector)
		);
		expect(onRow.map((r) => r.declarations.outline)).toEqual(['none']);
	});
});

describe('Custom detents', () => {
	it('opens at a fraction detent and reads it as a percentage', async () => {
		render(SheetWrapper, {
			props: { detents: [{ fraction: 0.3 }, 'large'], initialDetent: { fraction: 0.3 } }
		});
		await settle();
		expect(sheetY()).toBe('70vh');
		expect(hidden()).toBe('70vh');
		expect(grabber()).toHaveAttribute('aria-valuetext', '30%');
	});

	it('turns a height detent into its share of the viewport', async () => {
		render(SheetWrapper, {
			props: { detents: [{ height: 250 }, 'large'], initialDetent: { height: 250 } }
		});
		await settle();
		expect(sheetY()).toBe('75vh');
		expect(grabber()).toHaveAttribute('aria-valuetext', '250 pixels');
	});

	it('follows the viewport height for a height detent', async () => {
		render(SheetWrapper, {
			props: { detents: [{ height: 250 }, 'large'], initialDetent: { height: 250 } }
		});
		await settle();
		Object.defineProperty(window, 'innerHeight', { value: 500, configurable: true });
		window.dispatchEvent(new Event('resize'));
		await settle();
		expect(sheetY()).toBe('50vh');
	});

	it('reports the custom detent itself on a change', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: ['medium', { fraction: 0.75 }], onDetentChange }
		});
		await settle();
		await press('ArrowUp');
		expect(onDetentChange).toHaveBeenCalledWith({ fraction: 0.75 });
		expect(sheetY()).toBe('25vh');
	});

	it('opens at the first detent when initialDetent is not offered', async () => {
		render(SheetWrapper, {
			props: { detents: [{ fraction: 0.4 }, 'large'], initialDetent: { fraction: 0.5 } }
		});
		await settle();
		expect(sheetY()).toBe('60vh');
	});
});

describe('Detent order and duplicates', () => {
	const values = () => [
		grabber().getAttribute('aria-valuenow'),
		grabber().getAttribute('aria-valuemax'),
		grabber().getAttribute('aria-valuetext')
	];

	it('walks an out of order list smallest first, so ArrowUp always grows the sheet', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: [{ height: 600 }, 'small'], initialDetent: 'small', onDetentChange }
		});
		await settle();
		expect(sheetY()).toBe('75vh');
		expect(values()).toEqual(['1', '2', 'Small']);
		await press('ArrowUp');
		expect(onDetentChange).toHaveBeenLastCalledWith({ height: 600 });
		expect(sheetY()).toBe('40vh');
		expect(values()).toEqual(['2', '2', '600 pixels']);
		await press('ArrowUp');
		expect(onDetentChange).toHaveBeenCalledTimes(1);
	});

	it('counts detents that resolve to the same size once', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: ['medium', { fraction: 0.5 }, 'large'], initialDetent: { fraction: 0.5 }, onDetentChange }
		});
		await settle();
		expect(values()).toEqual(['1', '2', 'Medium']);
		await press('ArrowUp');
		expect(onDetentChange).toHaveBeenLastCalledWith('large');
		await press('ArrowDown');
		expect(onDetentChange).toHaveBeenLastCalledWith('medium');
	});

	it('collapses a height the viewport caps into fullscreen', async () => {
		render(SheetWrapper, { props: { detents: ['medium', 'fullscreen', { height: 2000 }] } });
		await settle();
		expect(grabber()).toHaveAttribute('aria-valuemax', '2');
	});

	it('collapses two heights when the viewport shrinks, and keeps the index in range', async () => {
		render(SheetWrapper, {
			props: { detents: [{ height: 300 }, { height: 600 }, { height: 900 }], initialDetent: { height: 900 } }
		});
		await settle();
		expect(values()).toEqual(['3', '3', '900 pixels']);
		Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });
		window.dispatchEvent(new Event('resize'));
		await settle();
		expect(grabber()).toHaveAttribute('aria-valuemax', '2');
		expect(Number(grabber().getAttribute('aria-valuenow'))).toBeLessThanOrEqual(2);
		expect(sheetY()).toBe('0vh');
	});

	it('stays on the picked detent when a resize reorders heights against fractions', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: [{ height: 300 }, 'medium'], initialDetent: 'medium', onDetentChange }
		});
		await settle();
		await press('ArrowDown');
		expect(onDetentChange).toHaveBeenLastCalledWith({ height: 300 });
		expect(sheetY()).toBe('70vh');
		expect(values()).toEqual(['1', '2', '300 pixels']);
		// At 500px the 300px detent is 60% of the screen, now taller than medium.
		Object.defineProperty(window, 'innerHeight', { value: 500, configurable: true });
		window.dispatchEvent(new Event('resize'));
		await settle();
		expect(values()).toEqual(['2', '2', '300 pixels']);
		expect(sheetY()).toBe(sheetYForFraction(0.6));
		expect(onDetentChange).toHaveBeenCalledTimes(1);
	});

	it('keeps the picked detent when the resize does not reorder anything', async () => {
		render(SheetWrapper, {
			props: { detents: ['small', { height: 300 }, 'large'], initialDetent: 'small' }
		});
		await settle();
		await press('ArrowUp');
		Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
		window.dispatchEvent(new Event('resize'));
		await settle();
		expect(values()).toEqual(['2', '3', '300 pixels']);
	});

	it('moves to the nearest detent and reports it when the list drops the picked one', async () => {
		const onDetentChange = vi.fn();
		const { rerender } = render(SheetWrapper, {
			props: { detents: ['small', 'medium', 'large'], initialDetent: 'small', onDetentChange }
		});
		await settle();
		await press('End');
		expect(values()).toEqual(['3', '3', 'Large']);
		expect(onDetentChange).toHaveBeenLastCalledWith('large');
		await rerender({ detents: ['small', 'medium'], initialDetent: 'small' });
		await settle();
		expect(values()).toEqual(['2', '2', 'Medium']);
		expect(sheetY()).toBe('50vh');
		expect(onDetentChange).toHaveBeenCalledTimes(2);
		expect(onDetentChange).toHaveBeenLastCalledWith('medium');
		// Adopted, so it stays put and does not report again.
		await rerender({ title: 'Again' });
		await settle();
		expect(onDetentChange).toHaveBeenCalledTimes(2);
	});

	it('stays silent when the list changes but still offers the picked detent', async () => {
		const onDetentChange = vi.fn();
		const { rerender } = render(SheetWrapper, {
			props: { detents: ['small', 'medium', 'large'], initialDetent: 'small', onDetentChange }
		});
		await settle();
		await press('ArrowUp');
		await rerender({ detents: ['medium', 'fullscreen'], initialDetent: 'small' });
		await settle();
		expect(values()).toEqual(['1', '2', 'Medium']);
		expect(onDetentChange).toHaveBeenCalledTimes(1);
	});
});

describe('Selection across prop updates', () => {
	it('keeps the picked detent when an unrelated prop changes and initialDetent is a new equal object', async () => {
		const onDetentChange = vi.fn();
		const { rerender } = render(SheetSpreadWrapper, { props: { title: 'One', onDetentChange } });
		await settle();
		expect(grabber()).toHaveAttribute('aria-valuetext', '300 pixels');
		await press('End');
		expect(grabber()).toHaveAttribute('aria-valuetext', 'Large');
		await rerender({ title: 'Two', onDetentChange });
		await settle();
		expect(document.querySelector('.sheet-title')).toHaveTextContent('Two');
		expect(grabber()).toHaveAttribute('aria-valuetext', 'Large');
		expect(sheetY()).toBe(LARGE_Y);
		expect(onDetentChange).toHaveBeenCalledTimes(1);
	});

	it('starts over when initialDetent changes value', async () => {
		const { rerender } = render(SheetSpreadWrapper, { props: { title: 'One' } });
		await settle();
		await press('End');
		await rerender({ title: 'One', initialHeight: 250 });
		await settle();
		expect(grabber()).toHaveAttribute('aria-valuetext', '250 pixels');
		expect(sheetY()).toBe('75vh');
	});

	it('opens at the smallest detent, silently, when initialDetent is not offered', async () => {
		const onDetentChange = vi.fn();
		render(SheetWrapper, {
			props: { detents: ['small', 'medium'], initialDetent: 'large', onDetentChange }
		});
		await settle();
		expect(grabber()).toHaveAttribute('aria-valuetext', 'Small');
		expect(onDetentChange).not.toHaveBeenCalled();
	});
});

describe('Non-modal sheet', () => {
	const PAGE = '<div id="app"><button id="page-btn">Page</button><div id="slot"></div></div>';
	function mountPage() {
		document.body.insertAdjacentHTML('afterbegin', PAGE);
		return document.getElementById('slot') as HTMLElement;
	}

	it('stays modal by default', () => {
		render(SheetWrapper, { target: mountPage() });
		expect(sheet()).toHaveAttribute('aria-modal', 'true');
		expect(document.querySelector('.sheet-backdrop')).toHaveAttribute('data-modal', 'true');
		expect(document.getElementById('page-btn')).toHaveAttribute('inert');
		expect(document.body.style.overflow).toBe('hidden');
	});

	it('is a dialog with no aria-modal, leaves the page usable and its scroll alone', () => {
		render(SheetWrapper, { target: mountPage(), props: { modal: false, title: 'Maps' } });
		expect(sheet()).toHaveAttribute('role', 'dialog');
		expect(sheet()).not.toHaveAttribute('aria-modal');
		expect(sheet()).toHaveAccessibleName('Maps');
		expect(document.querySelector('.sheet-backdrop')).toHaveAttribute('data-modal', 'false');
		expect(document.querySelector('[inert]')).toBeNull();
		expect(document.body.style.overflow).toBe('');
	});

	it('still takes focus when it opens', () => {
		render(SheetWrapper, { target: mountPage(), props: { modal: false } });
		expect(document.activeElement).toBe(sheet());
	});

	it('does not trap Tab', () => {
		render(SheetWrapper, { target: mountPage(), props: { modal: false, title: 'T' } });
		const close = document.querySelector<HTMLElement>('.sheet-close-btn')!;
		close.focus();
		const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		close.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});

	it('closes on Escape with focus inside, not with focus on the page', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { target: mountPage(), props: { modal: false, onClose } });
		const pageBtn = document.getElementById('page-btn')!;
		pageBtn.focus();
		await press('Escape', pageBtn);
		expect(onClose).not.toHaveBeenCalled();
		sheet().focus();
		await press('Escape', sheet());
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('still closes from its close button', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { target: mountPage(), props: { modal: false, title: 'T', onClose } });
		await fireEvent.click(document.querySelector('.sheet-close-btn')!);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('gives focus back to the opener when focus was in the sheet', async () => {
		const slot = mountPage();
		const opener = document.getElementById('page-btn')!;
		opener.focus();
		const { rerender } = render(SheetWrapper, { target: slot, props: { modal: false } });
		expect(document.activeElement).toBe(sheet());
		await rerender({ isOpen: false });
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);
		expect(document.activeElement).toBe(opener);
	});

	it('leaves focus where the user moved it on the page', async () => {
		document.body.insertAdjacentHTML('beforeend', '<button id="other">Other</button>');
		const slot = mountPage();
		const opener = document.getElementById('page-btn')!;
		opener.focus();
		const { rerender } = render(SheetWrapper, { target: slot, props: { modal: false } });
		const other = document.getElementById('other')!;
		other.focus();
		await rerender({ isOpen: false });
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);
		expect(document.activeElement).toBe(other);
	});

	it('drops the dim and blur and lets presses beside the sheet through', () => {
		const rules = componentRules(sheetSource);
		const backdrop = declarationsOf(rules, ".sheet-backdrop[data-modal='false']");
		expect(backdrop).toMatchObject({
			background: 'transparent',
			'backdrop-filter': 'none',
			'pointer-events': 'none'
		});
		// The frame ignores the pointer, so the sheet in it takes it back. The
		// sheet with no frame is not inside the backdrop, so it keeps the pointer.
		expect(
			declarationsOf(rules, ".sheet-inset-frame > .sheet-container:not([data-sheet-state='closing'])")?.['pointer-events']
		).toBe('auto');
	});
});

describe('Inset sheet', () => {
	const frame = () => document.querySelector<HTMLElement>('.sheet-inset-frame');

	it('sits the sheet beside the backdrop, with no frame, under inset={false}', () => {
		render(SheetWrapper, { props: { inset: false } });
		expect(frame()).toBeNull();
		expect(sheet().parentElement).toHaveClass('sheet-root');
		expect(sheet().closest('.sheet-backdrop')).toBeNull();
	});

	it('wraps the sheet in a frame below full height', async () => {
		render(SheetWrapper, { props: { inset: true } });
		await settle();
		expect(sheet().parentElement).toBe(frame());
		expect(frame()).toHaveAttribute('data-full-height', 'false');
	});

	it('meets the edges at a full height detent', async () => {
		render(SheetWrapper, { props: { inset: true } });
		await settle();
		await press('ArrowUp');
		expect(frame()).toHaveAttribute('data-full-height', 'true');
		await press('ArrowDown');
		expect(frame()).toHaveAttribute('data-full-height', 'false');
	});

	it('opens at full height when the first detent is large', async () => {
		render(SheetWrapper, { props: { inset: true, detents: ['large'], initialDetent: 'large' } });
		await settle();
		expect(frame()).toHaveAttribute('data-full-height', 'true');
	});

	it('closes from the backdrop above the sheet', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { props: { inset: true, onClose } });
		await fireEvent.click(document.querySelector('.sheet-backdrop')!);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('pulls the frame in, rounds its lower corners, and lets the pointer through', () => {
		const rules = componentRules(sheetSource);
		const f = declarationsOf(rules, '.sheet-inset-frame')!;
		expect(f['--_sheet-lift']).toBe('var(--glass-sheet-inset, 8px)');
		for (const side of ['bottom', 'left', 'right']) expect(f[side]).toBe('var(--_sheet-lift)');
		// clip, which cannot scroll: WebKit scrolled a hidden frame to the focused
		// sheet. hidden comes first, for engines without clip.
		expect(f.overflow).toBe('clip');
		expect(sheetSource).toMatch(/overflow: hidden;\s*overflow: clip;/);
		expect(f['border-radius']).toContain('--glass-sheet-inset-radius');
		expect(f['pointer-events']).toBe('none');
		expect(f.transition).toContain('--transition-spring');
		const full = declarationsOf(rules, ".sheet-inset-frame[data-full-height='true']")!;
		expect(full['--_sheet-lift']).toBe('0px');
		expect(full['border-radius']).toBe('0');
	});

	it('raises the opacity at full height and keeps content reachable above the lift', () => {
		const rules = componentRules(sheetSource);
		const bg = declarationsOf(rules, ".sheet-inset-frame[data-full-height='true'] > .sheet-container")!;
		expect(bg.background).toContain('--glass-sheet-full-height-alpha');
		const content = declarationsOf(rules, '.sheet-inset-frame .sheet-content')!;
		expect(content['margin-bottom']).toContain('var(--_sheet-lift)');
	});
});
