import { describe, it, expect, afterEach } from 'vitest';
import { commands, server } from 'vitest/browser';
import { mount, unmount, flushSync } from 'svelte';
import ControlsHarness from './ControlsHarness.svelte';

let app: ReturnType<typeof mount> | null = null;

function render(props: Record<string, unknown> = {}) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ControlsHarness, { target, props });
	flushSync();
	return target;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A finger path straight down from `start`, `distance` px long, in `steps` moves. */
function downward(start: { x: number; y: number }, distance: number, steps = 12) {
	return Array.from({ length: steps + 1 }, (_, i) => ({ x: start.x, y: start.y + (distance * i) / steps }));
}

// Playwright drives touch moves only in Chromium (see commands.ts).
describe.runIf(server.browser === 'chromium')('ScrollView pull to refresh with a finger', () => {
	it('refreshes on a touch pull from the top, rather than losing the touch to a pan', async () => {
		let refreshes = 0;
		let cancels = 0;
		render({ onRefresh: () => void refreshes++ });
		const scroller = document.querySelector<HTMLElement>('.refresh-scroller')!;
		scroller.addEventListener('pointercancel', () => cancels++);
		const box = scroller.getBoundingClientRect();
		await commands.touchDrag(downward({ x: box.left + box.width / 2, y: box.top + 40 }, 240));
		await wait(100);
		expect(cancels).toBe(0);
		expect(refreshes).toBe(1);
	});

	it('still scrolls with a finger once scrolled down, and does not refresh', async () => {
		let refreshes = 0;
		render({ onRefresh: () => void refreshes++ });
		const scroller = document.querySelector<HTMLElement>('.refresh-scroller')!;
		scroller.scrollTop = 300;
		const box = scroller.getBoundingClientRect();
		await commands.touchDrag(downward({ x: box.left + box.width / 2, y: box.top + 40 }, 200));
		await wait(300);
		expect(scroller.scrollTop).toBeLessThan(300);
		expect(refreshes).toBe(0);
	});

	it('still scrolls up with a finger from the top, and does not refresh', async () => {
		let refreshes = 0;
		render({ onRefresh: () => void refreshes++ });
		const scroller = document.querySelector<HTMLElement>('.refresh-scroller')!;
		const box = scroller.getBoundingClientRect();
		await commands.touchDrag(downward({ x: box.left + box.width / 2, y: box.top + 300 }, -200));
		await wait(300);
		expect(scroller.scrollTop).toBeGreaterThan(0);
		expect(refreshes).toBe(0);
	});
});

describe('ListRow swipe actions for assistive technology', () => {
	it.runIf(server.browser === 'chromium')('are in Chromium\'s accessibility tree, named and not ignored, while the row is closed', async () => {
		render();
		const tree = await commands.chromiumAxTree();
		for (const name of ['Pin', 'Archive', 'Delete']) {
			const node = tree.find((n) => n.role === 'button' && n.name === name);
			expect(node, name).toBeDefined();
			expect(node!.ignored, name).toBe(false);
		}
	});

	it('are in the ARIA snapshot of every engine while the row is closed', async () => {
		render();
		const snapshot = await commands.ariaSnapshot('.swipe-list');
		for (const name of ['Pin', 'Archive', 'Delete']) expect(snapshot).toContain(`button "${name}"`);
	});

	/**
	 * VoiceOver on iOS activates a web control through WebKit's press(), which
	 * hit tests at the centre of the control's box, clip-path ignored, and,
	 * when the page has pointer or touch listeners, sends a simulated touch
	 * there. A closed action left under the row would put that touch on the
	 * row. So the centre of every closed action must not be on the row.
	 */
	it('keeps the centre of each closed action off the row, where an assistive tap lands', async () => {
		render();
		const row = document.querySelector('.swipe-content .list-row')!;
		for (const selector of ['.pin', '.archive', '.delete']) {
			const action = document.querySelector<HTMLElement>(selector)!;
			const box = action.getBoundingClientRect();
			const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
			expect(hit === null || !row.contains(hit), selector).toBe(true);
		}
	});

	it('still activates the action, not the row, through a click on it while closed', async () => {
		const ran: string[] = [];
		render({ onAction: (name: string) => ran.push(name) });
		document.querySelector<HTMLElement>('.delete')!.click();
		expect(ran).toEqual(['delete']);
	});

	it('opens a strip in place when an action takes focus, scrolling nothing', async () => {
		render();
		const action = document.querySelector<HTMLElement>('.delete')!;
		action.focus();
		await wait(300);
		const row = document.querySelector<HTMLElement>('.swipe-row')!;
		expect(row.dataset.swipeState).toBe('open');
		expect(row.scrollLeft).toBe(0);
		expect(document.querySelector<HTMLElement>('.swipe-list')!.scrollLeft).toBe(0);
		expect(document.scrollingElement!.scrollLeft).toBe(0);
		// Shown inside the row, at its trailing edge.
		const strip = action.parentElement!.getBoundingClientRect();
		const box = row.getBoundingClientRect();
		expect(Math.round(strip.right)).toBe(Math.round(box.right));
		const centre = action.getBoundingClientRect();
		expect(action.contains(document.elementFromPoint(centre.left + centre.width / 2, centre.top + centre.height / 2))).toBe(true);
	});
});

describe('Slider ticks and neutral value in a real browser', () => {
	const centre = (el: Element) => {
		const box = el.getBoundingClientRect();
		return box.left + box.width / 2;
	};

	it('puts each tick under the knob centre at its value, and runs the fill from the neutral tick to the knob', () => {
		render();
		const ticks = [...document.querySelectorAll('.slider-tick')];
		expect(ticks).toHaveLength(5);
		const knob = document.querySelector('.slider-knob')!;
		// The value is 75, the fourth tick.
		expect(Math.abs(centre(ticks[3]!) - centre(knob))).toBeLessThan(1);
		const fill = document.querySelector('.slider-fill')!.getBoundingClientRect();
		expect(Math.abs(fill.left - centre(ticks[2]!))).toBeLessThan(1);
		expect(Math.abs(fill.right - centre(knob))).toBeLessThan(1);
		expect(ticks.map((t) => t.classList.contains('is-filled'))).toEqual([false, false, true, true, false]);
	});
});
