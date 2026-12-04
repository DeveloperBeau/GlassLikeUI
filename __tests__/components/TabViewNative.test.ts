import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import TabViewNativeWrapper from '../wrappers/TabViewNativeWrapper.svelte';
import TabViewWrapper from '../wrappers/TabViewWrapper.svelte';

const THREE = [
	{ id: 'home', label: 'Home', icon: true },
	{ id: 'inbox', label: 'Inbox', icon: true },
	{ id: 'more', label: 'More', icon: true }
];
const WITH_SEARCH = [...THREE, { id: 'search', label: 'Search', role: 'search' as const }];

function setWindowScroll(y: number) {
	Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
	window.dispatchEvent(new Event('scroll'));
}

afterEach(() => {
	Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
	vi.restoreAllMocks();
});

describe('TabView default layout', () => {
	it('keeps the single capsule when there is no search tab, accessory or minimise', () => {
		const { container } = render(TabViewWrapper);
		expect(container.querySelector('.tab-dock')).toBeNull();
		const list = container.querySelector('[role="tablist"]')!;
		expect(list).toHaveClass('tab-bar-wrapper');
		expect(list.closest('.tab-bar-container')).not.toBeNull();
		expect(container.querySelector('.tab-view')).not.toHaveAttribute('data-minimized');
	});

	it('keeps the single capsule with minimizeBehavior never', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'never' }
		});
		expect(container.querySelector('.tab-dock')).toBeNull();
		expect(container.querySelector('.tab-view')).not.toHaveAttribute('data-minimized');
	});
});

describe('TabView badges', () => {
	it('shows a count on the tab and adds it to the accessible name', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: [THREE[0]!, { ...THREE[1]!, badge: 3 }, THREE[2]!] }
		});
		const badge = container.querySelector('.tab-badge')!;
		expect(badge).toHaveTextContent('3');
		expect(badge).toHaveAttribute('aria-hidden', 'true');
		expect(badge).toHaveAttribute('data-badge-form', 'count');
		expect(screen.getByRole('tab', { name: /^\* Inbox ?, 3$/ })).toBeInTheDocument();
		expect(screen.getByRole('tab', { name: '* Home' })).toBeInTheDocument();
	});

	it('caps a large count at 99+', () => {
		render(TabViewNativeWrapper, { props: { tabs: [{ ...THREE[0]!, badge: 250 }] } });
		expect(screen.getByRole('tab', { name: /^\* Home ?, 99\+$/ })).toBeInTheDocument();
	});

	it('shows a dot for true, read as New or the badge label', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: {
				tabs: [
					{ ...THREE[0]!, badge: true },
					{ ...THREE[1]!, badge: true, badgeLabel: 'Unread mail' }
				]
			}
		});
		const dots = container.querySelectorAll('.tab-badge.dot');
		expect(dots).toHaveLength(2);
		expect(dots[0]!.textContent).toBe('');
		expect(screen.getByRole('tab', { name: /^\* Home ?, New$/ })).toBeInTheDocument();
		expect(screen.getByRole('tab', { name: /^\* Inbox ?, Unread mail$/ })).toBeInTheDocument();
	});

	it('shows a short text badge', () => {
		render(TabViewNativeWrapper, { props: { tabs: [{ ...THREE[0]!, badge: 'Beta' }] } });
		expect(screen.getByRole('tab', { name: /^\* Home ?, Beta$/ })).toBeInTheDocument();
	});

	it('shows no badge for zero, false or an empty text', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: {
				tabs: [
					{ ...THREE[0]!, badge: 0 },
					{ ...THREE[1]!, badge: false },
					{ ...THREE[2]!, badge: '' }
				]
			}
		});
		expect(container.querySelector('.tab-badge')).toBeNull();
		expect(container.querySelector('.tab-sr')).toBeNull();
		expect(screen.getByRole('tab', { name: '* Home' })).toBeInTheDocument();
	});
});

