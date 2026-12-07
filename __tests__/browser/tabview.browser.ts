/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import TabViewHarness from './TabViewHarness.svelte';
import { heightOf } from '$lib/actions/heightTransition';

type Scene = 'capsule' | 'capsule-top' | 'dock' | 'scaled' | 'scaled-fixed';

let app: ReturnType<typeof mount> | null = null;

async function render(scene: Scene) {
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(TabViewHarness, { target, props: { scene } });
	flushSync();
	await tick();
	// The bar is measured a frame after mount.
	await frames(3);
	return target;
}

afterEach(() => {
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	window.scrollTo(0, 0);
});

async function frames(count: number) {
	for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
}

/** --spacing-md in pixels. */
function spacingMd(): number {
	const probe = document.createElement('div');
	probe.style.height = 'var(--spacing-md)';
	document.body.append(probe);
	const px = probe.getBoundingClientRect().height;
	probe.remove();
	return px;
}

/** Scrolls the page to its end and lets the bar settle. */
async function scrollToEnd() {
	window.scrollTo(0, document.documentElement.scrollHeight);
	await frames(3);
}

describe('the fixed TabView bar', () => {
	it('the default capsule stays at the bottom of the viewport as the page scrolls', async () => {
		await render('capsule');
		const bar = document.querySelector<HTMLElement>('.tab-bar-container')!;
		expect(getComputedStyle(bar).position).toBe('fixed');
		const atTop = bar.getBoundingClientRect().bottom;
		expect(window.innerHeight - atTop).toBeGreaterThan(0);
		expect(window.innerHeight - atTop).toBeLessThan(40);
		window.scrollTo(0, 600);
		await frames(2);
		expect(window.scrollY).toBeGreaterThan(0);
		expect(bar.getBoundingClientRect().bottom).toBeCloseTo(atTop, 0);
	});

	it('position top keeps the capsule at the top of the viewport', async () => {
		await render('capsule-top');
		const bar = document.querySelector<HTMLElement>('.tab-bar-container')!;
		expect(getComputedStyle(bar).position).toBe('fixed');
		window.scrollTo(0, 600);
		await frames(2);
		expect(bar.getBoundingClientRect().top).toBeGreaterThan(0);
		expect(bar.getBoundingClientRect().top).toBeLessThan(40);
	});

	it('the last row of the content scrolls clear of the capsule', async () => {
		await render('capsule');
		await scrollToEnd();
		const bar = document.querySelector<HTMLElement>('.tab-bar-container')!;
		const last = document.querySelector<HTMLElement>('.last-row')!;
		expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(bar.getBoundingClientRect().top + 0.5);
	});
});

describe('the fixed TabView dock', () => {
	it('stays at the bottom of the viewport as the page scrolls', async () => {
		await render('dock');
		const dock = document.querySelector<HTMLElement>('.tab-dock')!;
		expect(getComputedStyle(dock).position).toBe('fixed');
		const atTop = dock.getBoundingClientRect().bottom;
		window.scrollTo(0, 600);
		await frames(2);
		expect(window.scrollY).toBeGreaterThan(0);
		expect(dock.getBoundingClientRect().bottom).toBeCloseTo(atTop, 0);
	});

	it('pads the content so its last row scrolls clear of the dock, accessory included', async () => {
		await render('dock');
		const dock = document.querySelector<HTMLElement>('.tab-dock')!;
		// The accessory over the bar makes the dock far taller than a lone capsule.
		expect(dock.offsetHeight).toBeGreaterThan(100);
		await scrollToEnd();
		const last = document.querySelector<HTMLElement>('.last-row')!;
		expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(dock.getBoundingClientRect().top + 0.5);
	});
});

