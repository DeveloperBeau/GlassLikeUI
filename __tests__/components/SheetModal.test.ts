/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import SheetButtonsWrapper from '../wrappers/SheetButtonsWrapper.svelte';
import { SHEET_EXIT_FALLBACK_MS } from '../../src/lib/actions/sheetExit';

/**
 * A modal sheet keeps the page behind it inert and keeps Tab inside itself.
 * jsdom neither enforces inert nor moves focus on Tab, so these tests assert the
 * attributes the browser acts on, and drive the keydown handling directly.
 */

const FUZZ_SEED = 20260703;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
	document.head.append(...detached);
	detached = [];
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.style.overflow = '';
	document.body.innerHTML = '';
});

const PAGE = `
	<div id="app">
		<nav id="nav"><button id="nav-btn">Nav</button></nav>
		<main id="main">
			<button id="page-btn">Page</button>
			<div id="slot"></div>
			<p id="tail">Tail</p>
		</main>
		<footer id="foot"></footer>
	</div>
	<aside id="aside"></aside>`;

function mountPage() {
	document.body.insertAdjacentHTML('afterbegin', PAGE);
	return document.getElementById('slot') as HTMLElement;
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;

// Every Tab press reads computed styles, and jsdom works each one out by
// matching every injected component rule, which is most of a walk's time. No
// rule of the library changes what Tab can reach in an open sheet, so the long
// walks run without them. They go back afterwards for the other tests.
let detached: Element[] = [];
function detachComponentStyles() {
	detached = [...document.head.querySelectorAll('style')];
	for (const style of detached) style.remove();
}
const isInert = (id: string) => byId(id).hasAttribute('inert');
const finishExit = () => vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);

/** Everything outside the slot, as markup: the host page the sheet must leave untouched. */
function hostMarkup(): string {
	const clone = byId('app').cloneNode(true) as HTMLElement;
	clone.querySelector('#slot')!.innerHTML = '';
	return clone.outerHTML + byId('aside').outerHTML;
}

