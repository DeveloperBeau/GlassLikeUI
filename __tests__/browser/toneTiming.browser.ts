/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import ToneTimingHarness from './ToneTimingHarness.svelte';

/**
 * How soon the adaptive tone follows a change behind the glass, in every
 * engine. A site check once saw WebKit keep a stale tone after a theme change
 * and after a strip was laid under a fixed header. These stage the same
 * changes on the library alone. Each must be followed within the bound, which
 * is far above what each engine takes (tens of milliseconds).
 */

let app: ReturnType<typeof mount> | null = null;

async function render(fade = false) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ToneTimingHarness, { target, props: { fade } });
	flushSync();
	await tick();
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-theme');
	window.scrollTo(0, 0);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `check` holds, or gives up after `timeout` ms. */
async function until(check: () => boolean, timeout: number): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(10);
}

/**
 * The bound, in frames: the tone is checked on the next frame after a change,
 * so it is followed in one or two. Counting frames, not milliseconds, keeps
 * the bound fair on a loaded machine, where every frame takes longer.
 */
const BOUND_FRAMES = 30;

async function untilFrames(check: () => boolean, count: number): Promise<void> {
	for (let i = 0; i < count && !check(); i++) await new Promise((resolve) => requestAnimationFrame(resolve));
}

const toned = (selector: string, tone: 'light' | 'dark') => () =>
	document.querySelector(selector)?.getAttribute('data-glass-tone') === tone;

async function expectTone(selector: string, tone: 'light' | 'dark') {
	await untilFrames(toned(selector, tone), BOUND_FRAMES);
	expect(document.querySelector(selector)?.getAttribute('data-glass-tone'), selector).toBe(tone);
}

describe('the adaptive tone follows changes behind the glass in time', () => {
	it('a fixed header follows a strip laid under it, after a one pixel scroll', async () => {
		await render();
		await expectTone('.header-glass', 'dark');
		const strip = document.createElement('div');
		strip.style.cssText = 'position: fixed; inset: 0 0 auto 0; height: 80px; z-index: 99; background: #ffffff;';
		document.querySelector('.timing-page')!.append(strip);
		window.scrollBy(0, 1);
		await expectTone('.header-glass', 'light');
	});

	it('a fixed header follows a strip laid under it with nothing scrolling', async () => {
		await render();
		await expectTone('.header-glass', 'dark');
		const strip = document.createElement('div');
		strip.style.cssText = 'position: fixed; inset: 0 0 auto 0; height: 80px; z-index: 99; background: #ffffff;';
		document.querySelector('.timing-page')!.append(strip);
		// Nothing tells the tone this changed: the check of floating glass,
		// every 500ms, finds it. That one is bounded in time.
		await until(toned('.header-glass', 'light'), 2000);
		expect(document.querySelector('.header-glass')?.getAttribute('data-glass-tone')).toBe('light');
	});

	it('glass scrolled into view, and then a theme change', async () => {
		await render();
		window.scrollTo(0, document.querySelector<HTMLElement>('.below')!.offsetTop - 200);
		await expectTone('.below-glass', 'dark');
		document.documentElement.setAttribute('data-theme', 'light');
		await expectTone('.below-glass', 'light');
		document.documentElement.setAttribute('data-theme', 'dark');
		await expectTone('.below-glass', 'dark');
	});

	it('a fixed header follows a theme change', async () => {
		await render();
		await expectTone('.header-glass', 'dark');
		document.documentElement.setAttribute('data-theme', 'light');
		await expectTone('.header-glass', 'light');
	});

	it('follows a theme change whose page colour cross-fades for longer than the settle delay', async () => {
		await render(true);
		await expectTone('.header-glass', 'dark');
		const page = document.querySelector('.timing-page')!;
		// The end of the fade, or 3s, whichever comes first.
		const faded = () =>
			Promise.race([
				new Promise<void>((resolve) => page.addEventListener('transitionend', () => resolve(), { once: true })),
				wait(3000)
			]);
		// Its transitionend checks again, so the tone follows within the bound
		// of the end of the 700ms fade.
		let ended = faded();
		document.documentElement.setAttribute('data-theme', 'light');
		await ended;
		await expectTone('.header-glass', 'light');
		ended = faded();
		document.documentElement.setAttribute('data-theme', 'dark');
		await ended;
		await expectTone('.header-glass', 'dark');
	});
});
