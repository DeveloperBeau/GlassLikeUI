/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import toggleSource from '../../src/lib/components/interactive/Toggle.svelte?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import navLinkSource from '../../src/lib/components/navigation/NavigationLink.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 2.4.7 and 1.4.11: every focusable part draws a ring that can be seen.
 * The ring reads shared tokens and carries no specificity, so a page's own
 * focus rules always win.
 */

const OUTLINE =
	'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #3b8eea))';
const OUTSET = 'var(--glass-focus-ring-offset, 2px)';
// Rows sit in a clipping container, so their ring is drawn inside them.
const INSET = 'calc(-1 * var(--glass-focus-ring-width, 2px))';

const PARTS: [string, string, string, string][] = [
	['Button', buttonSource, ':where(.button:focus-visible)', OUTSET],
	['IconButton', iconButtonSource, ':where(.icon-button:focus-visible)', OUTSET],
	['TabView item', tabViewSource, ':where(.tab-item:focus-visible)', OUTSET],
	['Toggle', toggleSource, ':where(.toggle-input:focus-visible ~ .toggle-track)', OUTSET],
	['ListRow', listRowSource, ':where(.list-row:focus-visible)', INSET],
	['Menu trigger', menuSource, ':where(.glass-menu-trigger:focus-visible)', OUTSET],
	['MenuItem', menuItemSource, ':where(.menu-item:focus-visible)', INSET],
	['NavigationLink', navLinkSource, ':where(.navigation-link:focus-visible)', OUTSET]
];

describe.each(PARTS)('%s focus ring', (_name, source, selector, offset) => {
	const rules = componentRules(source);
	const ring = rules.find((r) => unscoped(r.selector) === selector);

	it('draws the shared ring on :focus-visible', () => {
		expect(ring?.declarations['outline']).toBe(OUTLINE);
		expect(ring?.declarations['outline-offset']).toBe(offset);
	});

	it('has no specificity, so any rule of the page beats it', () => {
		expect(specificity(ring!.selector)).toBe(0);
	});

	it('has no other rule that hides or repaints the outline', () => {
		const others = rules.filter((r) => r !== ring && 'outline' in r.declarations);
		expect(others).toEqual([]);
	});
});

describe('the default ring colour', () => {
	const page = (attributes: Record<string, string>) => ({ attributes, features: {} });
	const colour = (attributes: Record<string, string>) =>
		hex(resolveToken(tokensCss, '--glass-focus-ring-color-default', page(attributes))!);

	// Page black, a raised dark panel, and the dark sheet over a white page.
	const dark: Rgb[] = [
		[0, 0, 0],
		[28, 28, 30],
		[53, 53, 54.6]
	];
	// Page white, a grey panel, and the light sheet over a black page.
	const light: Rgb[] = [
		[255, 255, 255],
		[242, 242, 247],
		[224.4, 224.4, 224.4]
	];

	it.each(dark)('holds 3:1 on dark background %i %i %i', (...background) => {
		expect(contrast(colour({}), background as Rgb)).toBeGreaterThanOrEqual(3);
	});

	it.each(light)('holds 3:1 on light background %i %i %i', (...background) => {
		expect(contrast(colour({ 'data-theme': 'light' }), background as Rgb)).toBeGreaterThanOrEqual(
			3
		);
	});

	it('leaves the public colour token unset, so a value set anywhere wins', () => {
		for (const attributes of [{}, { 'data-theme': 'light' }]) {
			expect(
				resolveToken(tokensCss, '--glass-focus-ring-color', page(attributes as Record<string, string>))
			).toBeUndefined();
		}
	});
});

describe('the Sheet close button ring', () => {
	const ring = componentRules(sheetSource).find(
		(r) => unscoped(r.selector) === '.sheet-close-btn:focus-visible'
	);

	it('stays two tone and follows the shared width and offset', () => {
		expect(ring?.declarations['outline']).toBe(
			'var(--glass-focus-ring-width, 2px) solid var(--sheet-focus-ring-outer, #3b8eea)'
		);
		expect(ring?.declarations['outline-offset']).toBe(OUTSET);
		expect(ring?.declarations['box-shadow']).toBe(
			'0 0 0 var(--glass-focus-ring-offset, 2px) var(--sheet-focus-ring-inner, #ffffff)'
		);
	});

	it.each([
		['dark', {}, '#3b8eea'],
		['light', { 'data-theme': 'light' }, '#0071e3']
	])('takes the shared colour in the %s theme, else keeps its own', (_theme, attributes, own) => {
		expect(
			resolveToken(tokensCss, '--sheet-focus-ring-outer', {
				attributes: attributes as Record<string, string>,
				features: {}
			})
		).toBe(`var(--glass-focus-ring-color, ${own})`);
	});
});