describe('inert page behind the sheet', () => {
	it('makes the siblings at every level up to the body inert while open', () => {
		render(SheetWrapper, { target: mountPage(), props: { isOpen: true } });
		for (const id of ['page-btn', 'tail', 'nav', 'foot', 'aside']) expect(isInert(id)).toBe(true);
	});

	it('never makes an ancestor of the sheet inert', () => {
		render(SheetWrapper, { target: mountPage(), props: { isOpen: true } });
		for (const id of ['slot', 'main', 'app']) expect(isInert(id)).toBe(false);
		expect(document.body.hasAttribute('inert')).toBe(false);
		expect(document.querySelector('.sheet-backdrop')!.hasAttribute('inert')).toBe(false);
		expect(document.querySelector('.sheet-container')!.hasAttribute('inert')).toBe(false);
	});

	it('keeps a sheet nested in page content interactive', async () => {
		const onPick = vi.fn();
		render(SheetButtonsWrapper, { target: mountPage(), props: { onPick } });
		const buttons = [...document.querySelectorAll<HTMLButtonElement>('.sheet-container button')];
		expect(buttons).toHaveLength(3);
		for (const button of buttons) {
			expect(button.closest('[inert]')).toBeNull();
			button.focus();
			expect(document.activeElement).toBe(button);
		}
		await fireEvent.click(document.querySelector('.pick')!);
		expect(onPick).toHaveBeenCalledTimes(1);
	});

	it('leaves a sibling the host made inert as it was, and clears only its own', async () => {
		const slot = mountPage();
		byId('nav').setAttribute('inert', '');
		const { rerender } = render(SheetWrapper, { target: slot, props: { isOpen: true } });
		expect(isInert('nav')).toBe(true);
		expect(isInert('foot')).toBe(true);
		await rerender({ isOpen: false });
		await finishExit();
		expect(isInert('nav')).toBe(true);
		for (const id of ['page-btn', 'tail', 'foot', 'aside']) expect(byId(id).hasAttribute('inert')).toBe(false);
	});

	it('restores the page to exactly its prior attributes once the exit finishes', async () => {
		const slot = mountPage();
		byId('foot').setAttribute('inert', '');
		byId('tail').className = 'keep';
		const before = hostMarkup();
		const { rerender } = render(SheetWrapper, { target: slot, props: { isOpen: true } });
		expect(hostMarkup()).not.toBe(before);
		await rerender({ isOpen: false });
		await finishExit();
		expect(hostMarkup()).toBe(before);
	});

	it('keeps the page inert while the sheet is sliding out', async () => {
		const { rerender } = render(SheetWrapper, { target: mountPage(), props: { isOpen: true } });
		await rerender({ isOpen: false });
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS - 100);
		expect(document.querySelector('.sheet-container')).not.toBeNull();
		expect(isInert('nav')).toBe(true);
		await finishExit();
		expect(document.querySelector('.sheet-container')).toBeNull();
		expect(isInert('nav')).toBe(false);
	});

	it('restores the page when the sheet is unmounted while open', () => {
		const slot = mountPage();
		const before = hostMarkup();
		const { unmount } = render(SheetWrapper, { target: slot, props: { isOpen: true } });
		expect(isInert('aside')).toBe(true);
		unmount();
		expect(hostMarkup()).toBe(before);
	});

	it('does nothing to the page while closed', () => {
		const slot = mountPage();
		const before = hostMarkup();
		render(SheetWrapper, { target: slot, props: { isOpen: false } });
		expect(hostMarkup()).toBe(before);
	});

	it('leaves no stale inert after a reopen during the exit, and none after the next close', async () => {
		const slot = mountPage();
		const before = hostMarkup();
		const { rerender } = render(SheetWrapper, { target: slot, props: { isOpen: true } });
		await rerender({ isOpen: false });
		await vi.advanceTimersByTimeAsync(100);
		await rerender({ isOpen: true });
		await tick();
		// Reopened: the page is inert exactly once, not doubled or dropped.
		for (const id of ['page-btn', 'tail', 'nav', 'foot', 'aside']) expect(isInert(id)).toBe(true);
		await finishExit();
		expect(document.querySelector('.sheet-container')).not.toBeNull();
		expect(isInert('nav')).toBe(true);

		await rerender({ isOpen: false });
		await finishExit();
		expect(document.querySelector('.sheet-container')).toBeNull();
		expect(hostMarkup()).toBe(before);
	});

	it('hands focus back to the opener after the page stops being inert', async () => {
		const slot = mountPage();
		const opener = byId('page-btn');
		opener.focus();
		// A browser refuses focus on an inert element, so the opener must be clear by then.
		const inertWhenFocused: boolean[] = [];
		const focus = opener.focus.bind(opener);
		vi.spyOn(opener, 'focus').mockImplementation((options) => {
			inertWhenFocused.push(opener.hasAttribute('inert'));
			focus(options);
		});
		const { rerender } = render(SheetWrapper, { target: slot, props: { isOpen: true } });
		expect(document.activeElement).toBe(document.querySelector('.sheet-container'));
		await rerender({ isOpen: false });
		await finishExit();
		expect(inertWhenFocused).toEqual([false]);
		expect(document.activeElement).toBe(opener);
	});
});

