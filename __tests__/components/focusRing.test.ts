/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import toggleSource from '../../src/lib/components/interactive/Toggle.svelte?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import disclosureGroupSource from '../../src/lib/components/list/DisclosureGroup.svelte?raw';
import menuSource from '../../src/lib/components/menu/Menu.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import navLinkSource from '../../src/lib/components/navigation/NavigationLink.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import popoverSource from '../../src/lib/components/glass/Popover.svelte?raw';
import menuSubmenuSource from '../../src/lib/components/menu/MenuSubmenu.svelte?raw';
import textFieldSource from '../../src/lib/components/interactive/TextField.svelte?raw';
import searchFieldSource from '../../src/lib/components/interactive/SearchField.svelte?raw';
import stepperSource from '../../src/lib/components/interactive/Stepper.svelte?raw';
import pickerSource from '../../src/lib/components/interactive/Picker.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 2.4.7 and 1.4.11: every focusable part draws a ring that can be seen.
 * The ring reads shared tokens and carries no specificity, so a page's own
 * focus rules always win.
 */

const OUTLINE =
	'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))';
const OUTSET = 'var(--glass-focus-ring-offset, 2px)';
// Rows sit in a clipping container, so their ring is drawn inside them.
const INSET = 'calc(-1 * var(--glass-focus-ring-width, 2px))';

const PARTS: [string, string, string, string | undefined][] = [
	['Button', buttonSource, ':where(.button:focus-visible)', OUTSET],
	['IconButton', iconButtonSource, ':where(.icon-button:focus-visible)', OUTSET],
	['TabView item', tabViewSource, ':where(.tab-item:focus-visible)', OUTSET],
	// The panel scrolls, so its ring is drawn inside it, like a row's.
	['TabView panel', tabViewSource, ':where(.tab-content:focus-visible)', INSET],
	['Toggle', toggleSource, ':where(.toggle-input:focus-visible ~ .toggle-track)', OUTSET],
	['ListRow', listRowSource, ':where(.list-row:focus-visible)', undefined],
	['DisclosureGroup header', disclosureGroupSource, ':where(.disclosure-header:focus-visible)', undefined],
	['Menu trigger', menuSource, ':where(.glass-menu-trigger:focus-visible)', OUTSET],
	['MenuItem', menuItemSource, ':where(.menu-item:focus-visible)', undefined],
	['MenuSubmenu trigger', menuSubmenuSource, ':where(.menu-submenu-trigger:focus-visible)', undefined],
	['Popover trigger', popoverSource, ':where(.glass-popover-trigger:focus-visible)', OUTSET],
	['NavigationLink', navLinkSource, ':where(.navigation-link:focus-visible)', OUTSET],
	// The Sheet grabber: the ring goes on the pill, the row it sits in is clipped.
	['Sheet grabber', sheetSource, ':where(.sheet-handle-container:focus-visible .sheet-handle)', OUTSET],
	// The field boxes ring their input. The clear button is its own stop, ringed inside its target.
	['TextField', textFieldSource, ':where(.text-field-box:has(.text-field-input:focus-visible))', OUTSET],
	['TextField clear button', textFieldSource, ':where(.text-field-clear:focus-visible)', INSET],
	['SearchField', searchFieldSource, ':where(.search-field-box:has(.search-field-input:focus-visible))', OUTSET],
	['SearchField clear button', searchFieldSource, ':where(.search-field-clear:focus-visible)', INSET],
	['Stepper', stepperSource, ':where(.stepper-value:focus-visible + .stepper-buttons)', OUTSET],
	['Picker', pickerSource, ':where(.picker-select:focus-visible)', OUTSET]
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
		// Rules for the element the ring is drawn on (the last class) only: one
		// component can hold several parts' rings.
		// A part ringed while a child has focus names that child in :has(), which is not the part.
		const part = [...selector.replace(/:has\([^)]*\)/g, '').matchAll(/\.[\w-]+/g)].at(-1)![0];
		const onPart = new RegExp(`\\${part}(?![\\w-])`);
		const others = rules.filter(
			(r) => r !== ring && 'outline' in r.declarations && onPart.test(unscoped(r.selector))
		);
		expect(others).toEqual([]);
	});
});