describe('TabView search tab', () => {
	it('sets the search tab apart in its own glass at the end, inside the same tab list', () => {
		const { container } = render(TabViewNativeWrapper, { props: { tabs: WITH_SEARCH } });
		const lists = container.querySelectorAll('[role="tablist"]');
		expect(lists).toHaveLength(1);
		expect(lists[0]).toHaveClass('tab-dock-row');
		expect(lists[0]).toHaveAttribute('aria-label', 'Sections');
		const tabs = screen.getAllByRole('tab');
		expect(tabs.map((t) => t.textContent?.trim())).toEqual(['* Home', '* Inbox', '* More', 'Search']);
		const search = screen.getByRole('tab', { name: 'Search' });
		expect(search).toHaveClass('search');
		expect(search.closest('.tab-search-container')).not.toBeNull();
		expect(search.closest('.tab-bar-container')).toBeNull();
	});

	it('puts a search tab given first at the end of the order', () => {
		render(TabViewNativeWrapper, {
			props: { tabs: [{ id: 'search', label: 'Search', role: 'search' }, ...THREE], activeTab: 'home' }
		});
		expect(screen.getAllByRole('tab').at(-1)).toHaveAccessibleName('Search');
	});

	it('draws a magnifying glass when the search tab has no icon', () => {
		const search = (render(TabViewNativeWrapper, { props: { tabs: WITH_SEARCH } }),
		screen.getByRole('tab', { name: 'Search' }));
		const svg = search.querySelector('.tab-icon svg');
		expect(svg).not.toBeNull();
		expect(svg).toHaveAttribute('aria-hidden', 'true');
	});

	it('reaches the search tab with the arrow keys and End', async () => {
		const onchange = vi.fn();
		render(TabViewNativeWrapper, { props: { tabs: WITH_SEARCH, activeTab: 'more', onchange } });
		const more = screen.getByRole('tab', { name: '* More' });
		more.focus();
		await fireEvent.keyDown(more, { key: 'ArrowRight' });
		const search = screen.getByRole('tab', { name: 'Search' });
		expect(document.activeElement).toBe(search);
		expect(search).toHaveAttribute('aria-selected', 'true');
		expect(onchange).toHaveBeenLastCalledWith('search');
		await fireEvent.keyDown(search, { key: 'ArrowRight' });
		expect(document.activeElement).toBe(screen.getByRole('tab', { name: '* Home' }));
		await fireEvent.keyDown(document.activeElement!, { key: 'End' });
		expect(document.activeElement).toBe(search);
	});

	it('gives the search tab the roving tab stop when it is selected', () => {
		render(TabViewNativeWrapper, { props: { tabs: WITH_SEARCH, activeTab: 'search' } });
		expect(screen.getByRole('tab', { name: 'Search' })).toHaveAttribute('tabindex', '0');
		expect(screen.getByRole('tab', { name: '* Home' })).toHaveAttribute('tabindex', '-1');
	});

	it('hides the sliding pill while the search tab is selected', async () => {
		const { container } = render(TabViewNativeWrapper, { props: { tabs: WITH_SEARCH, activeTab: 'home' } });
		expect(container.querySelector('.tab-indicator')).toHaveClass('ready');
		await fireEvent.click(screen.getByRole('tab', { name: 'Search' }));
		await new Promise((r) => requestAnimationFrame(r));
		expect(container.querySelector('.tab-indicator')).not.toHaveClass('ready');
	});

	it('labels the panel with the selected search tab', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: WITH_SEARCH, activeTab: 'search', withContent: true }
		});
		const panel = container.querySelector('[role="tabpanel"]')!;
		expect(panel).toHaveAccessibleName('Search');
		expect(screen.getByRole('tab', { name: 'Search' })).toHaveAttribute('aria-controls', panel.id);
	});
});