describe('Tab stays inside the sheet', () => {
	const tab = (shiftKey = false, from: Element = document.activeElement ?? document.body) => {
		const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
		from.dispatchEvent(event);
		return event;
	};
	const sheetEl = () => document.querySelector<HTMLElement>('.sheet-container')!;
	// The grabber is a slider and the first stop, ahead of the close button.
	const focusables = () => [
		...document.querySelectorAll<HTMLElement>('.sheet-container button, .sheet-container [role="slider"]')
	];

	it('sends Tab on the last focusable element to the first', () => {
		render(SheetButtonsWrapper, { props: { count: 2 } });
		const all = focusables();
		const [first, last] = [all[0], all.at(-1)];
		last!.focus();
		const event = tab();
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(first);
	});

	it('sends Shift+Tab on the first focusable element to the last', () => {
		render(SheetButtonsWrapper, { props: { count: 2 } });
		const all = focusables();
		const [first, last] = [all[0], all.at(-1)];
		first!.focus();
		const event = tab(true);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(last);
	});

	it('sends Tab from the container to the first and Shift+Tab to the last', () => {
		render(SheetButtonsWrapper, { props: { count: 2 } });
		const all = focusables();
		const [first, last] = [all[0], all.at(-1)];
		sheetEl().focus();
		tab();
		expect(document.activeElement).toBe(first);
		sheetEl().focus();
		tab(true);
		expect(document.activeElement).toBe(last);
	});

	it('takes a step between two inner elements itself', () => {
		render(SheetButtonsWrapper, { props: { count: 2 } });
		const all = focusables();
		const [, middle] = all;
		middle!.focus();
		expect(tab().defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(all[2]);
		expect(tab(true).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(middle);
	});

	it('keeps focus on the container when nothing inside can take it', () => {
		// One detent, so the grabber is not a slider either.
		render(SheetWrapper, { props: { isOpen: true, detents: ['large'] } });
		expect(document.querySelector('.sheet-container button, .sheet-container [tabindex="0"]')).toBeNull();
		expect(document.activeElement).toBe(sheetEl());
		expect(tab().defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(sheetEl());
		expect(tab(true).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(sheetEl());
	});

	it('pulls focus into the sheet when it is on the page behind', () => {
		const slot = mountPage();
		render(SheetButtonsWrapper, { target: slot, props: { count: 1 } });
		const outside = byId('nav-btn');
		outside.focus();
		tab(false, outside);
		expect(document.activeElement).toBe(focusables()[0]);
	});

	it('does not trap Tab once the sheet is closing', async () => {
		const { rerender } = render(SheetButtonsWrapper, { props: { count: 1 } });
		const last = focusables().at(-1)!;
		last.focus();
		await rerender({ isOpen: false });
		expect(tab(false, last).defaultPrevented).toBe(false);
	});

	it('does not touch Tab while the sheet is closed', () => {
		render(SheetWrapper, { props: { isOpen: false } });
		expect(tab(false, document.body).defaultPrevented).toBe(false);
	});

	it('ignores other keys', () => {
		render(SheetButtonsWrapper, { props: { count: 1 } });
		const last = focusables().at(-1)!;
		last.focus();
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		last.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(last);
	});

	// One test per focusable count, each with its own random walk of presses.
	it.each([0, 1, 2, 3, 4, 5, 6, 7])(
		`never lets focus leave over a seeded random walk of Tab and Shift+Tab with %i buttons in the content (seed ${FUZZ_SEED})`,
		(count) => {
			document.body.insertAdjacentHTML(
				'afterbegin',
				'<button id="pre">p</button><div id="slot"></div><button id="post">p</button>'
			);
			render(SheetButtonsWrapper, { target: byId('slot'), props: { count } });
			const box = sheetEl();
			detachComponentStyles();
			fc.assert(
				fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 30 }), (presses) => {
					box.focus();
					for (const shift of presses) {
						const event = tab(shift);
						if (!event.defaultPrevented) {
							// The browser's own step: next tab stop in document order, page buttons included.
							const order = [...document.querySelectorAll<HTMLElement>('button, [role="slider"]')];
							const at = order.indexOf(document.activeElement as HTMLElement);
							order[at + (shift ? -1 : 1)]?.focus();
						}
						expect(box.contains(document.activeElement)).toBe(true);
					}
				}),
				{ seed: FUZZ_SEED, numRuns: 25 }
			);
		}
	);
});
