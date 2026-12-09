/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import popoverSource from '../../src/lib/components/glass/Popover.svelte?raw';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import sectionSource from '../../src/lib/components/menu/MenuSection.svelte?raw';
import submenuSource from '../../src/lib/components/menu/MenuSubmenu.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * jsdom does not paint, so the look is asserted on the compiled CSS (testing
 * rule 16).
 */
describe('Popover CSS', () => {
	const rules = componentRules(popoverSource);

	it('draws the panel on the sheet glass, which the reduced transparency tokens make opaque', () => {
		const panel = declarationsOf(rules, '.glass-popover-panel')!;
		expect(panel.background).toBe('var(--glass-sheet-bg)');
		expect(panel['backdrop-filter']).toBe('blur(var(--glass-blur-nav)) saturate(var(--glass-saturation))');
		// The adaptive tone first, then the theme colour.
		expect(panel.color).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)))');
	});

	it('insets the compact sheet 8px from the screen edges with the largest radius', () => {
		const sheet = declarationsOf(rules, '.glass-popover-sheet')!;
		expect(sheet.left).toBe('8px');
		expect(sheet.right).toBe('8px');
		expect(sheet.bottom).toBe('8px');
		expect(sheet['border-radius']).toBe('var(--glass-radius-2xl)');
	});

	it('times its animations with the spring token, which reduced motion sets to 0s', () => {
		expect(declarationsOf(rules, '.glass-popover-sheet')!.animation).toMatch(/var\(--transition-spring/);
		expect(declarationsOf(rules, '.glass-popover-layer')!.animation).toMatch(/var\(--transition-spring/);
	});

	it('resets the browser popover box on both layers', () => {
		const anchored = declarationsOf(rules, '.glass-popover-anchor-layer')!;
		expect(anchored.margin).toBe('0');
		expect(anchored.border).toBe('none');
		expect(anchored.background).toBe('none');
		expect(anchored.inset).toBe('auto');
		const sheet = declarationsOf(rules, '.glass-popover-layer')!;
		expect(sheet.margin).toBe('0');
		expect(sheet.border).toBe('none');
		// The sheet layer paints its own dim over the reset.
		expect(sheet.background).toBe('rgba(0, 0, 0, 0.3)');
	});
});

describe('Menu CSS', () => {
	it('stops the scale keyframes when the panel grows in script', () => {
		expect(declarationsOf(componentRules(menuSource), '.glass-menu-panel.morph')).toEqual({ animation: 'none' });
	});

	it('keeps the default scale and fade for the panel', () => {
		expect(declarationsOf(componentRules(menuSource), '.glass-menu-panel')!.animation).toMatch(
			/glass-menu-pop 0\.18s cubic-bezier\(0\.32, 0\.72, 0, 1\)$/
		);
	});

	it('dims a disabled item and drops its hover fill', () => {
		const rules = componentRules(menuItemSource);
		expect(declarationsOf(rules, '.menu-item.disabled')!.opacity).toBe('0.55');
		expect(declarationsOf(rules, '.menu-item.disabled:hover')).toEqual({ background: 'none', scale: 'none' });
		expect(declarationsOf(rules, '.menu-item.disabled:active')).toEqual({ background: 'none', scale: 'none' });
	});

	it('hides the title visually in the small layout but keeps it for assistive technology', () => {
		const label = declarationsOf(componentRules(sectionSource), '.size-small .menu-section-items .menu-item-label')!;
		expect(label['clip-path']).toBe('inset(50%)');
		expect(label.position).toBe('absolute');
		expect(label.display).toBeUndefined();
	});

	/*
	 * iOS 26 menus (WWDC25 323, HIG Menus): only groups are set apart, by a thin
	 * inset line, rows are taller, and the panel has a larger radius that its
	 * rows follow concentrically.
	 */
	describe('iOS 26 layout', () => {
		const menu = componentRules(menuSource);
		const item = componentRules(menuItemSource);
		const section = componentRules(sectionSource);
		const submenu = componentRules(submenuSource);
		const all = [...menu, ...item, ...section, ...submenu];

		it('draws no line between the items of a group, in any layout or submenu', () => {
			const lines = all.filter(
				(r) =>
					/\.menu-(item|submenu) \+ \.menu-(item|submenu)/.test(r.selector) &&
					(r.declarations['border-top'] !== undefined || r.declarations['border-left'] !== undefined)
			);
			expect(lines.map((r) => r.selector)).toEqual([]);
			expect(declarationsOf(submenu, '.menu-submenu-panel')?.['border-top']).toBeUndefined();
		});

		it('drops the 8px band between sections', () => {
			const bands = section.filter((r) => r.declarations['border-top']?.startsWith('8px'));
			expect(bands).toEqual([]);
		});

		it('splits a section from its neighbours with a thin line inset from the panel edges', () => {
			// Over a section that follows anything, and under a section that a loose
			// item or a submenu follows.
			const selectors = [
				'.menu-section + .menu-section::before',
				'.menu-item + .menu-section::before',
				'.menu-submenu + .menu-section::before',
				'.menu-section:has(+ .menu-item)::after',
				'.menu-section:has(+ .menu-submenu)::after'
			];
			for (const selector of selectors) {
				const line = declarationsOf(section, selector);
				expect(line, selector).toBeDefined();
				// A border, not a background, so forced colours keep the line.
				expect(line!['border-top']).toBe('var(--glass-border-width) solid var(--glass-divider)');
				expect(line!.background).toBeUndefined();
				expect(line!.margin).toBe('8px 16px');
				expect(line!.content).toBe("''");
			}
		});

		it('gives the panel the larger radius, an 8px inset and a 250px minimum width', () => {
			const panel = declarationsOf(menu, '.glass-menu-panel')!;
			expect(panel['border-radius']).toBe('var(--glass-radius-xl)');
			expect(panel.padding).toBe('8px');
			expect(panel['min-width']).toBe('250px');
		});

		// Text on glass follows the backdrop's tone (--glass-fg), falling back to the
		// theme colour until the page sets one. Destructive red stays red.
		it.each([
			['.menu-item', item, 'var(--glass-fg, var(--color-text))'],
			['.menu-submenu-trigger', submenu, 'var(--glass-fg, var(--color-text))'],
			['.menu-item.disabled', item, 'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)))'],
			['.menu-section-title', section, 'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)))']
		])('colours %s from the adaptive glass tokens', (selector, rules, expected) => {
			expect(declarationsOf(rules, selector)!.color).toBe(expected);
		});

		it.each([
			['.menu-item', item],
			['.menu-submenu-trigger', submenu]
		])('aligns %s labels to the start, so wrapped lines follow the reading direction', (selector, rules) => {
			expect(declarationsOf(rules, selector)!['text-align']).toBe('start');
		});

		it('keeps destructive items on the danger text colour', () => {
			expect(declarationsOf(item, '.menu-item.destructive')!.color).toBe('var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)))');
		});

		it.each([
			['MenuItem', item, '.menu-item'],
			['MenuSubmenu trigger', submenu, '.menu-submenu-trigger']
		])('gives %s a 44px row at 17px, rounded concentric with the panel', (_name, rules, selector) => {
			const row = declarationsOf(rules, selector)!;
			expect(row['min-height']).toBe('44px');
			expect(row['font-size']).toBe('17px');
			expect(row.padding).toBe('10px 16px');
			expect(row['border-radius']).toBe('calc(var(--glass-radius-xl) - 8px)');
		});
	});
});
