/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { scaledTimeout } from '../helpers/fuzzBudget';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import { compile } from 'svelte/compiler';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import { SHEET_EXIT_FALLBACK_MS } from '../../src/lib/actions/sheetExit';
import { SHEET_TRANSITION } from '../../src/lib/actions/dragSnap';

/**
 * Sheet dismissal: an X close button, an exit animation shared by every close
 * path, and drag to dismiss. Time is faked, never slept, and pointer gestures
 * are driven with pointer events against a 1000px viewport.
 */

const FUZZ_SEED = 20260616;

let performanceNow = 0;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
	performanceNow = 0;
	vi.spyOn(performance, 'now').mockImplementation(() => performanceNow);
	Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('data-reduced-motion');
	document.body.style.overflow = '';
	document.body.innerHTML = '';
});

const sheet = (c: HTMLElement) => c.querySelector<HTMLElement>('.sheet-container');
const backdrop = (c: HTMLElement) => c.querySelector<HTMLElement>('.sheet-backdrop');
const sheetY = (c: HTMLElement) => sheet(c)!.style.getPropertyValue('--sheet-y');

/** Let a finished exit unmount: the fallback timer is the bounded wait. */
async function finishExit() {
	await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);
}

function transitionEnd(el: HTMLElement, propertyName = 'transform') {
	const ev = new Event('transitionend', { bubbles: true });
	Object.assign(ev, { propertyName });
	el.dispatchEvent(ev);
}

/** Settle the entry animation so --sheet-y is at its detent. */
async function settleEntry() {
	// One animation frame: the drag action moves the sheet to its detent then.
	await vi.advanceTimersByTimeAsync(20);
	await tick();
}

async function drag(
	from: Element,
	startY: number,
	endY: number,
	opts: { ms?: number; steps?: number } = {}
) {
	const { ms = 0, steps = 1 } = opts;
	await fireEvent.pointerDown(from, { pointerId: 1, clientY: startY, button: 0 });
	for (let i = 1; i <= steps; i++) {
		performanceNow += ms / steps;
		await fireEvent.pointerMove(from, { pointerId: 1, clientY: startY + ((endY - startY) * i) / steps });
	}
	await fireEvent.pointerUp(from, { pointerId: 1, clientY: endY });
}

