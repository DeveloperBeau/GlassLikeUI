/// <reference types="vite/client" />
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import TabViewNativeWrapper from '../wrappers/TabViewNativeWrapper.svelte';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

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

const root = (c: HTMLElement) => c.querySelector('.tab-view')!;

afterEach(() => {
	Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
	document.querySelectorAll('[data-test-scroller]').forEach((n) => n.remove());
});

describe('TabView arrow keys on a minimised bar', () => {
	it('ArrowRight on the collapsed tab expands the bar and focuses the next tab', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, activeTab: 'home', minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(300);
		await tick();
		expect(root(container)).toHaveAttribute('data-minimized', 'true');
		const inbox = container.querySelector('#' + CSS.escape(screen.getAllByRole('tab', { hidden: true })[1]!.id))!;
		expect(inbox).toHaveClass('collapsed-away');
		// The key arrives while the bar is still minimised (no focusin first).
		await fireEvent.keyDown(screen.getByRole('tab', { name: '* Home' }), { key: 'ArrowRight' });
		expect(root(container)).toHaveAttribute('data-minimized', 'false');
		expect(inbox).not.toHaveClass('collapsed-away');
		expect(document.activeElement).toBe(inbox);
		expect(inbox).toHaveAttribute('aria-selected', 'true');
	});

	it('ArrowLeft from a selected search tab expands the bar and focuses the last main tab', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: WITH_SEARCH, activeTab: 'search', minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(300);
		await tick();
		expect(root(container)).toHaveAttribute('data-minimized', 'true');
		await fireEvent.keyDown(screen.getByRole('tab', { name: 'Search' }), { key: 'ArrowLeft' });
		expect(root(container)).toHaveAttribute('data-minimized', 'false');
		const more = screen.getByRole('tab', { name: '* More' });
		expect(more).not.toHaveClass('collapsed-away');
		expect(document.activeElement).toBe(more);
	});

	it('keeps every tab name in the accessibility tree while minimised', async () => {
		render(TabViewNativeWrapper, {
			props: { tabs: THREE, activeTab: 'home', minimizeBehavior: 'onScrollDown' }
		});
		setWindowScroll(300);
		await tick();
		expect(screen.getAllByRole('tab').map((t) => t.textContent?.trim())).toEqual(['* Home', '* Inbox', '* More']);
	});

	it('hides collapsed tabs visually, never with display none', () => {
		const away = declarationsOf(componentRules(tabViewSource), '.tab-item.collapsed-away')!;
		expect(away.display).toBeUndefined();
		expect(away['clip-path']).toBe('inset(50%)');
		expect(away.width).toBe('1px');
		expect(away.position).toBe('absolute');
	});
});

describe('TabView panel name', () => {
	it('is the label of the selected tab, without its badge', async () => {
		render(TabViewNativeWrapper, {
			props: {
				tabs: [THREE[0]!, { ...THREE[1]!, badge: 3 }, THREE[2]!],
				activeTab: 'inbox',
				withContent: true
			}
		});
		expect(screen.getByRole('tab', { name: /Inbox.*3/ })).toBeInTheDocument();
		expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Inbox');
	});
});

describe('TabView minimise follows any scroll container', () => {
	function scroller() {
		const el = document.createElement('div');
		el.setAttribute('data-test-scroller', '');
		document.body.append(el);
		return el;
	}

	it('minimises when an app scroll container scrolls down', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		const el = scroller();
		el.scrollTop = 0;
		el.dispatchEvent(new Event('scroll'));
		el.scrollTop = 300;
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(root(container)).toHaveAttribute('data-minimized', 'true');
	});

	it('tracks each container on its own run', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		const a = scroller();
		const b = scroller();
		a.scrollTop = 0;
		a.dispatchEvent(new Event('scroll'));
		b.scrollTop = 1000;
		b.dispatchEvent(new Event('scroll'));
		// b starts its run at 1000, so a's 0 is not measured against it.
		a.scrollTop = 10;
		a.dispatchEvent(new Event('scroll'));
		await tick();
		expect(root(container)).toHaveAttribute('data-minimized', 'false');
	});

	it('does not minimise from scrolls while minimizeBehavior is never', async () => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'never' }
		});
		const el = scroller();
		el.scrollTop = 0;
		el.dispatchEvent(new Event('scroll'));
		el.scrollTop = 300;
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(root(container)).not.toHaveAttribute('data-minimized');
	});

	it.each([
		['a modal sheet body', '<div aria-modal="true"><div data-test-scroller></div></div>'],
		['a textarea', '<textarea data-test-scroller></textarea>'],
		['a popover panel', '<div role="dialog"><div data-test-scroller></div></div>']
	])('ignores scrolls in %s', async (_name, html) => {
		const { container } = render(TabViewNativeWrapper, {
			props: { tabs: THREE, minimizeBehavior: 'onScrollDown' }
		});
		const host = document.createElement('div');
		host.setAttribute('data-test-scroller', '');
		host.innerHTML = html;
		document.body.append(host);
		const el = host.querySelector('[data-test-scroller]') as HTMLElement;
		el.scrollTop = 0;
		el.dispatchEvent(new Event('scroll'));
		el.scrollTop = 300;
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(root(container)).toHaveAttribute('data-minimized', 'false');
	});
});
