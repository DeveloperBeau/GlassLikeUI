/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import ToneLayersHarness from './ToneLayersHarness.svelte';

/**
 * How the adaptive tone reads a glass surface's own layers in a real engine:
 * a ::before that draws nothing is left out, and a faded one counts by how
 * far it shows. Each case gives the layer a fill or a filter that would flip
 * the tone or the secondary step if it were read at full strength.
 */

let app: ReturnType<typeof mount> | null = null;
let style: HTMLStyleElement | null = null;

async function render(backdrop: string, layer: string) {
	style = document.createElement('style');
	// Outranks the library's own ::before rules.
	style.textContent = `.layer-stage .layer-glass.layer-glass::before { ${layer} }`;
	document.head.append(style);
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(ToneLayersHarness, { target, props: { backdrop } });
	flushSync();
	await tick();
	const glass = document.querySelector<HTMLElement>('.layer-glass')!;
	await until(() => glass.hasAttribute('data-glass-tone'));
	// A frame for any later check to land.
	await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	return glass;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	style?.remove();
	style = null;
	document.body.innerHTML = '';
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 5000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(20);
}

describe('the layers of a glass surface, read in the engine', () => {
	it('a white ::before shown at full strength makes the glass light: the control case', async () => {
		const glass = await render('#000000', 'background: #ffffff;');
		expect(glass.getAttribute('data-glass-tone')).toBe('light');
	});

	it.each([
		['display: none', 'display: none;'],
		['visibility: hidden', 'visibility: hidden;'],
		['opacity: 0', 'opacity: 0;'],
		['content: none', 'content: none;']
	])('leaves out a white ::before with %s', async (_name, hidden) => {
		const glass = await render('#000000', `background: #ffffff; ${hidden}`);
		expect(glass.getAttribute('data-glass-tone')).toBe('dark');
	});

	it('counts the saturation of a faded ::before only as far as it shows', async () => {
		// Over navy, saturate(3) at full strength pushes the glass to where 60%
		// white fails. Barely shown, it leaves the step at 60.
		const full = await render('#000078', 'backdrop-filter: saturate(3); -webkit-backdrop-filter: saturate(3); background: transparent;');
		const step = full.getAttribute('data-glass-tone-secondary');
		// Firefox and WebKit in Playwright report backdrop-filter, so the step rises.
		expect(step).not.toBe('60');
		if (app) unmount(app);
		app = null;
		style?.remove();
		document.body.innerHTML = '';
		const faint = await render('#000078', 'backdrop-filter: saturate(3); -webkit-backdrop-filter: saturate(3); background: transparent; opacity: 0.05;');
		expect(faint.getAttribute('data-glass-tone-secondary')).toBe('60');
	});
});