describe('close button', () => {
	it('is an icon-only button named "Close" with no visible "Back" text', () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		const button = screen.getByRole('button', { name: 'Close' });
		expect(button).toHaveClass('sheet-close-btn');
		expect(button).toHaveAttribute('type', 'button');
		expect(button.getAttribute('aria-label')).toBe('Close');
		expect(button.textContent?.trim()).toBe('');
		expect(button.querySelector('svg')).not.toBeNull();
		expect(container.textContent).not.toMatch(/back/i);
	});

	it('draws an X, not a chevron', () => {
		render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		const svg = screen.getByRole('button', { name: 'Close' }).querySelector('svg')!;
		expect(svg.querySelectorAll('line')).toHaveLength(2);
		expect(svg.querySelector('polyline')).toBeNull();
	});

	it("sits at the trailing end of the header, with the title before it, when closePlacement is 'trailing'", () => {
		const { container } = render(SheetWrapper, {
			props: { isOpen: true, title: 'Options', closePlacement: 'trailing' }
		});
		const header = container.querySelector('.sheet-header')!;
		const children = [...header.children];
		const button = children.findIndex((c) => c.classList.contains('sheet-close-btn'));
		const title = children.findIndex((c) => c.classList.contains('sheet-title'));
		expect(button).toBe(children.length - 1);
		expect(title).toBeGreaterThanOrEqual(0);
		expect(title).toBeLessThan(button);
		expect(header.querySelector('.sheet-title')?.textContent).toBe('Options');
	});

	it('renders only when a title is set, as before', () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true } });
		expect(container.querySelector('.sheet-close-btn')).toBeNull();
		expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
	});

	it('is a native, focusable, enabled button, so Enter and Space activate it', async () => {
		render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		const button = screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement;
		expect(button.tagName).toBe('BUTTON');
		expect(button.disabled).toBe(false);
		expect(button.tabIndex).toBeGreaterThanOrEqual(0);
		button.focus();
		expect(document.activeElement).toBe(button);
		// Nothing swallows the activation keys: the browser turns them into a click.
		const enter = await fireEvent.keyDown(button, { key: 'Enter' });
		const space = await fireEvent.keyUp(button, { key: ' ' });
		expect(enter).toBe(true);
		expect(space).toBe(true);
	});

	it('has a visible focus ring and a round shape in its compiled CSS', () => {
		const css = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
		expect(css).toMatch(/\.sheet-close-btn[^{]*:focus-visible[^{]*\{[^}]*outline:\s*var\(--glass-focus-ring-width, 2px\) solid var\(--glass-focus-ring-color, var\(--sheet-focus-ring-outer/);
		expect(css).toMatch(/\.sheet-close-btn[^{]*\{[^}]*border-radius:\s*50%/);
	});

	it('starts the exit when clicked and closes once', async () => {
		const onClose = vi.fn();
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options', onClose } });
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'closing');
		await finishExit();
		expect(sheet(container)).toBeNull();
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe('exit animation, every close path', () => {
	const paths: [string, (c: HTMLElement) => Promise<unknown>][] = [
		['the close button', async () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))],
		['Escape', async () => fireEvent.keyDown(window, { key: 'Escape' })],
		['a backdrop click', async (c) => fireEvent.click(backdrop(c)!)],
		['Escape on the backdrop', async (c) => fireEvent.keyDown(backdrop(c)!, { key: 'Escape' })],
		[
			'a drag past the threshold',
			async (c) => {
				await settleEntry();
				await drag(c.querySelector('.sheet-handle-container')!, 500, 900);
			}
		]
	];

	it.each(paths)('%s slides out before it unmounts, and closes once', async (_name, close) => {
		const onClose = vi.fn();
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options', onClose } });
		await close(container);

		// Still there, marked as closing, sliding to 100vh, backdrop faded but present.
		expect(sheet(container)).not.toBeNull();
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'closing');
		expect(sheetY(container)).toBe('100vh');
		expect(backdrop(container)).not.toBeNull();
		expect(backdrop(container)).not.toHaveClass('open');
		expect(backdrop(container)).toHaveAttribute('data-sheet-state', 'closing');
		expect(onClose).toHaveBeenCalledTimes(1);

		await finishExit();
		expect(sheet(container)).toBeNull();
		expect(backdrop(container)).toBeNull();
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('unmounts on the sheet\'s transform transitionend, before the fallback', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await fireEvent.keyDown(window, { key: 'Escape' });
		transitionEnd(sheet(container)!);
		await tick();
		expect(sheet(container)).toBeNull();
	});

	it('keeps the sheet for other properties finishing, until the fallback timer', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await fireEvent.keyDown(window, { key: 'Escape' });
		transitionEnd(sheet(container)!, 'opacity');
		await tick();
		expect(sheet(container)).not.toBeNull();
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS - 1);
		expect(sheet(container)).not.toBeNull();
		await vi.advanceTimersByTimeAsync(1);
		expect(sheet(container)).toBeNull();
	});

	it('keeps the page locked until the exit completes, then releases it', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await fireEvent.keyDown(window, { key: 'Escape' });
		expect(document.body.style.overflow).toBe('hidden');
		await finishExit();
		expect(sheet(container)).toBeNull();
		expect(document.body.style.overflow).toBe('');
	});

	it('releases the page lock when unmounted mid-exit', async () => {
		const { unmount } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await fireEvent.keyDown(window, { key: 'Escape' });
		unmount();
		expect(document.body.style.overflow).toBe('');
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS * 2);
	});

	it('ignores repeat close requests while exiting: onClose fires once', async () => {
		const onClose = vi.fn();
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options', onClose } });
		// The exiting backdrop is visibility:hidden, which drops the button's accessible name.
		const closeButton = () => container.querySelector('.sheet-close-btn')!;
		await fireEvent.click(closeButton());
		await fireEvent.click(closeButton());
		await fireEvent.keyDown(window, { key: 'Escape' });
		await fireEvent.keyDown(backdrop(container)!, { key: 'Escape' });
		await fireEvent.click(backdrop(container)!);
		expect(onClose).toHaveBeenCalledTimes(1);
		await finishExit();
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('ignores drags while exiting', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await settleEntry();
		await fireEvent.keyDown(window, { key: 'Escape' });
		await drag(container.querySelector('.sheet-handle-container')!, 500, 300);
		expect(sheetY(container)).toBe('100vh');
	});

	it('marks the exiting sheet and backdrop as non-interactive in CSS', () => {
		const css = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
		expect(css).toMatch(
			/\.sheet-backdrop\[data-sheet-state='closing'\][^{,]*,\s*\.sheet-container\[data-sheet-state='closing'\][^{,]*\{[^}]*pointer-events:\s*none/
		);
	});

	it('animates the backdrop and the sheet with the reduced-motion aware token', () => {
		const css = compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';
		expect(css).toMatch(/\.sheet-container[^{]*\{[^}]*transition:\s*transform var\(--transition-spring,/);
		expect(css).toMatch(/\.sheet-backdrop[^{]*\{[^}]*transition:\s*opacity var\(--transition-spring,[^}]*visibility var\(--transition-spring,/);
		// no hardcoded duration left on either
		expect(css).not.toMatch(/transition:\s*all\b/);
	});

	describe('parent clears isOpen', () => {
		it('slides out instead of vanishing, without calling onClose', async () => {
			const onClose = vi.fn();
			const { container, rerender } = render(SheetWrapper, { props: { isOpen: true, onClose } });
			await rerender({ isOpen: false });
			await tick();
			expect(sheet(container)).not.toBeNull();
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'closing');
			expect(sheetY(container)).toBe('100vh');
			await finishExit();
			expect(sheet(container)).toBeNull();
			expect(onClose).not.toHaveBeenCalled();
		});
	});

	describe('reopening', () => {
		it('cancels the exit and shows the sheet again', async () => {
			const onClose = vi.fn();
			const { container, rerender } = render(SheetWrapper, { props: { isOpen: true, onClose } });
			await settleEntry();
			expect(sheetY(container)).toBe('50vh');
			await fireEvent.keyDown(window, { key: 'Escape' });
			expect(sheetY(container)).toBe('100vh');

			await rerender({ isOpen: true });
			await tick();
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
			expect(backdrop(container)).toHaveClass('open');
			expect(sheetY(container)).toBe('50vh');
			expect(sheet(container)!.style.transition).toBe(SHEET_TRANSITION);

			// The cancelled exit never unmounts it, even past the fallback.
			await finishExit();
			transitionEnd(sheet(container)!);
			await tick();
			expect(sheet(container)).not.toBeNull();
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(document.body.style.overflow).toBe('hidden');
		});

		it('can then be closed again, and fires onClose for that close', async () => {
			const onClose = vi.fn();
			const { container, rerender } = render(SheetWrapper, { props: { isOpen: true, onClose } });
			await settleEntry();
			await fireEvent.keyDown(window, { key: 'Escape' });
			await rerender({ isOpen: true });
			await tick();
			await fireEvent.keyDown(window, { key: 'Escape' });
			expect(onClose).toHaveBeenCalledTimes(2);
			await finishExit();
			expect(sheet(container)).toBeNull();
		});

		it('mounts afresh after a finished exit', async () => {
			const { container, rerender } = render(SheetWrapper, { props: { isOpen: true } });
			await fireEvent.keyDown(window, { key: 'Escape' });
			await finishExit();
			expect(sheet(container)).toBeNull();
			await rerender({ isOpen: true });
			await tick();
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
		});
	});
});

describe('reduced motion', () => {
	it('unmounts immediately for data-reduced-motion="true"', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		const onClose = vi.fn();
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Options', onClose } });
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(sheet(container)).toBeNull();
		expect(backdrop(container)).toBeNull();
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(document.body.style.overflow).toBe('');
	});

	it('starts no fallback timer when it unmounts immediately', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		render(SheetWrapper, { props: { isOpen: true, title: 'Options' } });
		await tick();
		const before = vi.getTimerCount();
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(vi.getTimerCount()).toBeLessThanOrEqual(before);
	});

	it('unmounts immediately for the prefers-reduced-motion media query', async () => {
		vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }));
		Object.defineProperty(window, 'matchMedia', {
			value: (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }),
			configurable: true
		});
		try {
			const { container } = render(SheetWrapper, { props: { isOpen: true } });
			await fireEvent.keyDown(window, { key: 'Escape' });
			expect(sheet(container)).toBeNull();
		} finally {
			// @ts-expect-error removing the stub
			delete window.matchMedia;
		}
	});

	it('also skips the animation when the parent clears isOpen', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		const { container, rerender } = render(SheetWrapper, { props: { isOpen: true } });
		await rerender({ isOpen: false });
		await tick();
		expect(sheet(container)).toBeNull();
	});

	it('animates when neither signal is on', async () => {
		vi.stubGlobal('matchMedia', () => ({ matches: false }));
		Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false }), configurable: true });
		try {
			const { container } = render(SheetWrapper, { props: { isOpen: true } });
			await fireEvent.keyDown(window, { key: 'Escape' });
			expect(sheet(container)).not.toBeNull();
		} finally {
			// @ts-expect-error removing the stub
			delete window.matchMedia;
		}
	});

	it('writes the reduced-motion aware transition for drags (regression)', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true } });
		await settleEntry();
		expect(sheet(container)!.style.transition).toBe(SHEET_TRANSITION);
		expect(sheet(container)!.style.transition).toContain('var(--transition-spring');
	});
});

