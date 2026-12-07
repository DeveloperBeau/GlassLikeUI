import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { scaledTimeout } from '../helpers/fuzzBudget';
import PopoverNestingWrapper from '../wrappers/PopoverNestingWrapper.svelte';
import PopoverWrapper from '../wrappers/PopoverWrapper.svelte';

const focused = () => document.activeElement as HTMLElement;

async function settle() {
	await tick();
	await tick();
}

describe('Popover Escape', () => {
	beforeEach(() => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
	});

	// The first test of the file pays for jsdom's first computed style, which
	// costs several times what later ones do, and opens a Menu inside a Popover
	// through role queries: about half a second of work.
	it('Escape in a Menu inside a Popover closes only the menu', async () => {
		const onOuterClose = vi.fn();
		render(PopoverNestingWrapper, { mode: 'menu', onOuterClose });
		await fireEvent.click(screen.getByRole('button', { name: 'Open outer' }));
		await settle();
		const menuTrigger = screen.getByRole('button', { name: 'Actions' });
		await fireEvent.click(menuTrigger);
		await settle();
		await fireEvent.keyDown(focused(), { key: 'Escape' });
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
		expect(onOuterClose).not.toHaveBeenCalled();
		expect(focused()).toBe(menuTrigger);
		// A second Escape, now on the menu trigger, closes the popover.
		await fireEvent.keyDown(focused(), { key: 'Escape' });
		expect(screen.queryByRole('dialog', { name: 'Outer' })).not.toBeInTheDocument();
		expect(onOuterClose).toHaveBeenCalledTimes(1);
	}, scaledTimeout(500));

	it('Escape in a nested Popover closes only the inner one, returning focus to its trigger', async () => {
		const onOuterClose = vi.fn();
		render(PopoverNestingWrapper, { mode: 'nested', onOuterClose });
		await fireEvent.click(screen.getByRole('button', { name: 'Open outer' }));
		await settle();
		const more = screen.getByRole('button', { name: 'More' });
		await fireEvent.click(more);
		await settle();
		await waitFor(() => expect(focused()).toHaveAccessibleName('Deep action'));
		await fireEvent.keyDown(focused(), { key: 'Escape' });
		expect(screen.queryByRole('dialog', { name: 'Inner' })).not.toBeInTheDocument();
		expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
		expect(onOuterClose).not.toHaveBeenCalled();
		expect(focused()).toBe(more);
	});

	it('Escape in a Popover inside a Sheet leaves the sheet open', async () => {
		const onOuterClose = vi.fn();
		const onSheetClose = vi.fn();
		render(PopoverNestingWrapper, { mode: 'sheet', onOuterClose, onSheetClose });
		await settle();
		await fireEvent.click(screen.getByRole('button', { name: 'Open outer' }));
		await settle();
		await waitFor(() => expect(screen.getByRole('dialog', { name: 'Outer' }).contains(focused())).toBe(true));
		await fireEvent.keyDown(focused(), { key: 'Escape' });
		expect(onOuterClose).toHaveBeenCalledTimes(1);
		expect(onSheetClose).not.toHaveBeenCalled();
		expect(screen.getByRole('dialog', { name: 'Sheet' })).toBeInTheDocument();
	});

	it('ignores Escape while focus is elsewhere on the page', async () => {
		const onClose = vi.fn();
		render(PopoverWrapper, { onClose });
		await fireEvent.click(screen.getByRole('button', { name: 'Details' }));
		await settle();
		const elsewhere = screen.getByRole('button', { name: 'Outside' });
		elsewhere.focus();
		const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
		elsewhere.dispatchEvent(ev);
		expect(ev.defaultPrevented).toBe(false);
		expect(onClose).not.toHaveBeenCalled();
		expect(screen.getByRole('dialog')).toBeInTheDocument();
		expect(focused()).toBe(elsewhere);
	});

	it('closes on Escape while focus is on its trigger', async () => {
		const onClose = vi.fn();
		render(PopoverWrapper, { onClose });
		const trigger = screen.getByRole('button', { name: 'Details' });
		await fireEvent.click(trigger);
		await settle();
		trigger.focus();
		await fireEvent.keyDown(trigger, { key: 'Escape' });
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(focused()).toBe(trigger);
	});

	it('ignores an Escape something inside already handled', async () => {
		const onClose = vi.fn();
		render(PopoverWrapper, { onClose });
		await fireEvent.click(screen.getByRole('button', { name: 'Details' }));
		await settle();
		const inner = screen.getByRole('button', { name: 'Inner action' });
		inner.addEventListener('keydown', (e) => e.preventDefault());
		await fireEvent.keyDown(inner, { key: 'Escape' });
		expect(onClose).not.toHaveBeenCalled();
	});

	it('the compact sheet still closes on an Escape that reaches the window', async () => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
		const onClose = vi.fn();
		render(PopoverWrapper, { onClose });
		await fireEvent.click(screen.getByRole('button', { name: 'Details' }));
		await settle();
		await fireEvent.keyDown(window, { key: 'Escape' });
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe('Popover grow start', () => {
	beforeEach(() => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
	});

	it('measures the panel at its placed position, so the grow starts on the trigger', async () => {
		// The panel reports the box its layer's inline style puts it at, as a
		// browser would, so a measure taken before the placement lands is caught.
		const rectProto = HTMLElement.prototype.getBoundingClientRect;
		const animate = vi.fn(() => ({}) as Animation);
		const animProto = HTMLElement.prototype.animate;
		HTMLElement.prototype.animate = animate as unknown as typeof animProto;
		HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
			const box = (top: number, left: number, width: number, height: number) =>
				({ top, left, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
			if (this.classList.contains('glass-popover-trigger')) return box(100, 300, 80, 40);
			if (this.classList.contains('glass-popover-panel')) {
				const layer = this.parentElement!;
				return box(parseFloat(layer.style.top) || 0, parseFloat(layer.style.left) || 0, 200, 100);
			}
			return rectProto.call(this);
		};
		const sizes = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
		const heights = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
		try {
			render(PopoverWrapper);
			await fireEvent.click(screen.getByRole('button', { name: 'Details' }));
			await settle();
			// Centred under the trigger: top 100 + 40 + 8 = 148, left 300 + (80 - 200) / 2 = 240.
			const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
			expect(frames[0]!.transform).toBe('translate(60px, -48px) scale(0.4, 0.4)');
		} finally {
			HTMLElement.prototype.getBoundingClientRect = rectProto;
			HTMLElement.prototype.animate = animProto;
			sizes.mockRestore();
			heights.mockRestore();
		}
	});
});
