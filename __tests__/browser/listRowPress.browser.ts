/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import { commands } from 'vitest/browser';
import ListRowPressHarness from './ListRowPressHarness.svelte';

/**
 * A held ListRow shrinks a little, as a menu row does, only where the row is
 * its own link or button. Its hit layer keeps a press near its edge on it.
 * A plain interactive row, which matches :active while a control in it is
 * held, does not shrink, so a press near that control's edge still clicks
 * it. A row being swiped does not shrink either. And a destructive Button
 * added to toned glass after it was measured has its danger text measured.
 */

let app: ReturnType<typeof mount> | null = null;

async function render(scene: 'rows' | 'late-delete') {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ListRowPressHarness, { target, props: { scene } });
	flushSync();
	await tick();
	return app as unknown as { edit: () => void };
}

afterEach(async () => {
	await commands.mouse([['up'], ['move', -1, -1]]);
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-theme');
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function frames(count: number) {
	for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
}

const page = () => document.querySelector<HTMLElement>('.press-page')!;
const scale = (element: Element) => getComputedStyle(element).scale;
const shrunk = (element: Element) => !['none', '1'].includes(scale(element));

/** Presses 2px inside the right edge of an element, holds while the shrink runs, and lets go there. */
async function pressNearEdge(element: HTMLElement, whileHeld?: () => void) {
	const box = element.getBoundingClientRect();
	const [x, y] = [box.right - 2, box.top + box.height / 2];
	await commands.mouse([['move', x, y], ['down']]);
	// Past any transition, so the shrink has run.
	await wait(300);
	whileHeld?.();
	await commands.mouse([['up'], ['move', -1, -1]]);
	await frames(2);
}

describe('a held ListRow', () => {
	it('that is its own button shrinks and still takes a press let go near its edge', async () => {
		await render('rows');
		const row = document.querySelector<HTMLElement>('.press-button-row')!;
		let held = false;
		await pressNearEdge(row, () => {
			held = shrunk(row);
		});
		expect(held, 'the row did not shrink while held').toBe(true);
		expect(page().dataset.rowClicks).toBe('1');
	});

	it('that is its own link shrinks and still takes a press let go near its edge', async () => {
		await render('rows');
		const row = document.querySelector<HTMLElement>('.press-link-row')!;
		let clicks = 0;
		const count = (event: Event) => {
			if ((event.target as Element).closest('.press-link-row')) {
				clicks++;
				event.preventDefault();
			}
		};
		document.addEventListener('click', count, true);
		try {
			let held = false;
			await pressNearEdge(row, () => {
				held = shrunk(row);
			});
			expect(held, 'the row did not shrink while held').toBe(true);
			expect(clicks).toBe(1);
		} finally {
			document.removeEventListener('click', count, true);
		}
	});

	it('that only holds a control does not shrink, so a press near the control edge clicks it', async () => {
		await render('rows');
		const row = document.querySelector<HTMLElement>('.press-div-row')!;
		const control = document.querySelector<HTMLElement>('.press-trailing')!;
		let held = true;
		await pressNearEdge(control, () => {
			held = shrunk(row);
		});
		expect(held, 'the row shrank under the held control').toBe(false);
		expect(page().dataset.trailingClicks).toBe('1');
	});

	it('does not shrink while it is swiped', async () => {
		await render('rows');
		const row = document.querySelector<HTMLElement>('.press-swipe-row')!;
		const swipe = row.closest<HTMLElement>('.swipe-row')!;
		const box = row.getBoundingClientRect();
		const y = box.top + box.height / 2;
		await commands.mouse([['move', box.right - 40, y], ['down']]);
		for (let dx = 10; dx <= 80; dx += 10) await commands.mouse([['move', box.right - 40 - dx, y], ['wait', 16]]);
		await wait(200);
		expect(swipe.hasAttribute('data-swipe-dragging'), 'the drag did not start').toBe(true);
		expect(row.matches(':active')).toBe(true);
		expect(scale(row)).toMatch(/^(none|1)$/);
		await commands.mouse([['up'], ['move', -1, -1]]);
	});
});

describe('a destructive Button added to toned glass later', () => {
	it.each(['dark', 'light'] as const)('%s theme: has the glass measure its danger text', async (theme) => {
		document.documentElement.setAttribute('data-theme', theme);
		const harness = await render('late-delete');
		const glass = document.querySelector<HTMLElement>('.late-glass')!;
		const end = performance.now() + 10000;
		while (!glass.hasAttribute('data-glass-tone') && performance.now() < end) await wait(30);
		expect(glass.hasAttribute('data-glass-tone')).toBe(true);
		await wait(300);
		expect(glass.hasAttribute('data-glass-tone-danger'), 'measured before any destructive Button').toBe(false);
		harness.edit();
		flushSync();
		await frames(4);
		expect(glass.hasAttribute('data-glass-tone-danger')).toBe(true);
	});
});