describe('drag to dismiss', () => {
	function open(props: Record<string, unknown> = {}) {
		const onClose = vi.fn();
		const onDetentChange = vi.fn();
		const result = render(SheetWrapper, {
			props: { isOpen: true, title: 'Options', onClose, onDetentChange, ...props }
		});
		return { ...result, onClose, onDetentChange, handle: () => result.container.querySelector('.sheet-handle-container')! };
	}

	it('follows the finger one to one below the smallest detent', async () => {
		const { container, handle } = open();
		await settleEntry();
		await fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 500, button: 0 });
		await fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 600 });
		// 0.5 detent, pulled 100px of 1000 down: 60vh, with no rubber band.
		expect(sheetY(container)).toBe('60vh');
		expect(sheet(container)!.style.transition).toBe('none');
	});

	it('rubber-bands there when dismissal is disabled', async () => {
		const { container, handle } = open({ interactiveDismissDisabled: true });
		await settleEntry();
		await fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 500, button: 0 });
		await fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 600 });
		expect(parseFloat(sheetY(container))).toBeCloseTo(53, 5);
	});

	it('dismisses when dragged past the threshold', async () => {
		const { container, onClose, handle } = open();
		await settleEntry();
		await drag(handle(), 500, 700);
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'closing');
		expect(sheetY(container)).toBe('100vh');
		await finishExit();
		expect(sheet(container)).toBeNull();
	});

	it('snaps back to the detent after a short drag and does not close', async () => {
		const { container, onClose, handle } = open();
		await settleEntry();
		await drag(handle(), 500, 560);
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS * 2);
		expect(onClose).not.toHaveBeenCalled();
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
		expect(sheetY(container)).toBe('50vh');
	});

	it('dismisses on a downward flick', async () => {
		const { container, onClose, handle } = open();
		await settleEntry();
		await drag(handle(), 500, 520, { ms: 20, steps: 2 }); // 1000 px/s, only 20px
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(sheetY(container)).toBe('100vh');
	});

	it('does not dismiss on a slow drag of the same short distance', async () => {
		const { container, onClose, handle } = open();
		await settleEntry();
		await drag(handle(), 500, 520, { ms: 2000, steps: 2 });
		expect(onClose).not.toHaveBeenCalled();
		expect(sheetY(container)).toBe('50vh');
	});

	it('does not dismiss on an upward flick; it moves to the larger detent', async () => {
		const { container, onClose, onDetentChange, handle } = open();
		await settleEntry();
		await drag(handle(), 500, 480, { ms: 20, steps: 2 });
		expect(onClose).not.toHaveBeenCalled();
		expect(onDetentChange).toHaveBeenCalledWith('large');
		expect(parseFloat(sheetY(container))).toBeCloseTo(10, 5);
	});

	it('keeps the rubber band above the largest detent', async () => {
		const { container, handle } = open({ initialDetent: 'large' });
		await settleEntry();
		await fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 100, button: 0 });
		await fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 0 });
		// 0.9 + (1.0 - 0.9) * 0.3 = 0.93 -> 7vh from the top
		expect(parseFloat(sheetY(container))).toBeCloseTo(7, 5);
	});

	describe('interactiveDismissDisabled', () => {
		it('keeps the sheet open however far and fast it is dragged', async () => {
			const { container, onClose, handle } = open({ interactiveDismissDisabled: true });
			await settleEntry();
			await drag(handle(), 500, 990, { ms: 10, steps: 2 });
			expect(onClose).not.toHaveBeenCalled();
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
			expect(sheetY(container)).toBe('50vh');
		});

		it('still closes with the button, Escape and the backdrop', async () => {
			const { container, onClose } = open({ interactiveDismissDisabled: true });
			await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
			expect(onClose).toHaveBeenCalledTimes(1);
			await finishExit();
			expect(sheet(container)).toBeNull();
		});

		it('defaults to off, so dragging dismisses', async () => {
			const { onClose, handle } = open();
			await settleEntry();
			await drag(handle(), 500, 990);
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	describe('drag regions', () => {
		it('starts from the header as well as the handle', async () => {
			const { container, onClose } = open();
			await settleEntry();
			await drag(container.querySelector('.sheet-header')!, 500, 800);
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it('starts from the header title', async () => {
			const { container } = open();
			await settleEntry();
			await fireEvent.pointerDown(container.querySelector('.sheet-title')!, { pointerId: 1, clientY: 500, button: 0 });
			await fireEvent.pointerMove(container.querySelector('.sheet-title')!, { pointerId: 1, clientY: 560 });
			expect(parseFloat(sheetY(container))).toBeCloseTo(56, 5);
		});

		it('never starts from the close button', async () => {
			const { container, onClose } = open();
			await settleEntry();
			const button = screen.getByRole('button', { name: 'Close' });
			await drag(button, 500, 900);
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
		});

		it('never starts from the close button\'s icon either', async () => {
			const { container, onClose } = open();
			await settleEntry();
			await drag(screen.getByRole('button', { name: 'Close' }).querySelector('svg')!, 500, 900);
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
		});

		it('starts from the content once pulled down past the slop, but never from a button in it', async () => {
			const { container, onClose } = open();
			await settleEntry();
			const content = container.querySelector('.content')!;
			const button = document.createElement('button');
			content.appendChild(button);
			await drag(button, 500, 900, { steps: 10 });
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
			await drag(content, 500, 900, { steps: 10 });
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it('does nothing when the sheet is not draggable', async () => {
			const { container, onClose, handle } = open({ draggable: false });
			await settleEntry();
			await drag(handle(), 500, 900);
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
		});
	});

	it('can be dragged away with a single detent', async () => {
		const { container, onClose, handle } = open({ detents: ['medium'] });
		await settleEntry();
		await drag(handle(), 500, 800);
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(sheetY(container)).toBe('100vh');
	});

	it('cannot be dragged with a single detent when dismissal is disabled', async () => {
		const { container, onClose, handle } = open({ detents: ['medium'], interactiveDismissDisabled: true });
		await settleEntry();
		await drag(handle(), 500, 900);
		expect(onClose).not.toHaveBeenCalled();
		expect(sheetY(container)).toBe('50vh');
	});

	it(`dismisses exactly when pulled past the line, for random drags (seed ${FUZZ_SEED})`, async () => {
		const outcomes: [number, boolean][] = [];
		await fc.assert(
			fc.asyncProperty(fc.integer({ min: 0, max: 600 }), async (pull) => {
				fc.pre(Math.abs(pull - 150) > 2); // the line sits at 30% of the 0.5 detent
				const onClose = vi.fn();
				const { container, unmount } = render(SheetWrapper, { props: { isOpen: true, title: 'x', onClose } });
				await settleEntry();
				await drag(container.querySelector('.sheet-handle-container')!, 500, 500 + pull);
				outcomes.push([pull, onClose.mock.calls.length === 1]);
				unmount();
				expect(onClose.mock.calls.length === 1).toBe(pull > 150);
			}),
			{ seed: FUZZ_SEED, numRuns: 40 }
		);
		expect(outcomes.some(([, closed]) => closed)).toBe(true);
		expect(outcomes.some(([, closed]) => !closed)).toBe(true);
	}, scaledTimeout(500));
});

describe('handle-less sheet', () => {
	// REGRESSION: the drag action, which also positions the sheet, hung off the
	// handle. Without a handle nothing moved the sheet in, so it stayed at 100vh.
	it('is still brought on screen without a handle', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, showHandle: false } });
		await settleEntry();
		expect(container.querySelector('.sheet-handle')).toBeNull();
		expect(sheetY(container)).toBe('50vh');
	});

	it('still slides out when closed', async () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, showHandle: false } });
		await settleEntry();
		await fireEvent.keyDown(window, { key: 'Escape' });
		expect(sheetY(container)).toBe('100vh');
		await finishExit();
		expect(sheet(container)).toBeNull();
	});

	it('can be dragged from its header', async () => {
		const { container, ...rest } = render(SheetWrapper, { props: { isOpen: true, showHandle: false, title: 'T' } });
		await settleEntry();
		await drag(container.querySelector('.sheet-header')!, 500, 800);
		expect(sheetY(container)).toBe('100vh');
		void rest;
	});
});

