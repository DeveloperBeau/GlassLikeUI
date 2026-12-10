import { describe, it, expect, afterEach } from 'vitest';
import { commands, server } from 'vitest/browser';
import { mount, unmount, flushSync } from 'svelte';
import ToggleDragHarness from './ToggleDragHarness.svelte';

/**
 * The glass Toggle's knob dragged with real pointer input. As on iOS, the
 * track shows the side the knob is on while it is held, before the value
 * changes, and the value, aria-checked and onchange change only on release.
 */

let app: ReturnType<typeof mount> | null = null;
let changes: boolean[] = [];

function render(props: Record<string, unknown> = {}) {
	changes = [];
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ToggleDragHarness, { target, props: { onchange: (value: boolean) => changes.push(value), ...props } });
	flushSync();
}

afterEach(async () => {
	await commands.mouse([['up'], ['move', -1, -1]]);
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	for (const name of ['data-theme', 'data-contrast', 'data-reduced-motion']) document.documentElement.removeAttribute(name);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const part = (scope: string, selector: string) => document.querySelector<HTMLElement>(`.${scope} ${selector}`)!;
const input = () => part('subject', '.toggle-input') as HTMLInputElement;

/** Waits for the transitions on a switch's track and knob to end. */
async function settled(scope: string) {
	await frame();
	await frame();
	const animations = [part(scope, '.toggle-track'), part(scope, '.toggle-thumb')].flatMap((el) => el.getAnimations());
	await Promise.all(animations.map((a) => a.finished.catch(() => undefined)));
}

/** The painted colours of a switch's track and knob, once settled. */
async function colours(scope: string) {
	await settled(scope);
	return {
		track: getComputedStyle(part(scope, '.toggle-track')).backgroundColor,
		knob: getComputedStyle(part(scope, '.toggle-thumb')).backgroundColor
	};
}

/**
 * Whether the track under test looks as a switch at rest in `side` does. A
 * held glass knob is a clear lens on either side, so its colour is compared
 * only when asked, where forced colours draw it solid.
 */
async function looks(side: 'on' | 'off', withKnob = false) {
	const [subject, ref] = [await colours('subject'), await colours(`ref-${side}`)];
	expect(subject.track).toBe(ref.track);
	if (withKnob) expect(subject.knob).toBe(ref.knob);
}

/** The centre of the knob under test. */
function knob(): [number, number] {
	const box = part('subject', '.toggle-thumb').getBoundingClientRect();
	return [box.left + box.width / 2, box.top + box.height / 2];
}

/** Presses the knob with the real mouse and moves it `dxs` px from there, in steps, without letting go. */
async function hold(...dxs: number[]) {
	const [x, y] = knob();
	await commands.mouse([['move', x, y], ['down'], ...dxs.map((dx): ['move', number, number] => ['move', x + dx, y])]);
	return [x, y] as const;
}

async function release() {
	await commands.mouse([['up']]);
	await wait(50);
}

/** Records each value aria-checked takes on the switch under test. */
function watchAria() {
	const seen: (string | null)[] = [];
	const observer = new MutationObserver(() => seen.push(input().getAttribute('aria-checked')));
	observer.observe(input(), { attributes: true, attributeFilter: ['aria-checked'] });
	return { seen, stop: () => observer.disconnect() };
}

function expectCommitted(value: boolean) {
	expect(input().checked).toBe(value);
	expect(input().getAttribute('aria-checked')).toBe(String(value));
	expect(document.querySelector('.bound')!.textContent).toBe(String(value));
}

describe('Toggle track while the glass knob is dragged', () => {
	it('shows the off track once an on knob passes the middle, before release, then commits off', async () => {
		render({ initial: true });
		await looks('on');
		const aria = watchAria();
		await hold(-6, -12, -20);
		await looks('off');
		// Nothing is committed while the knob is held.
		expectCommitted(true);
		expect(changes).toEqual([]);
		expect(aria.seen).toEqual([]);
		await release();
		expectCommitted(false);
		expect(changes).toEqual([false]);
		expect(aria.seen).toEqual(['false']);
		aria.stop();
		await looks('off');
	});

	it('shows the on track again when dragged back past the middle, and stays on', async () => {
		render({ initial: true });
		const aria = watchAria();
		await hold(-6, -12, -20);
		await looks('off');
		const [x, y] = knob();
		await commands.mouse([['move', x + 10, y], ['move', x + 20, y]]);
		await looks('on');
		await release();
		expectCommitted(true);
		expect(changes).toEqual([]);
		expect(aria.seen).toEqual([]);
		aria.stop();
		await looks('on');
	});

	it('shows the on track once an off knob passes the middle, then commits on', async () => {
		render();
		await looks('off');
		const aria = watchAria();
		await hold(6, 12, 20);
		await looks('on');
		expectCommitted(false);
		expect(aria.seen).toEqual([]);
		await release();
		expectCommitted(true);
		expect(changes).toEqual([true]);
		expect(aria.seen).toEqual(['true']);
		aria.stop();
	});

	it('shows the off track again when an off knob is dragged back, and stays off', async () => {
		render();
		await hold(6, 12, 20);
		await looks('on');
		const [x, y] = knob();
		await commands.mouse([['move', x - 20, y]]);
		await looks('off');
		await release();
		expectCommitted(false);
		expect(changes).toEqual([]);
	});

	it('keeps the starting track for a drag that stays short of the middle, and does not toggle', async () => {
		for (const initial of [false, true]) {
			render({ initial });
			const side = initial ? 'on' : 'off';
			await hold(initial ? -8 : 8);
			expect(part('subject', '.toggle').classList.contains('is-dragging')).toBe(true);
			await looks(side);
			await release();
			expectCommitted(initial);
			expect(changes).toEqual([]);
			await commands.mouse([['move', -1, -1]]);
			unmount(app!);
			app = null;
			document.body.innerHTML = '';
		}
	});

	it('still toggles on a press and release with no drag', async () => {
		render({ initial: true });
		await hold();
		await looks('on');
		await release();
		expectCommitted(false);
		expect(changes).toEqual([false]);
		await looks('off');
	});

	it('mirrors under right to left: the on knob drags right to turn off', async () => {
		render({ initial: true, dir: 'rtl' });
		await looks('on');
		await hold(6, 12, 20);
		await looks('off');
		expectCommitted(true);
		await release();
		expectCommitted(false);
		expect(changes).toEqual([false]);
	});

	it('mirrors under right to left: the off knob drags left to turn on, and back', async () => {
		render({ dir: 'rtl' });
		await hold(-6, -12, -20);
		await looks('on');
		const [x, y] = knob();
		await commands.mouse([['move', x + 20, y]]);
		await looks('off');
		await release();
		expectCommitted(false);
		expect(changes).toEqual([]);
	});

	it('puts the original track back on pointercancel, and commits nothing', async () => {
		render({ initial: true });
		let pointerId = -1;
		part('subject', '.toggle').addEventListener('pointerdown', (event) => (pointerId = event.pointerId));
		const aria = watchAria();
		await hold(-6, -12, -20);
		await looks('off');
		window.dispatchEvent(new PointerEvent('pointercancel', { pointerId, isPrimary: true }));
		flushSync();
		await looks('on');
		expectCommitted(true);
		// A cancelled pointer sends no click, so let go away from the switch.
		await commands.mouse([['move', 1, 1], ['up']]);
		await wait(50);
		expectCommitted(true);
		expect(changes).toEqual([]);
		expect(aria.seen).toEqual([]);
		aria.stop();
	});

	for (const [name, attributes] of [
		['light', { 'data-theme': 'light' }],
		['dark, more contrast', { 'data-theme': 'dark', 'data-contrast': 'more' }],
		['light, more contrast', { 'data-theme': 'light', 'data-contrast': 'more' }]
	] as const) {
		it(`matches the resting off and on tracks in the ${name} theme`, async () => {
			for (const [key, value] of Object.entries(attributes)) document.documentElement.setAttribute(key, value);
			render({ initial: true });
			await hold(-6, -12, -20);
			await looks('off');
			const [x, y] = knob();
			await commands.mouse([['move', x + 20, y]]);
			await looks('on');
		});
	}

	it('runs the colour transition of a tap on the track as the knob crosses the middle', async () => {
		render({ initial: true });
		const track = part('subject', '.toggle-track');
		const resting = getComputedStyle(track).transition;
		await hold(-6);
		await looks('on');
		// Events, not a reading mid-transition, so a slow round trip to the browser cannot miss it.
		const runs: string[] = [];
		track.addEventListener('transitionrun', (event) => runs.push(event.propertyName));
		const [x, y] = knob();
		await commands.mouse([['move', x - 14, y]]);
		await looks('off');
		expect(runs).toContain('background-color');
		expect(getComputedStyle(track).transition).toBe(resting);
		expect(parseFloat(getComputedStyle(track).transitionDuration)).toBeGreaterThan(0);
	});

	for (const moveFirst of [true, false]) {
		it(`lets go and commits nothing when disabled mid-drag, on the next ${moveFirst ? 'move' : 'release'}`, async () => {
			render({ initial: true });
			const label = part('subject', '.toggle');
			const aria = watchAria();
			const [x, y] = await hold(-6, -12, -20);
			await looks('off');
			document.querySelector<HTMLInputElement>('.disable-subject')!.click();
			flushSync();
			expect(input().disabled).toBe(true);
			if (moveFirst) {
				await commands.mouse([['move', x - 21, y]]);
				await wait(50);
				expect(label.classList.contains('is-pressed')).toBe(false);
				expect(label.classList.contains('is-dragging')).toBe(false);
				expect(label.dataset.dragSide).toBeUndefined();
				await looks('on');
			}
			await release();
			expect(label.classList.contains('is-dragging')).toBe(false);
			expect(label.dataset.dragSide).toBeUndefined();
			await looks('on');
			expectCommitted(true);
			expect(changes).toEqual([]);
			expect(aria.seen).toEqual([]);
			aria.stop();
		});
	}

	it('changes the track at once under reduced motion', async () => {
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		render({ initial: true });
		const off = await colours('ref-off');
		await hold(-6, -12, -20);
		flushSync();
		expect(getComputedStyle(part('subject', '.toggle-track')).backgroundColor).toBe(off.track);
	});

	it('draws the dragged track and knob in the system colours of the side the knob is on, under forced colours', async () => {
		await commands.forcedColors('active');
		try {
			// WebKit matches the query but paints authored colours, as Safari has no forced colours.
			const red = document.createElement('span');
			red.style.color = 'rgb(255, 0, 0)';
			document.body.append(red);
			const forced = matchMedia('(forced-colors: active)').matches && getComputedStyle(red).color !== 'rgb(255, 0, 0)';
			red.remove();
			if (!forced) return;
			render({ initial: true });
			await looks('on', true);
			await hold(-6, -12, -20);
			await looks('off', true);
			const border = (scope: string) => getComputedStyle(part(scope, '.toggle-track')).borderTopColor;
			expect(border('subject')).toBe(border('ref-off'));
			const [x, y] = knob();
			await commands.mouse([['move', x + 20, y]]);
			await looks('on', true);
			expect(border('subject')).toBe(border('ref-on'));
		} finally {
			await commands.forcedColors('none');
		}
	});
});

// Playwright drives touch moves only in Chromium (see commands.ts).
describe.runIf(server.browser === 'chromium')('Toggle track while the glass knob is dragged with a finger', () => {
	it('shows the off track mid-drag and commits off when the finger lifts', async () => {
		render({ initial: true });
		const [x, y] = knob();
		const points = Array.from({ length: 6 }, (_, i) => ({ x: x - i * 4, y }));
		const drag = commands.touchDrag(points, 16, 1500);
		const end = performance.now() + 1200;
		while (!part('subject', '.toggle').classList.contains('is-dragging') && performance.now() < end) await wait(16);
		await wait(100);
		await looks('off');
		expectCommitted(true);
		await drag;
		await wait(50);
		expectCommitted(false);
		expect(changes).toEqual([false]);
	});
});
