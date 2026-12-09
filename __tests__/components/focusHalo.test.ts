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
import { parseRules, resolveToken } from '../helpers/cssCascade';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 1.4.11 for the shared focus ring over any backdrop. No one colour holds
 * 3:1 against every backdrop, so the ring has two tones: the outline, and a
 * halo against it on the inside. Two tones at least 9:1 apart leave no backdrop
 * that both fail against.
 */

const COLOUR = 'var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000))';
const OUTSIDE = `0 0 0 var(--glass-focus-ring-offset, 2px) ${COLOUR}`;
const INSIDE = `inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) ${COLOUR}`;

const themes: [string, Record<string, string>][] = [
	['dark', {}],
	['light', { 'data-theme': 'light' }]
];

describe.each(themes)('the %s theme ring', (_theme, attributes) => {
	const tone = (name: string) =>
		hex(resolveToken(tokensCss, name, { attributes, features: {} })!);
	const ring = () => tone('--glass-focus-ring-color-default');
	const halo = () => tone('--glass-focus-ring-halo-color-default');

	it('has tones at least 9:1 apart', () => {
		expect(contrast(ring(), halo())).toBeGreaterThanOrEqual(9);
	});

	// Every channel in steps of 15: 5832 backdrops, black and white included.
	it('has a tone at 3:1 against every backdrop', () => {
		const steps = Array.from({ length: 18 }, (_, i) => i * 15);
		// Read once: each read parses the whole token stylesheet.
		const tones = [ring(), halo()] as const;
		let worst = Infinity;
		for (const r of steps) {
			for (const g of steps) {
				for (const b of steps) {
					const backdrop: Rgb = [r, g, b];
					worst = Math.min(worst, Math.max(...tones.map((tone) => contrast(tone, backdrop))));
				}
			}
		}
		expect(worst).toBeGreaterThanOrEqual(3);
	});
});

describe('the halo colour tokens', () => {
	it('leave the public one unset, so a value set anywhere wins', () => {
		expect(parseRules(tokensCss).filter((r) => '--glass-focus-ring-halo-color' in r.declarations)).toEqual([]);
	});
});

// Rows draw their ring inside, so their halo is inside it too.
describe.each<[string, string, string, string]>([
	['IconButton', iconButtonSource, ':where(.icon-button:focus-visible)', OUTSIDE],
	['TabView item', tabViewSource, ':where(.tab-item:focus-visible)', OUTSIDE],
	['Toggle', toggleSource, ':where(.toggle-input:focus-visible ~ .toggle-track)', OUTSIDE],
	['Menu trigger', menuSource, ':where(.glass-menu-trigger:focus-visible)', OUTSIDE],
	['NavigationLink', navLinkSource, ':where(.navigation-link:focus-visible)', OUTSIDE],
	['ListRow', listRowSource, ':where(.list-row:focus-visible)', INSIDE],
	['DisclosureGroup header', disclosureGroupSource, ':where(.disclosure-header:focus-visible)', INSIDE],
	['MenuItem', menuItemSource, ':where(.menu-item:focus-visible)', INSIDE]
])('%s halo', (_name, source, selector, shadow) => {
	it('sits against the ring, with no specificity', () => {
		const ring = componentRules(source).find((r) => unscoped(r.selector) === selector);
		expect(ring?.declarations['box-shadow']).toBe(shadow);
		expect(specificity(ring!.selector)).toBe(0);
	});
});

// Several Button variants cast a shadow of their own in each state, which a
// rule of no weight would lose to.
describe('Button halo', () => {
	const rules = componentRules(buttonSource);
	const index = rules.findIndex((r) => unscoped(r.selector) === '.button.button:focus-visible');

	it('is all its rule sets', () => {
		expect(rules[index]?.declarations).toEqual({ 'box-shadow': OUTSIDE });
	});

	it('outranks, or ties and follows, every variant shadow', () => {
		const shadows = rules.filter((r, i) => i !== index && 'box-shadow' in r.declarations);
		expect(shadows.length).toBeGreaterThan(4);
		const weight = specificity(rules[index]!.selector);
		for (const other of shadows) {
			expect(specificity(other.selector)).toBeLessThanOrEqual(weight);
			if (specificity(other.selector) === weight) expect(rules.indexOf(other)).toBeLessThan(index);
		}
	});
});