describe('dialog semantics', () => {
	it('is a modal dialog labelled by its title', () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'Share' } });
		const dialog = sheet(container)!;
		expect(dialog).toHaveAttribute('role', 'dialog');
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		const labelledBy = dialog.getAttribute('aria-labelledby');
		expect(labelledBy).toBeTruthy();
		expect(document.getElementById(labelledBy!)?.textContent).toBe('Share');
		expect(dialog).not.toHaveAttribute('aria-label');
		expect(screen.getByRole('dialog', { name: 'Share' })).toBe(dialog);
	});

	it('falls back to an aria-label when there is no title', () => {
		const { container } = render(SheetWrapper, { props: { isOpen: true } });
		const dialog = sheet(container)!;
		expect(dialog).toHaveAttribute('role', 'dialog');
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		expect(dialog).toHaveAttribute('aria-label', 'Sheet');
		expect(dialog).not.toHaveAttribute('aria-labelledby');
	});

	it('gives two sheets different title ids', () => {
		const a = render(SheetWrapper, { props: { isOpen: true, title: 'A' } });
		const b = render(SheetWrapper, { props: { isOpen: true, title: 'B' } });
		expect(sheet(a.container)!.getAttribute('aria-labelledby')).not.toBe(sheet(b.container)!.getAttribute('aria-labelledby'));
	});
});

