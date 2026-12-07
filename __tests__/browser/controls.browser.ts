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
