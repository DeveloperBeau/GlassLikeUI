/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import TabViewWrapper from '../wrappers/TabViewWrapper.svelte';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

function tabsOf(container: HTMLElement) {
	return Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
}

describe('TabView tabs pattern', () => {
	describe('Roles and state', () => {
		it('exposes the bar as a horizontal tablist holding one tab per item', () => {
			const { container } = render(TabViewWrapper);
			const list = container.querySelector('[role="tablist"]');
			expect(list).toBeInTheDocument();
			expect(list).toHaveAttribute('aria-orientation', 'horizontal');
			expect(tabsOf(container)).toHaveLength(3);
			for (const tab of tabsOf(container)) expect(list).toContainElement(tab);
		});

		it('names the tablist with label when given, and leaves it unnamed otherwise', () => {
			const named = render(TabViewWrapper, { props: { label: 'Sections' } });
			expect(named.container.querySelector('[role="tablist"]')).toHaveAttribute(
				'aria-label',
				'Sections'
			);
			named.unmount();
			const { container } = render(TabViewWrapper);
			expect(container.querySelector('[role="tablist"]')).not.toHaveAttribute('aria-label');
		});

		it('marks only the selected tab aria-selected', () => {
			const { container } = render(TabViewWrapper, { props: { activeTab: 'two' } });
			expect(tabsOf(container).map((t) => t.getAttribute('aria-selected'))).toEqual([
				'false',
				'true',
				'false'
			]);
		});

		it('moves aria-selected on a click', async () => {
			const { container } = render(TabViewWrapper);
			await fireEvent.click(tabsOf(container)[2]!);
			expect(tabsOf(container).map((t) => t.getAttribute('aria-selected'))).toEqual([
				'false',
				'false',
				'true'
			]);
		});

		it('gives every tab a unique id', () => {
			const { container } = render(TabViewWrapper);
			const ids = tabsOf(container).map((t) => t.id);
			expect(ids.every((id) => id.length > 0)).toBe(true);
			expect(new Set(ids).size).toBe(3);
		});
	});

	describe('Panel', () => {
		it('renders the content as a tabpanel labelled by the selected tab', async () => {
			const { container } = render(TabViewWrapper, { props: { withContent: true } });
			const panel = container.querySelector('[role="tabpanel"]')!;
			const tabs = tabsOf(container);
			// The panel takes its name from the tab's label text, so a badge on the
			// tab never becomes part of the panel's name.
			const labelOf = (tab: Element) => tab.querySelector('.tab-label')!.id;
			expect(labelOf(tabs[0]!)).not.toBe('');
			expect(panel).toHaveAttribute('aria-labelledby', labelOf(tabs[0]!));
			expect(panel).toHaveAttribute('tabindex', '0');
			await fireEvent.click(tabs[1]!);
			expect(panel).toHaveAttribute('aria-labelledby', labelOf(tabs[1]!));
		});

		it('points every tab at the panel with aria-controls', () => {
			const { container } = render(TabViewWrapper, { props: { withContent: true } });
			const panel = container.querySelector('[role="tabpanel"]')!;
			expect(panel.id).not.toBe('');
			for (const tab of tabsOf(container)) {
				expect(tab).toHaveAttribute('aria-controls', panel.id);
			}
		});

		it('omits aria-controls when there is no panel', () => {
			const { container } = render(TabViewWrapper);
			expect(container.querySelector('[role="tabpanel"]')).toBeNull();
			for (const tab of tabsOf(container)) expect(tab).not.toHaveAttribute('aria-controls');
		});

		it('leaves the panel unlabelled when no tab is selected', () => {
			const { container } = render(TabViewWrapper, {
				props: { withContent: true, activeTab: 'nope' }
			});
			expect(container.querySelector('[role="tabpanel"]')).not.toHaveAttribute('aria-labelledby');
		});
	});

	describe('Roving tabindex', () => {
		it('puts only the selected tab in the Tab order', () => {
			const { container } = render(TabViewWrapper, { props: { activeTab: 'three' } });
			expect(tabsOf(container).map((t) => t.tabIndex)).toEqual([-1, -1, 0]);
		});

		it('falls back to the first tab when the selection matches none', () => {
			const { container } = render(TabViewWrapper, { props: { activeTab: 'nope' } });
			expect(tabsOf(container).map((t) => t.tabIndex)).toEqual([0, -1, -1]);
		});

		it('follows the selection', async () => {
			const { container } = render(TabViewWrapper);
			await fireEvent.click(tabsOf(container)[1]!);
			expect(tabsOf(container).map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
		});
	});

	describe('Keyboard', () => {
		it('moves focus and selection right with ArrowRight, wrapping at the end', async () => {
			const onchange = vi.fn();
			const { container } = render(TabViewWrapper, { props: { activeTab: 'two', onchange } });
			const tabs = tabsOf(container);
			tabs[1]!.focus();
			await fireEvent.keyDown(tabs[1]!, { key: 'ArrowRight' });
			expect(document.activeElement).toBe(tabs[2]);
			expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
			expect(onchange).toHaveBeenLastCalledWith('three');
			await fireEvent.keyDown(tabs[2]!, { key: 'ArrowRight' });
			expect(document.activeElement).toBe(tabs[0]);
			expect(onchange).toHaveBeenLastCalledWith('one');
		});

		it('moves left with ArrowLeft, wrapping at the start', async () => {
			const { container } = render(TabViewWrapper);
			const tabs = tabsOf(container);
			await fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
			expect(document.activeElement).toBe(tabs[2]);
			expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
		});

		it('jumps to the ends with Home and End', async () => {
			const { container } = render(TabViewWrapper, { props: { activeTab: 'two' } });
			const tabs = tabsOf(container);
			await fireEvent.keyDown(tabs[1]!, { key: 'End' });
			expect(document.activeElement).toBe(tabs[2]);
			await fireEvent.keyDown(tabs[2]!, { key: 'Home' });
			expect(document.activeElement).toBe(tabs[0]);
			expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
		});

		it('prevents the default action of a handled key only', async () => {
			const { container } = render(TabViewWrapper);
			const tab = tabsOf(container)[0]!;
			const handled = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
			tab.dispatchEvent(handled);
			expect(handled.defaultPrevented).toBe(true);
			const ignored = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
			tab.dispatchEvent(ignored);
			expect(ignored.defaultPrevented).toBe(false);
		});

		it('does not call onchange when the key lands on the selected tab', async () => {
			const onchange = vi.fn();
			const { container } = render(TabViewWrapper, { props: { onchange } });
			await fireEvent.keyDown(tabsOf(container)[0]!, { key: 'Home' });
			expect(onchange).not.toHaveBeenCalled();
			expect(document.activeElement).toBe(tabsOf(container)[0]);
		});

		it('reverses the arrows under dir="rtl"', async () => {
			const host = document.createElement('div');
			host.setAttribute('dir', 'rtl');
			host.style.direction = 'rtl';
			document.body.appendChild(host);
			try {
				const { container } = render(TabViewWrapper, { target: host });
				const tabs = tabsOf(container);
				await fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
				expect(document.activeElement).toBe(tabs[1]);
				await fireEvent.keyDown(tabs[1]!, { key: 'ArrowRight' });
				expect(document.activeElement).toBe(tabs[0]);
			} finally {
				host.remove();
			}
		});

		it('ignores keys pressed on the list itself rather than on a tab', async () => {
			const onchange = vi.fn();
			const { container } = render(TabViewWrapper, { props: { onchange } });
			const list = container.querySelector('[role="tablist"]')!;
			await fireEvent.keyDown(list, { key: 'End' });
			expect(onchange).not.toHaveBeenCalled();
		});
	});
});

describe('TabView ids', () => {
	it('keeps tab and panel ids unique across two instances with the same tab ids', () => {
		const a = render(TabViewWrapper, { props: { withContent: true } });
		const b = render(TabViewWrapper, { props: { withContent: true } });
		const ids = [a.container, b.container].flatMap((c) => [
			...Array.from(c.querySelectorAll('[role="tab"], [role="tabpanel"]')).map((el) => el.id)
		]);
		expect(ids).toHaveLength(8);
		expect(new Set(ids).size).toBe(8);
		for (const c of [a.container, b.container]) {
			const panel = c.querySelector('[role="tabpanel"]')!;
			for (const tab of c.querySelectorAll('[role="tab"]')) {
				expect(tab.getAttribute('aria-controls')).toBe(panel.id);
			}
			expect(c.querySelector(`#${CSS.escape(panel.getAttribute('aria-labelledby')!)}`)).not.toBeNull();
		}
	});

	it('takes its ids from $props.id, so server and client renders agree', () => {
		expect(tabViewSource).toMatch(/const uid = \$props\.id\(\);/);
		expect(tabViewSource).not.toMatch(/randomUUID|Math\.random|let \w+ = 0;/);
	});
});

describe('TabView panel focus ring', () => {
	const rules = componentRules(tabViewSource);

	it('draws the shared two tone ring inside the panel', () => {
		const ring = declarationsOf(rules, ':where(.tab-content:focus-visible)')!;
		expect(ring.outline).toContain('--glass-focus-ring-color');
		expect(ring.outline).toContain('--glass-focus-ring-color-default');
		expect(ring['outline-offset']).toMatch(/^calc\(-1 \* var\(--glass-focus-ring-width/);
		expect(ring['box-shadow']).toMatch(/^inset /);
		expect(ring['box-shadow']).toContain('--glass-focus-ring-halo-color');
	});
});