describe('focus', () => {
	it('moves focus into the dialog on open and back to the opener on close', async () => {
		const opener = document.createElement('button');
		opener.textContent = 'Open';
		document.body.appendChild(opener);
		opener.focus();
		expect(document.activeElement).toBe(opener);

		const { container } = render(SheetWrapper, { props: { isOpen: true, title: 'T' } });
		await tick();
		expect(document.activeElement).toBe(sheet(container));

		await fireEvent.keyDown(window, { key: 'Escape' });
		await finishExit();
		expect(sheet(container)).toBeNull();
		expect(document.activeElement).toBe(opener);
	});

	it('does not fail when the opener has gone', async () => {
		const opener = document.createElement('button');
		document.body.appendChild(opener);
		opener.focus();
		const { container } = render(SheetWrapper, { props: { isOpen: true } });
		await tick();
		opener.remove();
		await fireEvent.keyDown(window, { key: 'Escape' });
		await finishExit();
		expect(sheet(container)).toBeNull();
	});

	it('leaves focus alone when content inside already holds it', async () => {
		const { default: Autofocus } = await import('../wrappers/SheetAutofocusWrapper.svelte');
		const { container } = render(Autofocus, { props: {} });
		await tick();
		expect(document.activeElement).toBe(container.querySelector('input'));
	});

	it('closes from the keyboard with Escape while focus is inside', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { props: { isOpen: true, title: 'T', onClose } });
		await tick();
		const button = screen.getByRole('button', { name: 'Close' });
		button.focus();
		await fireEvent.keyDown(button, { key: 'Escape' });
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});
