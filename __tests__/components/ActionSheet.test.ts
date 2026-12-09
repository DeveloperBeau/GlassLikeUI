import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import ActionSheetWrapper from '../wrappers/ActionSheetWrapper.svelte';
import type { AlertAction } from '../../src/lib/constants/alertAction';

const WIDTH = window.innerWidth;
const HEIGHT = window.innerHeight;

function setViewport(width: number, height = 800) {
	Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
	Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

/**
 * jsdom lays out nothing, so every box is 0 by 0, and an anchor with no box is
 * treated as none. The opener gets a box here. Tests that need other boxes
 * mock getBoundingClientRect themselves, which replaces this.
 */
beforeEach(() => {
	setViewport(1280);
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return (this.id === 'opener'
			? { top: 100, left: 500, width: 80, height: 40, right: 580, bottom: 140, x: 500, y: 100 }
			: { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 }) as DOMRect;
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	setViewport(WIDTH, HEIGHT);
	delete (HTMLElement.prototype as { animate?: unknown }).animate;
});

const opener = () => document.getElementById('opener') as HTMLButtonElement;
/** The alert dialog: the <dialog> layer, which holds the role, the name and focus. */
const dialog = () => screen.getByRole('alertdialog');
/** The sheet inside it, which draws the glass and is placed. */
const sheet = () => document.querySelector<HTMLElement>('.glass-action-sheet')!;
const labels = (root: Element) => [...root.querySelectorAll('button')].map((b) => b.textContent?.trim());

const ACTIONS: AlertAction[] = [
	{ label: 'Cancel', role: 'cancel' },
	{ label: 'Save Draft' },
	{ label: 'Delete Draft', role: 'destructive' }
];

async function openWith(props: Record<string, unknown>) {
	render(ActionSheetWrapper, { props: { actions: ACTIONS, ...props } });
	opener().focus();
	await fireEvent.click(opener());
	await tick();
}

describe('ActionSheet', () => {
	describe('semantics', () => {
		it('renders nothing while closed', () => {
			render(ActionSheetWrapper, { props: { actions: ACTIONS } });
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('is a modal alertdialog named by its title and described by its message', async () => {
			await openWith({ title: 'Discard changes?', message: 'Your edits will be lost.' });
			expect(dialog()).toHaveAttribute('aria-modal', 'true');
			expect(dialog()).toHaveAccessibleName('Discard changes?');
			expect(dialog()).toHaveAccessibleDescription('Your edits will be lost.');
		});

		it('is named by its label when there is no title, Actions by default', async () => {
			await openWith({});
			expect(dialog()).toHaveAccessibleName('Actions');
			expect(dialog()).not.toHaveAttribute('aria-describedby');
		});

		it('takes a custom label', async () => {
			await openWith({ label: 'Draft options' });
			expect(dialog()).toHaveAccessibleName('Draft options');
		});

		it('makes the page behind inert while open', async () => {
			await openWith({});
			expect(document.getElementById('behind')).toHaveAttribute('inert');
		});
	});

	describe('centred placement', () => {
		it('is centred with no anchor, Cancel last after the other actions', async () => {
			await openWith({ title: 'Draft' });
			expect(sheet()).toHaveAttribute('data-placement', 'centered');
			const groups = sheet().querySelectorAll('.glass-action-sheet-group');
			expect(groups).toHaveLength(2);
			expect(labels(groups[0]!)).toEqual(['Save Draft', 'Delete Draft']);
			expect(labels(groups[1]!)).toEqual(['Cancel']);
			expect(sheet().style.top).toBe('');
		});

		it('uses the centred form on a compact width even with an anchor', async () => {
			setViewport(390);
			await openWith({ anchored: true });
			expect(sheet()).toHaveAttribute('data-placement', 'centered');
			expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
		});

		it('has a single group when no action cancels', async () => {
			await openWith({ actions: [{ label: 'One' }, { label: 'Two' }] });
			expect(sheet().querySelectorAll('.glass-action-sheet-group')).toHaveLength(1);
		});
	});

	describe('compact width with an anchor', () => {
		beforeEach(() => setViewport(390, 844));

		it('stays centred but grows out of its anchor, as on an iPhone', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
				return this.id === 'opener'
					? ({ top: 780, left: 300, width: 60, height: 40, right: 360, bottom: 820, x: 300, y: 780 } as DOMRect)
					: this.classList.contains('glass-action-sheet')
						? ({ top: 300, left: 35, width: 320, height: 240, right: 355, bottom: 540, x: 35, y: 300 } as DOMRect)
						: ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect);
			});
			await openWith({ anchored: true });
			expect(sheet()).toHaveAttribute('data-placement', 'centered');
			expect(sheet()).toHaveClass('grows');
			// Not placed by script: the backdrop centres it.
			expect(sheet().style.top).toBe('');
			expect(animate).toHaveBeenCalledTimes(1);
			const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
			// The first frame lays the sheet over the 60 by 40 opener at (300, 780).
			expect(frames[0]!.transform).toBe('translate(265px, 480px) scale(0.1875, 0.16666666666666666)');
			expect(frames.at(-1)!.transform).toBe('none');
			// Cancel is drawn, as in any centred sheet, and takes focus first.
			expect(screen.getByRole('button', { name: 'Cancel' }).closest('.cancel-group')).not.toHaveClass('concealed');
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('only fades in under reduced motion', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			try {
				await openWith({ anchored: true });
				expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
			} finally {
				document.documentElement.removeAttribute('data-reduced-motion');
			}
		});

		it('scales in from the centre when the anchor has no box, such as a hidden one', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			vi.restoreAllMocks();
			await openWith({ anchored: true });
			expect(sheet()).not.toHaveClass('grows');
			expect(animate).not.toHaveBeenCalled();
		});

		it('keeps the scale in from the CSS when there is no anchor', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			await openWith({});
			expect(sheet()).not.toHaveClass('grows');
			expect(animate).not.toHaveBeenCalled();
		});
	});

	describe('anchored placement', () => {
		it('sits next to its anchor and grows out of it, with its cancel button hidden from sight', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
				return this.id === 'opener'
					? ({ top: 100, left: 500, width: 80, height: 40, right: 580, bottom: 140, x: 500, y: 100 } as DOMRect)
					: ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect);
			});
			await openWith({ anchored: true });
			expect(sheet()).toHaveAttribute('data-placement', 'anchored');
			// jsdom lays out nothing, so the panel is 0 by 0: centred on the anchor, 8px below it.
			expect(sheet().style.top).toBe('148px');
			expect(sheet().style.left).toBe('540px');
			const cancel = screen.getByRole('button', { name: 'Cancel' });
			expect(cancel.closest('.cancel-group')).toHaveClass('concealed');
			expect(animate).toHaveBeenCalledTimes(1);
		});

		it('is centred and scales in when the anchor has no box, at a regular width too', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			vi.restoreAllMocks();
			await openWith({ anchored: true });
			expect(sheet()).toHaveAttribute('data-placement', 'centered');
			expect(sheet()).not.toHaveClass('grows');
			expect(sheet().style.top).toBe('');
			expect(animate).not.toHaveBeenCalled();
			// Cancel is drawn, so it takes focus.
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('keeps Cancel for assistive technology: announced, reachable by Tab, and it cancels', async () => {
			const onCancel = vi.fn();
			await openWith({
				anchored: true,
				actions: [{ label: 'Cancel', role: 'cancel', onclick: onCancel }, { label: 'Save Draft' }, { label: 'Delete Draft', role: 'destructive' }]
			});
			const cancel = screen.getByRole('button', { name: 'Cancel' });
			expect(cancel).not.toHaveAttribute('aria-hidden');
			expect(cancel.tabIndex).toBe(0);
			await fireEvent.click(cancel);
			expect(onCancel).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('focuses the least destructive visible action first, not the hidden Cancel', async () => {
			await openWith({ anchored: true });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save Draft' }));
		});

		it('focuses the sheet itself, not Delete or the hidden Cancel, when every visible action is destructive', async () => {
			const onDelete = vi.fn();
			const onCancel = vi.fn();
			await openWith({
				anchored: true,
				actions: [
					{ label: 'Delete Photo', role: 'destructive', onclick: onDelete },
					{ label: 'Cancel', role: 'cancel', onclick: onCancel }
				]
			});
			expect(document.activeElement).toBe(dialog());
			// Return on the sheet itself runs nothing.
			await fireEvent.keyDown(dialog(), { key: 'Enter' });
			expect(onDelete).not.toHaveBeenCalled();
			// Tab still reaches both buttons: Delete Photo forward, Cancel backward.
			await fireEvent.keyDown(dialog(), { key: 'Tab' });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete Photo' }));
			dialog().focus();
			await fireEvent.keyDown(dialog(), { key: 'Tab', shiftKey: true });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
			// And Escape from the sheet itself cancels.
			dialog().focus();
			await fireEvent.keyDown(dialog(), { key: 'Escape' });
			expect(onCancel).toHaveBeenCalledTimes(1);
			expect(onDelete).not.toHaveBeenCalled();
		});

		/** A 1280 by 800 window with the opener at y=700, a 200px sheet and 52px buttons. */
		function mockLowAnchorLayout() {
			setViewport(1280, 800);
			vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
				return this.id === 'opener'
					? ({ top: 700, left: 500, width: 80, height: 40, right: 580, bottom: 740, x: 500, y: 700 } as DOMRect)
					: ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect);
			});
			// The revealed Cancel is out of the sheet's flow, so the sheet stays 200px whatever has focus.
			vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
				if (this.classList.contains('glass-action-sheet')) return 200;
				return this.tagName === 'BUTTON' ? 52 : 0;
			});
			vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(280);
		}

		it('never moves the sheet when Cancel shows or hides, and reveals Cancel away from the anchor', async () => {
			mockLowAnchorLayout();
			await openWith({ anchored: true });
			// Above the anchor, which sits near the bottom: 700 - 8 - 200.
			expect(sheet().style.top).toBe('492px');
			// Cancel shows above the sheet, away from the anchor: 8px gap and 52px plus 4px of borders.
			expect(sheet().style.getPropertyValue('--_reveal-top')).toBe('-64px');
			const place = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
			place.mockClear();
			screen.getByRole('button', { name: 'Cancel' }).focus();
			await Promise.resolve();
			await tick();
			screen.getByRole('button', { name: 'Save Draft' }).focus();
			await Promise.resolve();
			await tick();
			expect(sheet().style.top).toBe('492px');
			// Focus changes never place the sheet again.
			expect(place).not.toHaveBeenCalled();
		});

		it('opens above the anchor when only the sheet, not the sheet and Cancel, fits below', async () => {
			setViewport(1000, 700);
			vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
				return this.id === 'opener'
					? ({ top: 520, left: 500, width: 80, height: 40, right: 580, bottom: 560, x: 500, y: 520 } as DOMRect)
					: ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect);
			});
			vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
				if (this.classList.contains('glass-action-sheet')) return 100;
				return this.tagName === 'BUTTON' ? 52 : 0;
			});
			vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(280);
			await openWith({
				anchored: true,
				actions: [{ label: 'Delete Photo', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }]
			});
			// 124px below the anchor (700 - 560 - 16) holds the 100px sheet alone, not 100 + 8 + 56 with Cancel.
			// Above: 520 - 8 - 100 = 412, and Cancel shows above that, clear of the anchor.
			expect(sheet().style.top).toBe('412px');
			expect(sheet().style.getPropertyValue('--_reveal-top')).toBe('-64px');
		});

		it('keeps the side it opened on when the window resizes', async () => {
			mockLowAnchorLayout();
			await openWith({ anchored: true });
			expect(sheet().style.top).toBe('492px');
			// Taller now: there is room below, but the sheet stays above its anchor.
			setViewport(1280, 1200);
			await fireEvent(window, new Event('resize'));
			expect(sheet().style.top).toBe('492px');
		});

		it('runs Delete on a press that starts while Cancel is showing (mousedown, focus, mouseup, click)', async () => {
			mockLowAnchorLayout();
			const onDelete = vi.fn();
			const onCancel = vi.fn();
			await openWith({
				anchored: true,
				actions: [
					{ label: 'Delete Photo', role: 'destructive', onclick: onDelete },
					{ label: 'Cancel', role: 'cancel', onclick: onCancel }
				]
			});
			const del = screen.getByRole('button', { name: 'Delete Photo' });
			const cancelButton = screen.getByRole('button', { name: 'Cancel' });
			cancelButton.focus();
			const before = { top: sheet().style.top, left: sheet().style.left };
			await fireEvent.pointerDown(del);
			await fireEvent.mouseDown(del);
			// The browser moves focus on mousedown, which hides Cancel again.
			del.focus();
			await Promise.resolve();
			await tick();
			expect({ top: sheet().style.top, left: sheet().style.left }).toEqual(before);
			await fireEvent.pointerUp(del);
			await fireEvent.mouseUp(del);
			await fireEvent.click(del);
			expect(onDelete).toHaveBeenCalledTimes(1);
			expect(onCancel).not.toHaveBeenCalled();
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('does not re-place a centred sheet when its cancel button takes focus', async () => {
			await openWith({});
			screen.getByRole('button', { name: 'Save Draft' }).focus();
			screen.getByRole('button', { name: 'Cancel' }).focus();
			await Promise.resolve();
			expect(sheet().style.top).toBe('');
		});

		it('focuses Cancel first in the centred form, where it is drawn', async () => {
			await openWith({});
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('focuses the sheet, not the action, when an unanchored sheet has only a destructive action', async () => {
			const onDelete = vi.fn();
			await openWith({ actions: [{ label: 'Delete Photo', role: 'destructive', onclick: onDelete }] });
			expect(document.activeElement).toBe(dialog());
			await fireEvent.keyDown(dialog(), { key: 'Enter' });
			expect(onDelete).not.toHaveBeenCalled();
			// Tab still reaches it.
			await fireEvent.keyDown(dialog(), { key: 'Tab' });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete Photo' }));
		});

		it('focuses the sheet when the centred Cancel is disabled and the rest are destructive', async () => {
			await openWith({
				actions: [
					{ label: 'Delete Photo', role: 'destructive' },
					{ label: 'Cancel', role: 'cancel', disabled: true }
				]
			});
			expect(document.activeElement).toBe(dialog());
		});

		it('does not conceal Cancel in the centred form', async () => {
			await openWith({});
			expect(screen.getByRole('button', { name: 'Cancel' }).closest('.cancel-group')).not.toHaveClass('concealed');
		});

		it('only fades in under reduced motion', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			(HTMLElement.prototype as { animate?: unknown }).animate = animate;
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			try {
				await openWith({ anchored: true });
				expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
			} finally {
				document.documentElement.removeAttribute('data-reduced-motion');
			}
		});

		it('drops to the centred form when the window narrows, clearing the placement', async () => {
			await openWith({ anchored: true });
			expect(sheet().style.top).not.toBe('');
			setViewport(390);
			await fireEvent(window, new Event('resize'));
			await tick();
			expect(sheet()).toHaveAttribute('data-placement', 'centered');
			expect(sheet().style.top).toBe('');
			expect(sheet().style.left).toBe('');
		});
	});

	describe('choosing and dismissing', () => {
		it('runs the chosen action, closes, and returns focus to the opener', async () => {
			const onclick = vi.fn();
			const onClose = vi.fn();
			await openWith({ actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Save', onclick }], onClose });
			await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
			await tick();
			expect(onclick).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alertdialog')).toBeNull();
			expect(document.activeElement).toBe(opener());
		});

		it('focuses the cancel button first', async () => {
			await openWith({});
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('runs cancel on Escape', async () => {
			const cancel = vi.fn();
			await openWith({ actions: [{ label: 'Save' }, { label: 'Cancel', role: 'cancel', onclick: cancel }] });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			expect(cancel).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('runs cancel on a tap outside, but not on a tap inside the panel', async () => {
			const cancel = vi.fn();
			await openWith({ actions: [{ label: 'Save' }, { label: 'Cancel', role: 'cancel', onclick: cancel }] });
			await fireEvent.click(sheet());
			expect(cancel).not.toHaveBeenCalled();
			await fireEvent.click(document.querySelector('.glass-action-sheet-backdrop')!);
			expect(cancel).toHaveBeenCalledTimes(1);
		});

		it('just closes on Escape when no action cancels', async () => {
			const one = vi.fn();
			const onClose = vi.fn();
			await openWith({ actions: [{ label: 'One', onclick: one }], onClose });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			expect(one).not.toHaveBeenCalled();
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(document.getElementById('state')!.textContent).toBe('closed');
		});

		it('stays open while the cancel action is disabled', async () => {
			await openWith({ actions: [{ label: 'Save' }, { label: 'Cancel', role: 'cancel', disabled: true }] });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			await fireEvent.click(document.querySelector('.glass-action-sheet-backdrop')!);
			expect(sheet()).toBeInTheDocument();
		});

		it('ignores a disabled action', async () => {
			const onclick = vi.fn();
			await openWith({ actions: [{ label: 'Save', disabled: true, onclick }] });
			const save = screen.getByRole('button', { name: 'Save' });
			expect(save).toBeDisabled();
			save.removeAttribute('disabled');
			await fireEvent.click(save);
			expect(onclick).not.toHaveBeenCalled();
		});

		it('keeps Tab inside the sheet', async () => {
			await openWith({});
			const last = screen.getByRole('button', { name: 'Cancel' });
			last.focus();
			await fireEvent.keyDown(last, { key: 'Tab' });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save Draft' }));
		});

		it('marks destructive, cancel and preferred buttons', async () => {
			await openWith({ actions: [...ACTIONS, { label: 'Publish', preferred: true }] });
			expect(screen.getByRole('button', { name: 'Delete Draft' })).toHaveClass('destructive');
			expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('cancel');
			expect(screen.getByRole('button', { name: 'Publish' })).toHaveClass('preferred');
		});
	});

	it('warns about an empty label but still renders', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await openWith({ actions: [{ label: '' }] });
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('[glasslikeui] ActionSheet: an action has an empty label'));
		expect(sheet()).toBeInTheDocument();
	});
});
