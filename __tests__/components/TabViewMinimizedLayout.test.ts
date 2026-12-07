/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import TabViewNativeWrapper from '../wrappers/TabViewNativeWrapper.svelte';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * A minimised bar drops the label row: the bar shrinks to its icons and each
 * icon sits in the middle of its tab. jsdom lays nothing out, so the heights
 * are worked out from the compiled CSS with the box model a tab uses (a
 * centred flex column: padding, icon, and the label with its gap while it is
 * in the flow). The real-browser check is in the PR.
 */

const ROOT_PX = 16;
const rules = componentRules(tabViewSource);
const decl = (selector: string) => declarationsOf(rules, selector) ?? {};

function px(value: string | undefined): number {
	if (!value) return 0;
	const n = parseFloat(value);
	return value.endsWith('rem') ? n * ROOT_PX : n;
}

/** Top and bottom padding from a `padding` shorthand, overridden by `padding-block`. */
function paddingBlock(...layers: Record<string, string>[]): [number, number] {
	let top = 0;
	let bottom = 0;
	for (const d of layers) {
		if (d.padding) {
			const parts = d.padding.split(/\s+/).map(px);
			top = parts[0]!;
			bottom = parts[2] ?? parts[0]!;
		}
		if (d['padding-block']) {
			const parts = d['padding-block'].split(/\s+/).map(px);
			top = parts[0]!;
			bottom = parts[1] ?? parts[0]!;
		}
	}
	return [top, bottom];
}

interface TabBox {
	height: number;
	/** The icon's centre less the tab's centre. */
	iconOffset: number;
}

function tabBox(state: 'expanded' | 'minimized'): TabBox {
	const item = decl('.tab-item');
	const layers = [item];
	if (state === 'minimized') layers.push(decl('.tab-dock.minimized .tab-item:has(.tab-icon)'));
	const [top, bottom] = paddingBlock(...layers);
	const icon = px(decl('.tab-icon')['font-size']);
	const labelRule = state === 'minimized' ? decl('.tab-dock.minimized .tab-item:has(.tab-icon) .tab-label') : {};
	const labelInFlow = labelRule.position !== 'absolute';
	// The label line: 0.75rem text at a normal line height of about 1.2.
	const label = labelInFlow ? px(item.gap) + px(item['font-size']) * 1.2 : 0;
	const height = top + icon + label + bottom;
	// The tab is as tall as its content, so the icon starts after the top padding.
	const iconCentre = top + icon / 2;
	return { height, iconOffset: iconCentre - height / 2 };
}

describe('TabView minimised layout', () => {
	it('is shorter minimised than expanded, with no label row', () => {
		const expanded = tabBox('expanded');
		const minimized = tabBox('minimized');
		expect(minimized.height).toBeLessThan(expanded.height);
		// 12px, the icon, 12px: 44px.
		expect(minimized.height).toBe(44);
	});

	it('centres the icon in a minimised tab to within 1px', () => {
		expect(Math.abs(tabBox('minimized').iconOffset)).toBeLessThanOrEqual(1);
	});

	it('takes the hidden labels out of the layout, not only out of sight', () => {
		for (const selector of ['.tab-dock.minimized .tab-item:has(.tab-icon) .tab-label', '.tab-item.search .tab-label']) {
			const label = decl(selector);
			expect(label.position).toBe('absolute');
			expect(label.width).toBe('1px');
			expect(label.height).toBe('1px');
			expect(label['clip-path']).toBe('inset(50%)');
			expect(label.overflow).toBe('hidden');
		}
	});

	it('centres a tab content on its main axis, for a search tab and while the height animates', () => {
		expect(decl('.tab-item')['justify-content']).toBe('center');
	});

	it('fills the accessory capsule with its content box, so the content stays centred inline', () => {
		const content = decl('.tab-accessory-content');
		expect(content.height).toBe('100%');
		expect(content['align-items']).toBe('center');
		expect(content['min-height']).toBe('2.75rem');
	});
});

describe('TabView minimise height animation', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
		delete (HTMLElement.prototype as { animate?: unknown }).animate;
		document.documentElement.removeAttribute('data-reduced-motion');
	});

	const TABS = [
		{ id: 'home', label: 'Home', icon: true },
		{ id: 'inbox', label: 'Inbox', icon: true },
		{ id: 'search', label: 'Search', role: 'search' as const }
	];

	/** Tabs are 59px expanded and 44px minimised; hidden tabs are 1px. */
	function mockTabHeights() {
		const heightOf = (el: HTMLElement) => {
			if (!el.classList.contains('tab-item')) return 0;
			if (el.classList.contains('collapsed-away')) return 1;
			return el.closest('.tab-view')?.getAttribute('data-minimized') === 'true' ? 44 : 59;
		};
		// The layout height is read from the computed style.
		const original = window.getComputedStyle.bind(window);
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
			const real = original(el, pseudo);
			if (!(el instanceof HTMLElement) || !el.classList.contains('tab-item')) return real;
			return new Proxy(real, {
				get(target, key) {
					if (key === 'height') return `${heightOf(el)}px`;
					const value = Reflect.get(target, key, target);
					return typeof value === 'function' ? value.bind(target) : value;
				}
			});
		});
	}

	async function minimise() {
		Object.defineProperty(window, 'scrollY', { value: 300, configurable: true });
		window.dispatchEvent(new Event('scroll'));
		await tick();
	}

	it('plays the shown tabs from the expanded height to the compact one', async () => {
		const animate = vi.fn(() => ({}) as Animation);
		(HTMLElement.prototype as { animate?: unknown }).animate = animate;
		mockTabHeights();
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: TABS, activeTab: 'home', minimizeBehavior: 'onScrollDown' }
		});
		await tick();
		animate.mockClear();
		await minimise();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
		const animated = animate.mock.contexts as HTMLElement[];
		// The collapsed tab and the search tab; Inbox is hidden, so it is not played.
		expect(animated.map((el) => el.id.split('-').pop())).toEqual(['home', 'search']);
		expect(animate).toHaveBeenCalledWith([{ height: '59px' }, { height: '44px' }], {
			duration: 400,
			easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
			fill: 'backwards'
		});
	});

	it('plays nothing under reduced motion', async () => {
		const animate = vi.fn(() => ({}) as Animation);
		(HTMLElement.prototype as { animate?: unknown }).animate = animate;
		document.documentElement.setAttribute('data-reduced-motion', 'true');
		mockTabHeights();
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: TABS, activeTab: 'home', minimizeBehavior: 'onScrollDown' }
		});
		await tick();
		await minimise();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
		expect(animate).not.toHaveBeenCalled();
	});
});
