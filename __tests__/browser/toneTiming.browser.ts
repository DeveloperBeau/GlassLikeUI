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

const BOUND = 1000;

async function expectTone(selector: string, tone: 'light' | 'dark', timeout = BOUND) {
	const toned = () => document.querySelector(selector)?.getAttribute('data-glass-tone') === tone;
	await until(toned, timeout);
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
		// The floating surface check runs every 500ms.
		await expectTone('.header-glass', 'light');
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
		document.documentElement.setAttribute('data-theme', 'light');
		// The 700ms fade, then the bound: its transitionend checks again.
		await expectTone('.header-glass', 'light', 700 + BOUND);
		document.documentElement.setAttribute('data-theme', 'dark');
		await expectTone('.header-glass', 'dark', 700 + BOUND);
	});
});
