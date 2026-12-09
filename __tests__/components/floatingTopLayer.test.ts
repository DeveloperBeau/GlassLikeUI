/// <reference types="vite/client" />
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import MenuWrapper from '../wrappers/MenuWrapper.svelte';
import MenuRichWrapper from '../wrappers/MenuRichWrapper.svelte';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

// Where the panel goes is the detector's call, tested on its own in
// floatingLayer.test.ts. Here each test says what it found.
const layer = vi.hoisted(() => ({ clips: true }));
vi.mock('../../src/lib/actions/floatingLayer', () => ({ needsTopLayer: () => layer.clips, watchInPlace: () => () => {} }));

type Proto = { showPopover?: () => void };
const proto = HTMLElement.prototype as unknown as Proto;

const TRIGGER = { top: 100, left: 40, width: 80, height: 30 };

function rect(r: { top: number; left: number; width: number; height: number }): DOMRect {
	return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => r } as DOMRect;
}

/** jsdom lays nothing out: give the trigger a box and every panel a size. */
function fakeLayout(trigger: { top: number; left: number; width: number; height: number }) {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return this.classList.contains('glass-menu-trigger') ? rect(trigger) : rect({ top: 0, left: 0, width: 250, height: 172 });
	});
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(250);
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(172);
}

let shown: HTMLElement[];

beforeEach(() => {
	Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
	Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
	shown = [];
	layer.clips = true;
	proto.showPopover = function (this: HTMLElement) {
		shown.push(this);
	};
});

afterEach(() => {
	delete proto.showPopover;
	vi.restoreAllMocks();
});

async function openMenu(name = 'Projects') {
	await fireEvent.click(screen.getByRole('button', { name }));
	await tick();
	await tick();
	return document.querySelector<HTMLElement>('.glass-menu-panel')!;
}

