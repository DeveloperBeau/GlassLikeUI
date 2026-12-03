/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import popoverSource from '../../src/lib/components/glass/Popover.svelte?raw';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import sectionSource from '../../src/lib/components/menu/MenuSection.svelte?raw';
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
		expect(panel.color).toBe('var(--color-text, var(--glass-text-color-default, #f5f5f7))');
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
		expect(declarationsOf(rules, '.menu-item.disabled:hover')).toEqual({ background: 'none' });
		expect(declarationsOf(rules, '.menu-item.disabled:active')).toEqual({ background: 'none' });
	});

	it('hides the title visually in the small layout but keeps it for assistive technology', () => {
		const label = declarationsOf(componentRules(sectionSource), '.size-small .menu-section-items .menu-item-label')!;
		expect(label['clip-path']).toBe('inset(50%)');
		expect(label.position).toBe('absolute');
		expect(label.display).toBeUndefined();
	});

	it('splits sections with an 8px band', () => {
		const rules = componentRules(sectionSource);
		const band = rules.find((r) => r.selector.includes('.menu-section + .menu-section'));
		expect(band?.declarations['border-top']).toBe('8px solid var(--glass-divider)');
	});
});
