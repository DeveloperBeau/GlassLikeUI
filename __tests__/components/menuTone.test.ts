/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import submenuSource from '../../src/lib/components/menu/MenuSubmenu.svelte?raw';
import MenuWrapper from '../wrappers/MenuWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';

/**
 * The Menu panel runs the adaptive tone, as the Popover and the Alert do, so
 * its rows, section titles and destructive items follow the backdrop. jsdom
 * neither paints nor hit tests, so the tone is driven through stubs and the
 * styling is read from the compiled CSS.
 */

const menu = componentRules(menuSource);
const item = componentRules(menuItemSource);
const submenu = componentRules(submenuSource);
const rule = (rules: typeof menu, selector: string) => rules.find((r) => unscoped(r.selector) === selector)?.declarations;

afterEach(() => {
	vi.restoreAllMocks();
	Reflect.deleteProperty(document, 'elementsFromPoint');
});

describe('Menu tone wiring', () => {
	it('measures the tone of its panel', async () => {
		Object.defineProperty(document, 'elementsFromPoint', {
			configurable: true,
			value: () => [...document.querySelectorAll('.glass-menu-panel')]
		});
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			return { left: 20, top: 100, width: 250, height: 120, right: 270, bottom: 220, x: 20, y: 100 } as DOMRect;
		});
		render(MenuWrapper, { props: {} });
		await fireEvent.click(document.querySelector('.glass-menu-trigger')!);
		await tick();
		const panel = document.querySelector<HTMLElement>('.glass-menu-panel')!;
		expect(panel.getAttribute('data-glass-tone')).toMatch(/^(light|dark)$/);
	});
});

describe('the tone reset in glasslikeui.css', () => {
	it('starts every nested surface without the private tone values of the surface around it', async () => {
		const css = (await import('../../src/lib/styles/glasslikeui.css?raw')).default;
		const { parseRules } = await import('../helpers/cssCascade');
		const reset = parseRules(css).find((r) => r.declarations['--glass-fg'] === 'initial')!;
		expect(reset.selector).toContain('.glass-surface');
		for (const name of [
			'--_glass-tone-keep-red',
			'--_glass-tone-label-fill-light',
			'--_glass-tone-label-fill-dark',
			'--_glass-tone-danger-strength-light',
			'--_glass-tone-danger-strength-dark',
			'--_glass-tone-veil',
			'--_glass-tone-danger-mix'
		]) {
			expect(reset.declarations[name], name).toBe('initial');
		}
	});
});

describe('Menu tone styling', () => {
	it('names the worst row tint under its labels for each tone, so labels hold on a pressed submenu row too', () => {
		expect(declarationsOf(menu, '.glass-menu-panel')).toMatchObject({
			'--_glass-tone-label-fill-light': 'rgba(0, 0, 0, 0.06)',
			'--_glass-tone-label-fill-dark': 'rgba(255, 255, 255, 0.1)',
			'--_glass-tone-danger-strength-light': 'var(--glass-danger-text-strength, 25%)',
			'--_glass-tone-danger-strength-dark': 'var(--glass-danger-text-strength, 25%)'
		});
	});

	it('asks the adaptive tone to veil its glass where the destructive item would lose its red', () => {
		expect(declarationsOf(menu, '.glass-menu-panel')?.['--_glass-tone-keep-red']).toBe('1');
	});

	it("takes the other theme's danger strength for a tone that is not the theme's", () => {
		expect(rule(menu, ":root:not([data-theme='light']) .glass-menu-panel")).toEqual({
			'--_glass-tone-danger-strength-light': 'var(--glass-theme-light-danger-text-strength)'
		});
		expect(rule(menu, ":root[data-theme='light'] .glass-menu-panel")).toEqual({
			'--_glass-tone-danger-strength-dark': 'var(--glass-theme-dark-danger-text-strength)'
		});
	});

	it('paints the veil the adaptive tone writes over its glass fill', () => {
		expect(declarationsOf(menu, '.glass-menu-panel')?.background).toBe(
			'linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg)'
		);
	});

	it('colours a destructive item with a page colour first, then the measured danger text, then the theme one', () => {
		expect(declarationsOf(item, '.menu-item.destructive')?.color).toBe('var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)))');
	});

	it('lets an open submenu take the tone of its panel, though it is a menu itself', () => {
		expect(declarationsOf(submenu, '.menu-submenu-panel')).toMatchObject({
			'--glass-fg': 'inherit',
			'--glass-fg-secondary': 'inherit',
			'--glass-fg-accent': 'inherit',
			'--glass-fg-danger': 'inherit'
		});
	});
});