describe('the fixed TabView dock before and after it minimises', () => {
	it('pads by about its real height before it is measured, accessory included', async () => {
		await render('dock');
		const root = document.querySelector<HTMLElement>('.tab-view')!;
		const content = document.querySelector<HTMLElement>('.tab-content')!;
		const dock = document.querySelector<HTMLElement>('.tab-dock')!;
		// As before hydration, or with no script: the fallback height.
		root.style.removeProperty('--_tab-bar-height');
		const gap = spacingMd();
		const padding = Number.parseFloat(getComputedStyle(content).paddingBottom) - gap;
		expect(Math.abs(padding - dock.offsetHeight)).toBeLessThanOrEqual(3);
	});

	it('keeps the padding of the expanded dock while it is minimised', async () => {
		await render('scaled-fixed');
		const view = document.querySelector<HTMLElement>('.tab-view')!;
		const content = document.querySelector<HTMLElement>('.tab-content')!;
		const dock = document.querySelector<HTMLElement>('.tab-dock')!;
		const expanded = dock.offsetHeight;
		const before = getComputedStyle(content).paddingBottom;
		for (let y = 20; y <= 600 && view.getAttribute('data-minimized') !== 'true'; y += 20) {
			window.scrollTo(0, y);
			await frames(1);
		}
		expect(view.getAttribute('data-minimized')).toBe('true');
		await frames(3);
		await new Promise((resolve) => setTimeout(resolve, 450));
		expect(dock.offsetHeight).toBeLessThan(expanded);
		expect(getComputedStyle(content).paddingBottom).toBe(before);
	});

	it('sits the safe area inset above the bottom, which is 0 here', async () => {
		await render('dock');
		const dock = document.querySelector<HTMLElement>('.tab-dock')!;
		// Playwright cannot set a safe area, so this checks the 0px case: the dock
		// stays the spacing above the bottom, as the capsule does. The inset term
		// itself is checked on the compiled CSS.
		const gap = spacingMd();
		expect(gap).toBeGreaterThan(0);
		expect(window.innerHeight - dock.getBoundingClientRect().bottom).toBeCloseTo(gap, 0);
	});
});

describe('the TabView height transition in a scaled container', () => {
	it('heightOf reads the layout height, not the height drawn after an ancestor transform', async () => {
		const outer = document.createElement('div');
		outer.style.cssText = 'transform: scale(0.5); transform-origin: top left';
		const inner = document.createElement('div');
		inner.style.cssText = 'height: 61.5px';
		outer.append(inner);
		document.body.append(outer);
		expect(inner.getBoundingClientRect().height).toBeCloseTo(30.75, 1);
		expect(heightOf(inner)).toBeCloseTo(61.5, 1);
	});

	it('heightOf gives the value that keeps a padded content-box element the same size as its height', async () => {
		const el = document.createElement('button');
		el.style.cssText = 'box-sizing: content-box; padding: 10px 20px; border: 0; font-size: 12px';
		el.textContent = 'Tab';
		document.body.append(el);
		const drawn = el.getBoundingClientRect().height;
		el.style.height = `${heightOf(el)}px`;
		expect(el.getBoundingClientRect().height).toBeCloseTo(drawn, 1);
	});

	it('minimising plays each tab from its own layout height, so nothing snaps', async () => {
		await render('scaled');
		const home = document.querySelector<HTMLElement>('.tab-item')!;
		const before = Number.parseFloat(getComputedStyle(home).height);
		expect(before).toBeGreaterThan(30);
		// Scroll down past the threshold, a step at a time, until the bar minimises.
		const view = document.querySelector('.tab-view')!;
		for (let y = 20; y <= 600 && view.getAttribute('data-minimized') !== 'true'; y += 20) {
			window.scrollTo(0, y);
			await frames(1);
		}
		expect(view.getAttribute('data-minimized')).toBe('true');
		await frames(1);
		const played = home
			.getAnimations()
			.find((a) => a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((k) => 'height' in k));
		expect(played, 'the collapsed tab did not animate its height').toBeDefined();
		const keyframes = (played!.effect as KeyframeEffect).getKeyframes();
		expect(Number.parseFloat(String(keyframes[0]!.height))).toBeCloseTo(before, 1);
		played!.finish();
		const after = Number.parseFloat(getComputedStyle(home).height);
		expect(Number.parseFloat(String(keyframes[keyframes.length - 1]!.height))).toBeCloseTo(after, 1);
	});
});