/**
 * A page's ordinary `:focus-visible` rule has one pseudo-class of weight. An
 * offset that keeps a ring from being cut off must outrank it; the colour,
 * width and style must not.
 */
const GLOBAL_RULE = specificity(':focus-visible');

describe.each([
	['ListRow', listRowSource, '.list-row:where(:focus-visible)'],
	['DisclosureGroup header', disclosureGroupSource, '.disclosure-header:where(:focus-visible)'],
	['MenuItem', menuItemSource, '.menu-item:where(:focus-visible)']
])('%s inward offset', (_name, source, selector) => {
	const guard = componentRules(source).find((r) => unscoped(r.selector) === selector);

	it('is all the guarding rule sets', () => {
		expect(guard?.declarations).toEqual({ 'outline-offset': INSET });
	});

	it("outranks a page's global focus rule", () => {
		expect(specificity(guard!.selector)).toBeGreaterThan(GLOBAL_RULE);
	});

	// The README states this weight.
	it('weighs two classes', () => {
		expect(specificity(guard!.selector)).toBe(200);
	});
});

/** The parts whose ring moves inside when a container would clip it. */
const FITTED: [string, string, string][] = [
	['Button', buttonSource, '.button'],
	['IconButton', iconButtonSource, '.icon-button'],
	['TabView item', tabViewSource, '.tab-item'],
	['Menu trigger', menuSource, '.glass-menu-trigger'],
	['NavigationLink', navLinkSource, '.navigation-link'],
	['Picker', pickerSource, '.picker-select']
];

describe.each([
	...FITTED.map(
		([name, source, part]) =>
			[
				name,
				source,
				`:where(${part}[data-focus-ring='inset']:focus-visible)`,
				`${part}[data-focus-ring='inset']:where(:focus-visible)`
			] as const
	),
	[
		'Toggle',
		toggleSource,
		":where(.toggle-input:focus-visible ~ .toggle-track[data-focus-ring='inset'])",
		".toggle-input:where(:focus-visible) ~ .toggle-track[data-focus-ring='inset']"
	] as const
])('%s ring in a container that would clip it', (_name, source, colourSelector, offsetSelector) => {
	const rules = componentRules(source);
	const colour = rules.findIndex((r) => unscoped(r.selector) === colourSelector);
	const offset = rules.find((r) => unscoped(r.selector) === offsetSelector);

	it('takes the label colour unless a ring colour is set, with no specificity', () => {
		expect(rules[colour]?.declarations).toEqual({
			'outline-color': 'var(--glass-focus-ring-color, currentColor)'
		});
		expect(specificity(rules[colour]!.selector)).toBe(0);
		expect(colour).toBeGreaterThan(rules.findIndex((r) => 'outline' in r.declarations));
	});

	it("moves inside with an offset that outranks a page's global focus rule", () => {
		// The Menu trigger has no padding, so a deeper ring would cross its label.
		expect(offset?.declarations).toEqual({
			'outline-offset':
				_name === 'Menu trigger' ? INSET : 'calc(-2 * var(--glass-focus-ring-width, 2px))'
		});
		expect(specificity(offset!.selector)).toBeGreaterThan(GLOBAL_RULE);
	});

	// The README states this weight. The Toggle track is reached through its input.
	it('weighs three classes, four for the Toggle track', () => {
		expect(specificity(offset!.selector)).toBe(_name === 'Toggle' ? 400 : 300);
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

	// Read on the button, so a shared colour set on any ancestor arrives.
	it('stays two tone and follows the shared colour, width and offset', () => {
		expect(ring?.declarations['outline']).toBe(
			'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--sheet-focus-ring-outer, #3b8eea))'
		);
		expect(ring?.declarations['outline-offset']).toBe(OUTSET);
		expect(ring?.declarations['box-shadow']).toBe(
			'0 0 0 var(--glass-focus-ring-offset, 2px) var(--sheet-focus-ring-inner, #ffffff)'
		);
	});

	it.each([
		['dark', {}, '#3b8eea'],
		['light', { 'data-theme': 'light' }, '#0071e3']
	])('keeps its own default colour in the %s theme', (_theme, attributes, own) => {
		expect(
			resolveToken(tokensCss, '--sheet-focus-ring-outer', {
				attributes: attributes as Record<string, string>,
				features: {}
			})
		).toBe(own);
	});
});
