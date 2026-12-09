import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import PopoverWrapper from '../wrappers/PopoverWrapper.svelte';

// A test that cares where the anchored popover goes says what the detector
// found. The rest use the real one (see floatingLayer.test.ts).
const floating = vi.hoisted(() => ({ clips: null as boolean | null }));
vi.mock('../../src/lib/actions/floatingLayer', async (importOriginal) => {
	const real = await importOriginal<typeof import('../../src/lib/actions/floatingLayer')>();
	return { needsTopLayer: (panel: Element) => floating.clips ?? real.needsTopLayer(panel), watchInPlace: real.watchInPlace };
});

function setWidth(width: number) {
	Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
	Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
}

const trigger = () => screen.getByRole('button', { name: 'Details' });
const focused = () => document.activeElement as HTMLElement;

async function openPopover(props = {}) {
	const onClose = vi.fn();
	const r = render(PopoverWrapper, { onClose, ...props });
	await fireEvent.click(trigger());
	await tick();
	await tick();
	return { ...r, onClose };
}

describe('Popover', () => {
	beforeEach(() => setWidth(1280));
	afterEach(() => {
		floating.clips = null;
		setWidth(1024);
		document.documentElement.removeAttribute('data-reduced-motion');
	});

	describe('trigger', () => {
		it('renders a dialog trigger, collapsed, with no popover', () => {
			render(PopoverWrapper);
			expect(trigger()).toHaveAttribute('aria-haspopup', 'dialog');
			expect(trigger()).toHaveAttribute('aria-expanded', 'false');
			expect(trigger()).not.toHaveAttribute('aria-controls');
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});

		it('opens on click and points at the dialog', async () => {
			await openPopover();
			const dialog = screen.getByRole('dialog');
			expect(trigger()).toHaveAttribute('aria-expanded', 'true');
			expect(trigger()).toHaveAttribute('aria-controls', dialog.id);
		});

		it('closes on a second click without moving focus', async () => {
			const { onClose } = await openPopover();
			await fireEvent.click(trigger());
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	describe('anchored popover on a regular width', () => {
		it('is a non-modal dialog named by its trigger', async () => {
			await openPopover();
			const dialog = screen.getByRole('dialog', { name: 'Details' });
			expect(dialog).not.toHaveAttribute('aria-modal');
			expect(dialog).toHaveAttribute('data-presentation', 'popover');
		});

		it('is named by its title when it has one, shown as a heading', async () => {
			await openPopover({ title: 'Info' });
			expect(screen.getByRole('dialog', { name: 'Info' })).toBeInTheDocument();
			expect(screen.getByRole('heading', { name: 'Info' })).toBeInTheDocument();
		});

		it('moves focus to the first focusable element inside', async () => {
			await openPopover();
			await waitFor(() => expect(focused()).toHaveAccessibleName('Inner action'));
		});

		it('focuses the panel itself when nothing inside can take focus', async () => {
			render(PopoverWrapper, { withLabel: false });
			await fireEvent.click(screen.getByRole('button', { name: 'Own anchor' }));
			await tick();
			await tick();
			await waitFor(() => expect(focused()).toBe(screen.getByRole('dialog')));
			expect(screen.getByRole('dialog')).toHaveAccessibleName('Popover');
		});

		it('is placed below its source, inside the viewport', async () => {
			await openPopover();
			const layer = screen.getByRole('dialog').parentElement!;
			expect(layer.style.top).toMatch(/px$/);
			expect(layer.style.left).toMatch(/px$/);
			expect(layer.style.visibility).toBe('');
			expect(screen.getByRole('dialog')).toHaveAttribute('data-side', 'bottom');
		});

		it('closes on Escape, calls onClose once and returns focus to the trigger', async () => {
			const { onClose } = await openPopover();
			await waitFor(() => expect(focused()).toHaveAccessibleName('Inner action'));
			await fireEvent.keyDown(focused(), { key: 'Escape' });
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(focused()).toBe(trigger());
		});

		it('returns focus to a custom anchor on Escape', async () => {
			render(PopoverWrapper, { withLabel: false });
			const own = screen.getByRole('button', { name: 'Own anchor' });
			await fireEvent.click(own);
			await tick();
			await tick();
			await waitFor(() => expect(focused()).toBe(screen.getByRole('dialog')));
			await fireEvent.keyDown(focused(), { key: 'Escape' });
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(focused()).toBe(own);
		});

		it('closes on a press outside, but not on one inside', async () => {
			const { onClose } = await openPopover();
			await fireEvent.pointerDown(screen.getByText('Body text'));
			expect(screen.getByRole('dialog')).toBeInTheDocument();
			await fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it('does not trap Tab', async () => {
			await openPopover();
			const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
			window.dispatchEvent(ev);
			expect(ev.defaultPrevented).toBe(false);
		});

		it('leaves the page interactive', async () => {
			await openPopover();
			expect(screen.getByRole('button', { name: 'Outside' }).closest('[inert]')).toBeNull();
		});

		it('ignores Escape while closed', () => {
			const onClose = vi.fn();
			render(PopoverWrapper, { onClose });
			const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			window.dispatchEvent(ev);
			expect(onClose).not.toHaveBeenCalled();
			expect(ev.defaultPrevented).toBe(false);
		});

		it('grows out of its source', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			const original = HTMLElement.prototype.animate;
			HTMLElement.prototype.animate = animate as unknown as typeof original;
			try {
				await openPopover();
				const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
				expect(frames[0]!.transform).toMatch(/^translate\(.*\) scale\(/);
			} finally {
				HTMLElement.prototype.animate = original;
			}
		});

		it('only fades under reduced motion', async () => {
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			const animate = vi.fn(() => ({}) as Animation);
			const original = HTMLElement.prototype.animate;
			HTMLElement.prototype.animate = animate as unknown as typeof original;
			try {
				await openPopover();
				expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
			} finally {
				HTMLElement.prototype.animate = original;
			}
		});

		it('shows in the top layer where something around it would clip it', async () => {
			const show = vi.fn();
			const proto = HTMLElement.prototype as unknown as { showPopover?: () => void };
			const original = proto.showPopover;
			proto.showPopover = show;
			floating.clips = true;
			try {
				await openPopover();
				// jsdom hides a [popover] element whatever showPopover does, so query the DOM.
				const layer = document.querySelector('[role="dialog"]')!.parentElement!;
				expect(layer).toHaveAttribute('popover', 'manual');
				expect(layer.dataset.layer).toBe('top');
				expect(show).toHaveBeenCalledTimes(1);
			} finally {
				if (original) proto.showPopover = original;
				else delete proto.showPopover;
			}
		});

		it('stays in place, fixed by its source, where nothing around it would clip it', async () => {
			const show = vi.fn();
			const proto = HTMLElement.prototype as unknown as { showPopover?: () => void };
			const original = proto.showPopover;
			proto.showPopover = show;
			floating.clips = false;
			try {
				await openPopover();
				const layer = screen.getByRole('dialog').parentElement!;
				expect(layer).not.toHaveAttribute('popover');
				expect(layer.dataset.layer).toBe('page');
				expect(show).not.toHaveBeenCalled();
				expect(layer.style.top).not.toBe('');
			} finally {
				if (original) proto.showPopover = original;
				else delete proto.showPopover;
			}
		});

		it('follows its source when the window resizes', async () => {
			const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
				cb(0);
				return 1;
			});
			try {
				await openPopover();
				const layer = screen.getByRole('dialog').parentElement!;
				trigger().getBoundingClientRect = () => ({ top: 300, left: 400, width: 80, height: 30, right: 480, bottom: 330, x: 400, y: 300, toJSON: () => ({}) }) as DOMRect;
				window.dispatchEvent(new Event('resize'));
				await tick();
				expect(layer.style.top).toBe('338px');
			} finally {
				raf.mockRestore();
			}
		});
	});

	describe('sheet on a compact width', () => {
		beforeEach(() => setWidth(390));

		it('is a modal dialog rising from the bottom', async () => {
			await openPopover();
			// The dialog is the <dialog> layer; the panel inside draws the glass.
			const dialog = screen.getByRole('dialog');
			expect(dialog.tagName).toBe('DIALOG');
			expect(dialog).toHaveAttribute('aria-modal', 'true');
			expect(dialog).toHaveAccessibleName('Details');
			const panel = dialog.querySelector('.glass-popover-panel')!;
			expect(panel).toHaveAttribute('data-presentation', 'sheet');
			expect(panel).toHaveClass('glass-popover-sheet');
			expect(panel).not.toHaveAttribute('role');
		});

		it('makes the page behind it inert while open, and restores it on close', async () => {
			await openPopover();
			expect(screen.getByRole('button', { name: 'Outside', hidden: true }).closest('[inert]')).not.toBeNull();
			await fireEvent.keyDown(window, { key: 'Escape' });
			expect(screen.getByRole('button', { name: 'Outside' }).closest('[inert]')).toBeNull();
		});

		it('keeps Tab inside the sheet', async () => {
			await openPopover();
			await waitFor(() => expect(focused()).toHaveAccessibleName('Inner action'));
			screen.getByRole('button', { name: 'Second action' }).focus();
			await fireEvent.keyDown(window, { key: 'Tab' });
			expect(focused()).toHaveAccessibleName('Inner action');
		});

		it('closes on a backdrop click but not on a click inside', async () => {
			const { onClose } = await openPopover();
			const dialog = screen.getByRole('dialog');
			await fireEvent.click(dialog.querySelector('.glass-popover-panel')!);
			expect(screen.getByRole('dialog')).toBeInTheDocument();
			await fireEvent.click(dialog);
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(focused()).toBe(trigger());
		});

		it('closes and gives focus back when the browser closes the sheet dialog itself', async () => {
			const { onClose } = await openPopover();
			screen.getByRole('dialog').dispatchEvent(new Event('close'));
			await tick();
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(focused()).toBe(trigger());
		});

		it('ignores a press outside (the backdrop handles it)', async () => {
			await openPopover();
			await fireEvent.pointerDown(document.body);
			expect(screen.getByRole('dialog')).toBeInTheDocument();
		});

		it('stays an anchored popover when compactAdaptation is popover', async () => {
			await openPopover({ compactAdaptation: 'popover' });
			expect(screen.getByRole('dialog')).toHaveAttribute('data-presentation', 'popover');
			expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal');
		});
	});

	describe('controlled', () => {
		it('opens from isOpen and closes when isOpen clears', async () => {
			const r = render(PopoverWrapper, { isOpen: true });
			await tick();
			expect(screen.getByRole('dialog')).toBeInTheDocument();
			await r.rerender({ isOpen: false });
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});
	});
});
