/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import TabViewWrapper from '../wrappers/TabViewWrapper.svelte';
import TabViewNativeWrapper from '../wrappers/TabViewNativeWrapper.svelte';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * The default bar is fixed over the page. The content is padded by the bar's
 * height, its gap and the safe area, so its last line can scroll clear of the
 * bar. `position="top"` pins the bar to the top and pads the content there.
 * jsdom neither lays out nor paints, so the height is stubbed and the
 * placement is read from the compiled CSS.
 */

const rules = componentRules(tabViewSource);
const THREE = [
	{ id: 'home', label: 'Home', icon: true },
	{ id: 'inbox', label: 'Inbox', icon: true },
	{ id: 'more', label: 'More', icon: true }
];

function stubBarHeight(px: number) {
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
		return this.classList.contains('tab-bar-container') ? px : 0;
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('TabView fixed bar layout', () => {
	it('marks the root of a default bottom bar as a fixed bar and gives it the bar height', () => {
		stubBarHeight(77);
		const { container } = render(TabViewWrapper, { props: { withContent: true } });
		const root = container.querySelector<HTMLElement>('.tab-view')!;
		expect(root).toHaveClass('fixed-bar', 'position-bottom');
		expect(root).not.toHaveClass('position-top');
		expect(root.style.getPropertyValue('--_tab-bar-height')).toBe('77px');
	});

	it('marks a top bar with position-top and not position-bottom', () => {
		const { container } = render(TabViewWrapper, { props: { position: 'top' } });
		const root = container.querySelector('.tab-view')!;
		expect(root).toHaveClass('fixed-bar', 'position-top');
		expect(root).not.toHaveClass('position-bottom');
	});

	it('sets no bar height before the bar has a size', () => {
		const { container } = render(TabViewWrapper);
		const root = container.querySelector<HTMLElement>('.tab-view')!;
		expect(root.style.getPropertyValue('--_tab-bar-height')).toBe('');
	});

	it('does not treat an inline bar as fixed, at either position', () => {
		stubBarHeight(77);
		for (const position of ['top', 'bottom'] as const) {
			const { container, unmount } = render(TabViewWrapper, { props: { inline: true, position } });
			const root = container.querySelector<HTMLElement>('.tab-view')!;
			expect(root).not.toHaveClass('fixed-bar');
			expect(root).not.toHaveClass('position-top');
			expect(root).not.toHaveClass('position-bottom');
			unmount();
		}
	});

	it('leaves the dock unpadded: it is not a fixed bar and measures no height', () => {
		stubBarHeight(77);
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: [...THREE, { id: 'search', label: 'Search', role: 'search' }] }
		});
		const root = container.querySelector<HTMLElement>('.tab-view')!;
		expect(container.querySelector('.tab-dock')).not.toBeNull();
		expect(root).not.toHaveClass('fixed-bar');
		expect(root.style.getPropertyValue('--_tab-bar-height')).toBe('');
	});
});

describe('TabView fixed bar measuring', () => {
	it('watches the bar itself, border box included, and follows its height', async () => {
		let height = 70;
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
			return this.classList.contains('tab-bar-container') ? height : 0;
		});
		const observed: { el: Element; options: ResizeObserverOptions | undefined }[] = [];
		let notify = () => {};
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: () => void) {
					notify = callback;
				}
				observe(el: Element, options?: ResizeObserverOptions) {
					observed.push({ el, options });
				}
				disconnect() {}
			}
		);
		const { container } = render(TabViewWrapper);
		const root = container.querySelector<HTMLElement>('.tab-view')!;
		const bar = container.querySelector('.tab-bar-container')!;
		expect(observed).toContainEqual({ el: bar, options: { box: 'border-box' } });
		expect(root.style.getPropertyValue('--_tab-bar-height')).toBe('70px');
		// Page CSS pads the bar: the wrapper inside keeps its size.
		height = 86;
		notify();
		await tick();
		expect(root.style.getPropertyValue('--_tab-bar-height')).toBe('86px');
		vi.unstubAllGlobals();
	});

	it('does not watch a bar for an inline TabView', () => {
		const observed: Element[] = [];
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe(el: Element) {
					observed.push(el);
				}
				disconnect() {}
			}
		);
		const { container } = render(TabViewWrapper, { props: { inline: true } });
		expect(observed.some((el) => el.classList.contains('tab-bar-container-inline'))).toBe(false);
		expect(container.querySelector('.tab-bar-wrapper')).not.toBeNull();
		vi.unstubAllGlobals();
	});
});

describe('TabView fixed bar CSS', () => {
	it('falls back to the default bar height before the bar is measured, at both positions', () => {
		const fallback = (selector: string) =>
			/var\(--_tab-bar-height, ([^)]+)\)/.exec(Object.values(declarationsOf(rules, selector) ?? {})[0] ?? '')?.[1];
		// 77px at a 16px root: the default bar, an icon over a label, as measured
		// in Chromium, Firefox and WebKit.
		expect(fallback('.tab-view.fixed-bar.position-bottom > .tab-content')).toBe('4.8125rem');
		expect(fallback('.tab-view.fixed-bar.position-top > .tab-content')).toBe('4.8125rem');
	});


	it('keeps the bar above the bottom safe area', () => {
		expect(declarationsOf(rules, '.tab-bar-container')).toMatchObject({
			position: 'fixed',
			bottom: 'calc(var(--spacing-md) + env(safe-area-inset-bottom, 0px))',
			left: '50%',
			transform: 'translateX(-50%)'
		});
	});

	it('moves a top bar below the top safe area and drops the bottom offset', () => {
		expect(declarationsOf(rules, '.tab-view.position-top > .tab-bar-container')).toEqual({
			top: 'calc(var(--spacing-md) + env(safe-area-inset-top, 0px))',
			bottom: 'auto'
		});
	});

	it('pads the content of a bottom bar by the bar, its gap and the safe area', () => {
		expect(declarationsOf(rules, '.tab-view.fixed-bar.position-bottom > .tab-content')).toEqual({
			'padding-bottom': 'calc(var(--_tab-bar-height, 4.8125rem) + var(--spacing-md) + env(safe-area-inset-bottom, 0px))'
		});
	});

	it('pads the content of a top bar at the top instead', () => {
		expect(declarationsOf(rules, '.tab-view.fixed-bar.position-top > .tab-content')).toEqual({
			'padding-top': 'calc(var(--_tab-bar-height, 4.8125rem) + var(--spacing-md) + env(safe-area-inset-top, 0px))'
		});
	});

	it('keeps the docked capsule in the row: no top offset reaches it', () => {
		const docked = declarationsOf(rules, '.tab-dock-row .tab-bar-docked');
		expect(docked).toMatchObject({ position: 'relative', bottom: 'auto' });
		expect(docked?.top).toBeUndefined();
	});
});
