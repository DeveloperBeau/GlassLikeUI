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
import { BODY_DRAG_SLOP } from '../../src/lib/actions/sheetBodyDrag';
import { SHEET_TRANSITION } from '../../src/lib/actions/dragSnapMath';

/**
 * Dragging the Sheet down by its body. A press in the content arms a candidate
 * that becomes a drag once it moves down past the slop with the content at the
 * top. Time is faked, the viewport is 1000px, the sheet opens at a 50% detent.
 */

const FUZZ_SEED = 20261129;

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
const body = (c: HTMLElement) => c.querySelector<HTMLElement>('.sheet-content')!;
const text = (c: HTMLElement) => c.querySelector<HTMLElement>('.content')!;

async function finishExit() {
	await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);
}

async function settleEntry() {
	await vi.advanceTimersByTimeAsync(20);
	await tick();
}

type PointerKind = 'mouse' | 'touch' | 'pen';

/** A press at startY, then `steps` moves spread evenly to (endX, endY), then a release there. */
async function bodyDrag(
	from: Element,
	startY: number,
	endY: number,
	opts: { ms?: number; steps?: number; endX?: number; pointerType?: PointerKind } = {}
) {
	const { ms = 2000, steps = 10, endX = 0, pointerType = 'mouse' } = opts;
	const base = { pointerId: 1, pointerType };
	await fireEvent.pointerDown(from, { ...base, clientX: 0, clientY: startY, button: 0 });
	for (let i = 1; i <= steps; i++) {
		performanceNow += ms / steps;
		await fireEvent.pointerMove(from, {
			...base,
			clientX: (endX * i) / steps,
			clientY: startY + ((endY - startY) * i) / steps
		});
	}
	await fireEvent.pointerUp(from, { ...base, clientX: endX, clientY: endY });
}

function open(props: Record<string, unknown> = {}) {
	const onClose = vi.fn();
	const result = render(SheetWrapper, { props: { isOpen: true, title: 'Options', onClose, ...props } });
	return { ...result, onClose };
}

/** Make the content a scroller scrolled to `top`. */
function scrollable(el: HTMLElement, top: number) {
	el.style.overflowY = 'auto';
	Object.defineProperty(el, 'scrollHeight', { value: 2000, configurable: true });
	Object.defineProperty(el, 'clientHeight', { value: 300, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: top, configurable: true, writable: true });
}

