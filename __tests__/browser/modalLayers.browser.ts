import { describe, it, expect, afterEach } from 'vitest';
import { commands } from 'vitest/browser';
import { mount, unmount, flushSync, tick } from 'svelte';
import ModalLayersHarness from './ModalLayersHarness.svelte';

/**
 * Safari on iOS 26 and later tints the strip under its toolbar to match a
 * modal dialog's ::backdrop, and fills it with the page background for
 * anything else in the top layer. So the dimmed overlays are modal dialogs
 * with the dim on ::backdrop, and a Menu or anchored Popover goes in the top
 * layer only where something around it would clip it.
 */

type Props = { around?: 'plain' | 'overflow' | 'transform'; page?: string; clearGlass?: boolean };
let app: ReturnType<typeof mount> | null = null;

function render(props: Props = {}) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ModalLayersHarness, { target, props });
	flushSync();
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	window.scrollTo(0, 0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(50);
}

async function settled(el: Element): Promise<void> {
	await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
}

function paints(el: Element, x: number, y: number): boolean {
	const hit = document.elementFromPoint(x, y);
	return hit !== null && el.contains(hit);
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = (name: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!;

function escape(target: Element) {
	target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

async function openMenu(name: string) {
	button(name).click();
	await tick();
	await until(() => document.querySelector<HTMLElement>(`.glass-menu-panel[data-floating='true']`) !== null);
	const panels = [...document.querySelectorAll<HTMLElement>('.glass-menu-panel')];
	const panel = panels.at(-1)!;
	await settled(panel);
	return panel;
}

function isTopLayer(el: Element): boolean {
	try {
		return el.matches(':popover-open');
	} catch {
		return false;
	}
}

describe('Menu: in place unless something around it clips it', () => {
	it.each([
		['a plain card', 'plain', 'page'],
		['a card that only hides overflow', 'overflow', 'page'],
		['a card with a transform', 'transform', 'top']
	] as const)('in %s it floats in the %s layer, whole and 8px under its button', async (_n, around, layer) => {
		render({ around });
		const panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe(layer);
		expect(isTopLayer(panel)).toBe(layer === 'top');
		expect(getComputedStyle(panel).position).toBe('fixed');
		const trigger = $('.glass-menu-trigger').getBoundingClientRect();
		const box = panel.getBoundingClientRect();
		expect(Math.round(box.top - trigger.bottom)).toBe(8);
		// It reaches past the card, and every part of it is drawn above the page.
		const card = $('.card').getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(card.bottom + 20);
		const x = box.left + box.width / 2;
		expect(paints(panel, x, box.top + 12)).toBe(true);
		expect(paints(panel, x, box.bottom - 6)).toBe(true);
	});

	it.each(['plain', 'transform'] as const)('in a %s card it closes on Escape and on a press outside, giving focus back', async (around) => {
		render({ around });
		const panel = await openMenu('Options');
		expect(panel.contains(document.activeElement)).toBe(true);
		escape(panel);
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
		expect(document.activeElement).toBe($('.glass-menu-trigger'));
		await openMenu('Options');
		$('.card-text').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await tick();
		expect(document.querySelector('.glass-menu-panel')).toBeNull();
	});

	it('decides again on each open', async () => {
		render({ around: 'plain' });
		let panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('page');
		escape(panel);
		await tick();
		$('.card').style.transform = 'translateZ(0)';
		panel = await openMenu('Options');
		expect(panel.dataset.layer).toBe('top');
		expect(isTopLayer(panel)).toBe(true);
	});
});

describe('anchored Popover: in place unless something around it clips it', () => {
	it.each([
		['plain', 'page'],
		['overflow', 'page'],
		['transform', 'top']
	] as const)('in a %s card it shows in the %s layer, whole, and closes on Escape', async (around, layer) => {
		render({ around });
		const source = button('Details');
		source.click();
		await tick();
		const panel = $('.glass-popover-panel');
		await until(() => panel.parentElement!.style.visibility !== 'hidden');
		await settled(panel);
		const host = panel.parentElement!;
		expect(host.dataset.layer).toBe(layer);
		expect(isTopLayer(host)).toBe(layer === 'top');
		const box = panel.getBoundingClientRect();
		const from = source.getBoundingClientRect();
		expect(box.top).toBeGreaterThanOrEqual(from.bottom);
		expect(paints(panel, box.left + box.width / 2, box.bottom - 6)).toBe(true);
		escape(panel);
		await tick();
		expect(document.querySelector('.glass-popover-panel')).toBeNull();
		expect(document.activeElement).toBe(source);
	});
});

describe('dimmed overlays are modal dialogs with the dim on ::backdrop', () => {
	it.each([
		['Alert', 'Alert', '.glass-alert-backdrop', 'rgba(0, 0, 0, 0.4)'],
		['ActionSheet', 'Actions', '.glass-action-sheet-backdrop', 'rgba(0, 0, 0, 0.4)'],
		['Sheet', 'Sheet', '.sheet-root', 'rgba(0, 0, 0, 0.4)'],
		['Popover on a phone', 'Popover sheet', '.glass-popover-layer', 'rgba(0, 0, 0, 0.3)']
	])('%s', async (_n, opener, selector, dim) => {
		render();
		const from = button(opener);
		from.focus();
		from.click();
		await tick();
		const layer = $<HTMLDialogElement>(selector);
		await until(() => layer.matches(':modal'));
		expect(layer.tagName).toBe('DIALOG');
		expect(layer.matches(':modal')).toBe(true);
		expect(getComputedStyle(layer, '::backdrop').backgroundColor).toBe(dim);
		// The dialog box draws no dim of its own.
		expect(getComputedStyle(layer).backgroundColor).toBe('rgba(0, 0, 0, 0)');
		// The page behind cannot take focus.
		const behind = button('Behind');
		behind.focus();
		expect(document.activeElement).not.toBe(behind);
		// Escape closes it, and focus goes back to the page.
		escape(document.activeElement ?? layer);
		await until(() => !document.querySelector(selector));
		expect(document.querySelector(selector)).toBeNull();
		expect(document.activeElement).toBe(from);
	});

	// The accessibility tree is read through the Chrome DevTools Protocol.
	it.runIf(navigator.userAgent.includes('Chrome')).each([
		['Alert', 'Alert', '.glass-alert-backdrop', ['alertdialog', 'Delete board?']],
		['ActionSheet', 'Actions', '.glass-action-sheet-backdrop', ['alertdialog', 'Delete this photo?']],
		['Sheet', 'Sheet', '.sheet-root', ['dialog', 'Sheet with a menu']],
		['Popover on a phone', 'Popover sheet', '.glass-popover-layer', ['dialog', 'As a sheet']]
	])('%s is named once, with no unnamed dialog around it', async (_n, opener, selector, named) => {
		render();
		button(opener).click();
		await tick();
		await until(() => $(selector).matches(':modal'));
		const tree = (await commands.chromiumAxTree()).filter((node) => !node.ignored);
		const dialogs = tree.filter((node) => node.role === 'dialog' || node.role === 'alertdialog');
		expect(dialogs.map((node) => [node.role, node.name])).toEqual([named]);
	});

	it('reads the ::backdrop dim for the tone of the glass above it', async () => {
		// Clear glass over #aaaaaa: dark text holds on the page, but under the
		// 40% dim the backdrop is dark, so the text turns light.
		render({ page: '#aaaaaa', clearGlass: true });
		button('Alert').click();
		await tick();
		const alert = $('.glass-alert');
		await until(() => alert.dataset.glassTone === 'dark');
		expect(alert.dataset.glassTone).toBe('dark');
	});
});

describe('a Menu inside a modal dialog stays above it and usable', () => {
	it('in a Sheet, where the glass around it lifts it into the top layer', async () => {
		render();
		button('Sheet').click();
		await tick();
		await until(() => $('.sheet-root').matches(':modal'));
		await wait(500);
		const panel = await openMenu('Sheet options');
		expect(panel.dataset.layer).toBe('top');
		const box = panel.getBoundingClientRect();
		expect(paints(panel, box.left + box.width / 2, box.top + box.height / 2)).toBe(true);
		expect(panel.closest('[inert]')).toBeNull();
		const item = [...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')][0]!;
		item.focus();
		expect(document.activeElement).toBe(item);
		escape(panel);
		await tick();
		// Escape closed the menu, not the sheet.
		expect(document.querySelector('.sheet-root')?.matches(':modal')).toBe(true);
		const again = await openMenu('Sheet options');
		[...again.querySelectorAll<HTMLElement>('[role^="menuitem"]')][0]!.click();
		await tick();
		expect($('.picked').textContent).toBe('sheet item');
	});

	it('in a modal dialog with nothing clipping it, where it floats in place', async () => {
		render();
		button('Raw dialog').click();
		await tick();
		const panel = await openMenu('Raw options');
		expect(panel.dataset.layer).toBe('page');
		expect(isTopLayer(panel)).toBe(false);
		const box = panel.getBoundingClientRect();
		// It reaches past the dialog's box, drawn above the dialog and the page.
		const dialog = $('.raw').getBoundingClientRect();
		expect(box.bottom).toBeGreaterThan(dialog.bottom);
		expect(paints(panel, box.left + box.width / 2, box.bottom - 6)).toBe(true);
		[...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')][0]!.click();
		await tick();
		expect($('.picked').textContent).toBe('raw item');
	});
});