describe('TabView bottom accessory', () => {
	it('renders the accessory in its own glass above the bar, outside the tab list', () => {
		const { container } = render(TabViewNativeWrapper, { props: { tabs: THREE, withAccessory: true } });
		const accessory = screen.getByTestId('accessory');
		expect(accessory).toHaveAttribute('data-placement', 'expanded');
		expect(accessory.closest('.tab-accessory')).not.toBeNull();
		expect(accessory.closest('[role="tablist"]')).toBeNull();
		const dock = container.querySelector('.tab-dock')!;
		// Above the bar: first in the dock, before the tab list.
		expect(dock.firstElementChild).toBe(accessory.closest('.tab-accessory'));
	});

	it('keeps the accessory reachable with Tab', () => {
		render(TabViewNativeWrapper, { props: { tabs: THREE, withAccessory: true } });
		expect(screen.getByRole('button', { name: 'Now playing' })).not.toHaveAttribute('tabindex', '-1');
	});
});

describe('TabView minimise on scroll', () => {
	it('starts expanded and exposes data-minimized', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
		expect(container.querySelector('.tab-dock')).not.toBeNull();
	});

	it('minimises to the selected tab when the window scrolls down, and expands on the way up', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: WITH_SEARCH, activeTab: 'inbox', minimizeBehavior: 'onScrollDown', withAccessory: true }
		});
		setWindowScroll(200);
		await tick();
		const root = container.querySelector('.tab-view')!;
		expect(root).toHaveAttribute('data-minimized', 'true');
		expect(container.querySelector('.tab-dock')).toHaveClass('minimized');
		const hidden = Array.from(container.querySelectorAll('.tab-item.collapsed-away')).map((t) =>
			t.textContent?.trim()
		);
		expect(hidden).toEqual(['* Home', '* More']);
		expect(screen.getByTestId('accessory')).toHaveAttribute('data-placement', 'inline');

		setWindowScroll(150);
		await tick();
		expect(root).toHaveAttribute('data-minimized', 'false');
		expect(container.querySelector('.collapsed-away')).toBeNull();
		expect(screen.getByTestId('accessory')).toHaveAttribute('data-placement', 'expanded');
	});

	it('does not minimise on a scroll shorter than the threshold', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(20);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
	});

	it('minimises on the way up under onScrollUp', async () => {
		Object.defineProperty(window, 'scrollY', { value: 500, configurable: true });
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollUp' }
		});
		setWindowScroll(560);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
		setWindowScroll(400);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
	});

	it('follows the tab content scroll too', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown', withContent: true }
		});
		const panel = container.querySelector('.tab-content') as HTMLElement;
		panel.scrollTop = 300;
		panel.dispatchEvent(new Event('scroll'));
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
	});

	it('keeps the collapsed tab first when a search tab is selected', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: WITH_SEARCH, activeTab: 'search', minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(300);
		await tick();
		const shown = Array.from(container.querySelectorAll('.tab-item:not(.collapsed-away)')).map((t) =>
			t.textContent?.trim()
		);
		expect(shown).toEqual(['* Home', 'Search']);
	});

	it('expands when focus moves into the bar, so every tab is reachable', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, activeTab: 'home', minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(300);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
		screen.getByRole('tab', { name: '* Home' }).focus();
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
		// A fresh run is needed to minimise again: a small scroll changes nothing.
		setWindowScroll(310);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
		setWindowScroll(340);
		await tick();
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'true');
	});

	it('expands when the collapsed tab is clicked, and reports the tap', async () => {
		const onchange = vi.fn();
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, activeTab: 'home', minimizeBehavior: 'onScrollDown', onchange }
		});
		setWindowScroll(300);
		await tick();
		await fireEvent.click(screen.getByRole('tab', { name: '* Home' }));
		expect(container.querySelector('.tab-view')).toHaveAttribute('data-minimized', 'false');
		expect(onchange).toHaveBeenCalledWith('home');
	});

	it('stops listening to the window when unmounted', () => {
		const remove = vi.spyOn(window, 'removeEventListener');
		const { unmount } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		unmount();
		expect(remove.mock.calls.some(([type]) => type === 'scroll')).toBe(true);
	});

	it('renders the dock inline without fixed placement when inline', () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: WITH_SEARCH, inline: true }
		});
		expect(container.querySelector('.tab-dock')).toHaveClass('dock-inline');
		expect(container.querySelector('.tab-bar-container-inline')).not.toBeNull();
	});
});