describe('Menu in the top layer', () => {
	it('shows the panel as a manual popover where something around it would clip it', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel).toHaveAttribute('popover', 'manual');
		expect(shown).toEqual([panel]);
		expect(panel.dataset.floating).toBe('true');
		expect(panel.dataset.layer).toBe('top');
	});

	it('floats the panel in place, fixed by its trigger, where nothing around it would clip it', async () => {
		layer.clips = false;
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel).not.toHaveAttribute('popover');
		expect(shown).toEqual([]);
		expect(panel.dataset.floating).toBe('true');
		expect(panel.dataset.layer).toBe('page');
		expect(panel.style.top).toBe('138px');
		expect(panel.style.left).toBe('40px');
	});

	it('floats in place even without popover support where nothing clips it', async () => {
		layer.clips = false;
		delete proto.showPopover;
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel.dataset.layer).toBe('page');
		expect(panel.style.top).toBe('138px');
	});

	it('decides again on each open', async () => {
		layer.clips = false;
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const first = await openMenu();
		expect(first.dataset.layer).toBe('page');
		await openMenu();
		layer.clips = true;
		const second = await openMenu();
		expect(second.dataset.layer).toBe('top');
		expect(shown).toEqual([second]);
	});

	it('places the panel 8px below its trigger, against the viewport', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel.style.top).toBe('138px');
		expect(panel.style.left).toBe('40px');
		expect(panel.dataset.side).toBe('bottom');
		// It scales from the trigger's centre: 40px in, 15px above its top edge clamped to 0.
		expect(panel.style.transformOrigin).toBe('40px 0px');
	});

	it('flips above its trigger when there is no room below', async () => {
		fakeLayout({ ...TRIGGER, top: 760 });
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel.dataset.side).toBe('top');
		expect(panel.style.top).toBe(`${760 - 8 - 172}px`);
		// It fits above, so the cap is the room there, not its own height.
		expect(panel.style.maxHeight).toBe(`${760 - 8 - 8}px`);
	});

	it('lines its end edge up with the trigger when align is end', async () => {
		fakeLayout({ ...TRIGGER, left: 300 });
		render(MenuWrapper, { props: { align: 'end' } });
		const panel = await openMenu();
		// 300 + 80 - 250, kept 8px inside the 390px viewport.
		expect(panel.style.left).toBe('130px');
	});

	it('follows its trigger on scroll, keeping its side', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		vi.restoreAllMocks();
		fakeLayout({ ...TRIGGER, top: 700 });
		const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			cb(0);
			return 1;
		});
		window.dispatchEvent(new Event('scroll'));
		expect(frame).toHaveBeenCalled();
		// Locked below: it stays the gap under the trigger, capped to the room
		// left there, and scrolls inside rather than flipping or covering it.
		expect(panel.dataset.side).toBe('bottom');
		expect(panel.style.top).toBe(`${700 + 30 + 8}px`);
		expect(panel.style.maxHeight).toBe(`${844 - 738 - 8}px`);
		window.dispatchEvent(new Event('resize'));
		expect(frame).toHaveBeenCalledTimes(2);
	});

	it('goes off screen with a trigger scrolled out of view, rather than covering the page', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		const capped = panel.style.maxHeight;
		expect(capped).toBe(`${844 - 138 - 8}px`);
		vi.restoreAllMocks();
		fakeLayout({ ...TRIGGER, top: 2000 });
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			cb(0);
			return 1;
		});
		window.dispatchEvent(new Event('scroll'));
		expect(panel.style.top).toBe('2038px');
		// It keeps the height it had, rather than shrinking to the room off screen.
		expect(panel.style.maxHeight).toBe(capped);
	});

	it('stops following once closed', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		await openMenu();
		// jsdom hides any [popover] element from role queries, so these look up the DOM.
		await fireEvent.keyDown(document.querySelector('.glass-menu-panel')!, { key: 'Escape' });
		await tick();
		const frame = vi.spyOn(window, 'requestAnimationFrame');
		window.dispatchEvent(new Event('scroll'));
		expect(frame).not.toHaveBeenCalled();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
	});

	it('reopens in the top layer each time', async () => {
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		await openMenu();
		await openMenu();
		const panel = await openMenu();
		expect(shown).toHaveLength(2);
		expect(shown[1]).toBe(panel);
	});

	it('keeps a submenu inside the floating panel', async () => {
		fakeLayout(TRIGGER);
		render(MenuRichWrapper);
		const panel = await openMenu('Options');
		await fireEvent.click(panel.querySelector('.menu-submenu-trigger')!);
		await tick();
		expect(panel.querySelector('.menu-submenu-panel')).not.toBeNull();
		expect(shown).toEqual([panel]);
	});

	it('focuses the first item without scrolling while floating', async () => {
		fakeLayout(TRIGGER);
		const focus = vi.spyOn(HTMLElement.prototype, 'focus');
		render(MenuWrapper);
		await openMenu();
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it('lets focus scroll the first item into view where the panel cannot float', async () => {
		delete proto.showPopover;
		fakeLayout(TRIGGER);
		const focus = vi.spyOn(HTMLElement.prototype, 'focus');
		render(MenuWrapper);
		await openMenu();
		expect(focus).toHaveBeenCalledWith({ preventScroll: false });
	});

	it('stays absolutely positioned under its trigger where the browser has no popover support', async () => {
		delete proto.showPopover;
		fakeLayout(TRIGGER);
		render(MenuWrapper);
		const panel = await openMenu();
		expect(panel).not.toHaveAttribute('popover');
		expect(panel.dataset.floating).toBeUndefined();
		expect(panel.style.top).toBe('');
		const frame = vi.spyOn(window, 'requestAnimationFrame');
		window.dispatchEvent(new Event('scroll'));
		expect(frame).not.toHaveBeenCalled();
	});

	it('resets the browser popover box and fixes the panel to the viewport while floating', () => {
		const rules = componentRules(menuSource);
		const d = declarationsOf(rules, ".glass-menu-panel[data-floating='true']")!;
		expect(d.position).toBe('fixed');
		expect(d.inset).toBe('auto');
		expect(d.margin).toBe('0');
		expect(d.color).toBe('inherit');
		// 100dvh follows the iOS toolbars; 100vh stays for engines without dvh.
		expect(d['max-height']).toBe('calc(100dvh - 16px)');
		expect(menuSource).toMatch(/max-height: calc\(100vh - 16px\);\s*max-height: calc\(100dvh - 16px\);/);
		expect(d['overflow-y']).toBe('auto');
		// The absolute placement stays as the fallback.
		const base = declarationsOf(rules, '.glass-menu-panel')!;
		expect(base.position).toBe('absolute');
		expect(base['z-index']).toBe('200');
	});
});