function stubReducedMotionQuery() {
	const mq = (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' });
	vi.stubGlobal('matchMedia', mq);
	Object.defineProperty(window, 'matchMedia', { value: mq, configurable: true });
}

function unstubMatchMedia() {
	// @ts-expect-error removing the stub
	delete window.matchMedia;
}

describe('drag to dismiss from the body', () => {
	describe.each<PointerKind>(['mouse', 'touch', 'pen'])('with a %s pointer', (pointerType) => {
		it('closes the sheet once when the body is pulled past the threshold', async () => {
			const { container, onClose } = open();
			await settleEntry();
			await bodyDrag(text(container), 500, 750, { pointerType });
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'closing');
			expect(sheetY(container)).toBe('100vh');
			await finishExit();
			expect(sheet(container)).toBeNull();
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	it('follows the finger one to one once the drag has started, with no jump by the slop', async () => {
		const { container } = open();
		await settleEntry();
		await fireEvent.pointerDown(text(container), { pointerId: 1, clientY: 500, button: 0 });
		await fireEvent.pointerMove(text(container), { pointerId: 1, clientY: 510 });
		expect(sheetY(container)).toBe('50vh');
		await fireEvent.pointerMove(text(container), { pointerId: 1, clientY: 610 });
		expect(sheetY(container)).toBe('60vh');
	});

	it('snaps back to the detent after a short pull, stays open and never closes', async () => {
		const { container, onClose } = open();
		await settleEntry();
		await bodyDrag(text(container), 500, 560);
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS * 2);
		expect(onClose).not.toHaveBeenCalled();
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
		expect(sheetY(container)).toBe('50vh');
	});

	it('dismisses on a quick downward flick of the body', async () => {
		const { container, onClose } = open();
		await settleEntry();
		// 40px in 20ms is 2000px/s, far short of the distance threshold.
		await bodyDrag(text(container), 500, 540, { ms: 20, steps: 4 });
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(sheetY(container)).toBe('100vh');
	});

	it('does not move or dismiss the sheet when the content is scrolled down', async () => {
		const { container, onClose } = open();
		await settleEntry();
		scrollable(body(container), 120);
		await bodyDrag(text(container), 300, 900, { ms: 20, steps: 12 });
		expect(onClose).not.toHaveBeenCalled();
		expect(sheetY(container)).toBe('50vh');
		expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
	});

	it('drags again once the scrolled content is back at the top', async () => {
		const { container, onClose } = open();
		await settleEntry();
		scrollable(body(container), 0);
		await bodyDrag(text(container), 300, 700);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it.each([
		['upward', 0, 400],
		['sideways', 300, 500],
		['diagonal', 200, 700]
	])('never moves the sheet when the first move is %s', async (_name, endX, endY) => {
		const { container, onClose } = open();
		await settleEntry();
		await fireEvent.pointerDown(text(container), { pointerId: 1, clientX: 0, clientY: 500, button: 0 });
		// The first move past the slop sets the direction for the rest of the gesture.
		await fireEvent.pointerMove(text(container), {
			pointerId: 1,
			clientX: endX / 10,
			clientY: 500 + (endY - 500) / 10
		});
		expect(sheetY(container)).toBe('50vh');
		// Even a long pull down afterwards stays with the page.
		for (let i = 2; i <= 10; i++) {
			await fireEvent.pointerMove(text(container), { pointerId: 1, clientX: 0, clientY: 500 + i * 60 });
		}
		await fireEvent.pointerUp(text(container), { pointerId: 1, clientX: 0, clientY: 1100 });
		expect(sheetY(container)).toBe('50vh');
		expect(onClose).not.toHaveBeenCalled();
	});

	it('does nothing for a single jump, which has no move inside the slop to start from', async () => {
		const { container, onClose } = open();
		await settleEntry();
		await bodyDrag(text(container), 500, 900, { steps: 1 });
		expect(onClose).not.toHaveBeenCalled();
		expect(sheetY(container)).toBe('50vh');
	});

	describe('taps and controls', () => {
		let capture: ReturnType<typeof vi.fn>;
		let proto: { setPointerCapture?: unknown };
		let original: unknown;

		beforeEach(() => {
			capture = vi.fn();
			proto = HTMLElement.prototype as unknown as { setPointerCapture?: unknown };
			original = proto.setPointerCapture;
			proto.setPointerCapture = capture;
		});

		afterEach(() => {
			proto.setPointerCapture = original;
		});

		it('lets a tap on plain content reach it, with no pointer capture', async () => {
			const onContentClick = vi.fn();
			const { container } = open({ onContentClick });
			await settleEntry();
			const el = text(container);
			await fireEvent.pointerDown(el, { pointerId: 1, clientY: 500, button: 0 });
			await fireEvent.pointerUp(el, { pointerId: 1, clientY: 500 });
			await fireEvent.click(el);
			expect(capture).not.toHaveBeenCalled();
			expect(onContentClick).toHaveBeenCalledTimes(1);
			expect(sheetY(container)).toBe('50vh');
		});

		it('takes pointer capture only after the press has pulled down past the slop', async () => {
			const { container } = open();
			await settleEntry();
			const el = text(container);
			await fireEvent.pointerDown(el, { pointerId: 1, clientY: 500, button: 0 });
			await fireEvent.pointerMove(el, { pointerId: 1, clientY: 500 + BODY_DRAG_SLOP - 1 });
			expect(capture).not.toHaveBeenCalled();
			await fireEvent.pointerMove(el, { pointerId: 1, clientY: 500 + BODY_DRAG_SLOP + 2 });
			expect(capture).toHaveBeenCalledTimes(1);
		});

		it.each([
			['a button', '.content-button'],
			['an input', '.content-input']
		])('never starts a drag from a press on %s in the content', async (_name, selector) => {
			const { container, onClose } = open({ controls: true });
			await settleEntry();
			await bodyDrag(container.querySelector(selector)!, 300, 900, { ms: 20, steps: 12 });
			expect(capture).not.toHaveBeenCalled();
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
		});
	});

	describe('after a body drag that snapped back', () => {
		const paths: [string, (c: HTMLElement) => Promise<unknown>][] = [
			['Escape', async () => fireEvent.keyDown(window, { key: 'Escape' })],
			['the close button', async () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))],
			['a backdrop click', async (c) => fireEvent.click(backdrop(c)!)]
		];
		it.each(paths)('still closes once with %s', async (_name, close) => {
			const { container, onClose } = open();
			await settleEntry();
			await bodyDrag(text(container), 500, 560);
			expect(onClose).not.toHaveBeenCalled();
			await close(container);
			expect(onClose).toHaveBeenCalledTimes(1);
			await finishExit();
			expect(sheet(container)).toBeNull();
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	describe('after a body dismiss', () => {
		it('returns focus to the opener and leaves the page siblings no longer inert', async () => {
			const opener = document.createElement('button');
			opener.textContent = 'Open';
			const page = document.createElement('main');
			document.body.append(opener, page);
			opener.focus();
			const { container } = open();
			await settleEntry();
			expect(page.hasAttribute('inert')).toBe(true);
			await bodyDrag(text(container), 500, 750);
			await finishExit();
			expect(sheet(container)).toBeNull();
			expect(document.activeElement).toBe(opener);
			expect(page.hasAttribute('inert')).toBe(false);
			expect(opener.hasAttribute('inert')).toBe(false);
		});
	});

	describe('interactiveDismissDisabled and draggable', () => {
		it('never closes however far and fast the body is pulled', async () => {
			const { container, onClose } = open({ interactiveDismissDisabled: true });
			await settleEntry();
			await bodyDrag(text(container), 200, 990, { ms: 20, steps: 20 });
			expect(onClose).not.toHaveBeenCalled();
			expect(sheet(container)).toHaveAttribute('data-sheet-state', 'open');
			await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS * 2);
			expect(sheet(container)).not.toBeNull();
			expect(sheetY(container)).not.toBe('100vh');
		});

		it('does nothing for a body drag when draggable is false', async () => {
			const { container, onClose } = open({ draggable: false });
			await settleEntry();
			await bodyDrag(text(container), 200, 900, { ms: 20, steps: 20 });
			expect(onClose).not.toHaveBeenCalled();
			expect(sheetY(container)).toBe('50vh');
		});
	});

	describe('reduced motion', () => {
		const signals: [string, () => void, () => void][] = [
			[
				'data-reduced-motion="true"',
				() => document.documentElement.setAttribute('data-reduced-motion', 'true'),
				() => {}
			],
			['the prefers-reduced-motion media query', stubReducedMotionQuery, unstubMatchMedia]
		];

		describe.each(signals)('with %s', (_name, on, off) => {
			beforeEach(on);
			afterEach(off);

			it('snaps a short body drag back with no animated transition', async () => {
				const { container, onClose } = open();
				await settleEntry();
				await bodyDrag(text(container), 500, 560);
				expect(sheetY(container)).toBe('50vh');
				expect(sheet(container)!.style.transition).toBe('none');
				expect(onClose).not.toHaveBeenCalled();
			});

			it('unmounts at once after a body dismiss, with no exit animation', async () => {
				const { container, onClose } = open();
				await settleEntry();
				await bodyDrag(text(container), 500, 750);
				expect(onClose).toHaveBeenCalledTimes(1);
				expect(sheet(container)).toBeNull();
				expect(backdrop(container)).toBeNull();
			});
		});

		it('animates the snap back when no reduced motion signal is on', async () => {
			vi.stubGlobal('matchMedia', () => ({ matches: false }));
			Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false }), configurable: true });
			try {
				const { container } = open();
				await settleEntry();
				await bodyDrag(text(container), 500, 560);
				expect(sheet(container)!.style.transition).toBe(SHEET_TRANSITION);
			} finally {
				unstubMatchMedia();
			}
		});
	});

	describe('data-scroll-at-top', () => {
		it('is true on open, false once scrolled down, and true again at the top', async () => {
			const { container } = open();
			await settleEntry();
			const el = body(container);
			expect(el).toHaveAttribute('data-scroll-at-top', 'true');
			Object.defineProperty(el, 'scrollTop', { value: 40, configurable: true, writable: true });
			await fireEvent.scroll(el);
			await tick();
			expect(el).toHaveAttribute('data-scroll-at-top', 'false');
			Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
			await fireEvent.scroll(el);
			await tick();
			expect(el).toHaveAttribute('data-scroll-at-top', 'true');
		});
	});

	describe('compiled CSS', () => {
		const css = () => compile(sheetSource, { filename: 'Sheet.svelte', css: 'external' }).css?.code ?? '';

		it('gives .sheet-content touch-action pan-x pan-y', () => {
			expect(css()).toMatch(/\.sheet-content[^{,]*\{[^}]*touch-action:\s*pan-x pan-y/);
		});

		it('gives the at-top content touch-action pan-x pan-down inside @supports for pan-down', () => {
			expect(css()).toMatch(
				/@supports\s*\(touch-action:\s*pan-down\)\s*\{\s*\.sheet-content\[data-scroll-at-top=['"]true['"]\][^{]*\{[^}]*touch-action:\s*pan-x pan-down/
			);
		});
	});

	describe('horizontal travel and other pointers', () => {
		const down = (c: HTMLElement, x: number, y: number, id = 1) =>
			fireEvent.pointerDown(text(c), { pointerId: id, clientX: x, clientY: y, button: 0 });
		const move = (c: HTMLElement, x: number, y: number, id = 1) =>
			fireEvent.pointerMove(text(c), { pointerId: id, clientX: x, clientY: y });

		it('measures sideways travel from the press, so a press far from the left edge still drags', async () => {
			const { container } = open();
			await settleEntry();
			await down(container, 200, 500);
			await move(container, 200, 530);
			await move(container, 200, 630);
			expect(sheetY(container)).toBe('60vh');
		});

		it('still drags a pull down with a few px of sideways drift', async () => {
			const { container } = open();
			await settleEntry();
			await down(container, 200, 500);
			await move(container, 205, 530);
			await move(container, 205, 630);
			expect(sheetY(container)).toBe('60vh');
		});

		it('gives a mostly sideways first move back to the page for the rest of the gesture', async () => {
			const { container, onClose } = open();
			await settleEntry();
			await down(container, 200, 500);
			await move(container, 260, 520);
			await move(container, 260, 900);
			await fireEvent.pointerUp(text(container), { pointerId: 1, clientX: 260, clientY: 900 });
			expect(sheetY(container)).toBe('50vh');
			expect(onClose).not.toHaveBeenCalled();
		});

		it.each([
			['lifts', 'pointerUp'],
			['is cancelled', 'pointerCancel']
		] as const)('keeps the armed press when another pointer %s', async (_name, kind) => {
			const { container } = open();
			await settleEntry();
			await down(container, 0, 500, 1);
			await fireEvent[kind](text(container), { pointerId: 2, clientX: 0, clientY: 500 });
			await move(container, 0, 530, 1);
			await move(container, 0, 630, 1);
			expect(sheetY(container)).toBe('60vh');
		});
	});

	describe(`fuzz, seed ${FUZZ_SEED}`, () => {
		it('closes exactly when the release is more than 150px below where the drag started', async () => {
			await fc.assert(
				fc.asyncProperty(
					fc.integer({ min: 9, max: 480 }),
					fc.integer({ min: 2, max: 25 }),
					async (distance, steps) => {
						// The drag starts on the first move that has travelled 8px, and is measured from there.
						let startMove = 0;
						for (let i = 1; i <= steps; i++) {
							if ((distance * i) / steps >= 8) {
								startMove = (distance * i) / steps;
								break;
							}
						}
						const pulled = distance - startMove;
						// The 150px line is 0.3 of the 0.5 detent on a 1000px viewport.
						fc.pre(Math.abs(pulled - 150) > 0.5);
						const onClose = vi.fn();
						const { container, unmount } = render(SheetWrapper, {
							props: { isOpen: true, title: 'T', onClose }
						});
						await settleEntry();
						await bodyDrag(text(container), 300, 300 + distance, { ms: 100000, steps });
						expect(onClose).toHaveBeenCalledTimes(pulled > 150 ? 1 : 0);
						unmount();
						document.body.innerHTML = '';
					}
				),
				{ seed: FUZZ_SEED, numRuns: 60 }
			);
		}, scaledTimeout(750));
	});
});
