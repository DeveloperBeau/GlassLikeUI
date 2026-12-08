/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import actionSheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import menuItemSource from '../../src/lib/components/menu/MenuItem.svelte?raw';
import menuSubmenuSource from '../../src/lib/components/menu/MenuSubmenu.svelte?raw';
import pickerSource from '../../src/lib/components/interactive/Picker.svelte?raw';
import stepperSource from '../../src/lib/components/interactive/Stepper.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import segmentedSource from '../../src/lib/components/interactive/SegmentedControl.svelte?raw';
import { parseRules } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, luminance, type Rgb } from '../helpers/contrast';

/**
 * Hover and press on toned glass shade the control away from its label:
 * lighter behind the dark label of the light tone, darker behind the light
 * label of the dark tone. A label then only gains contrast under the pointer
 * and while held. The theme's own hover and press fills lean toward the
 * theme's label, which on glass toned the other way cost a label its 4.5:1
 * (4.07:1 hovered and 3.77:1 pressed on an ActionSheet over a mid grey page).
 * The browser run (toneStates.browser.ts) measures the same from the page.
 */

const RULES = parseRules(tokensCss);
const WASHES = ['--glass-tone-hover-bg', '--glass-tone-hover-subtle', '--glass-tone-press-bg', '--glass-tone-press-subtle'] as const;

/** Everything the stylesheet sets on a surface of this tone with no step attributes. */
function toneTokens(tone: 'light' | 'dark'): Record<string, string> {
	const selector = `:where([data-glass-tone='${tone}'])`;
	return Object.assign({}, ...RULES.filter((rule) => rule.at === null && rule.selector === selector).map((rule) => rule.declarations));
}

/** Greys the glass may be, from black to white. */
const GREYS: Rgb[] = Array.from({ length: 52 }, (_, i) => [i * 5, i * 5, i * 5] as Rgb);

/** Danger text as the tone steps it: the danger colour mixed toward the label, at each step. */
function labels(fg: Rgb): Rgb[] {
	const danger: Rgb = [0xd2, 0x3c, 0x3c];
	return [0, 25, 50, 70, 100].map((share) => danger.map((c, i) => (c * share + fg[i]! * (100 - share)) / 100) as Rgb);
}

describe.each(['light', 'dark'] as const)('the %s tone', (tone) => {
	const tokens = toneTokens(tone);
	const fg = colour(tokens['--glass-fg']!).rgb;

	it.each(WASHES)('%s leans away from the label colour', (name) => {
		const wash = colour(tokens[name]!);
		// White under the black label of the light tone, black under the white label of the dark tone.
		expect(wash.rgb).toEqual(luminance(fg) > 0.5 ? [0, 0, 0] : [255, 255, 255]);
		expect(wash.alpha).toBeGreaterThan(0);
		expect(wash.alpha).toBeLessThan(1);
	});

	it.each(WASHES)('%s never lowers the contrast of a label that holds 4.5:1 at rest, danger labels included', (name) => {
		const wash = colour(tokens[name]!);
		for (const label of [fg, ...labels(fg)]) {
			for (const surface of GREYS) {
				// The tone's premise: a light label over darker glass (dark), a dark label over lighter glass (light).
				if (luminance(label) > luminance(surface) !== (tone === 'dark')) continue;
				const rest = contrast(label, surface);
				if (rest < 4.5) continue;
				expect(contrast(label, over(wash, surface)), `${label} on ${surface}`).toBeGreaterThanOrEqual(rest);
			}
		}
	});

	it.each(WASHES)('%s is visible over mid grey glass', (name) => {
		const wash = colour(tokens[name]!);
		const grey: Rgb = [128, 128, 128];
		expect(contrast(over(wash, grey), grey)).toBeGreaterThanOrEqual(1.1);
	});

	it('presses deeper than it hovers', () => {
		expect(colour(tokens['--glass-tone-press-bg']!).alpha).toBeGreaterThan(colour(tokens['--glass-tone-hover-bg']!).alpha);
		expect(colour(tokens['--glass-tone-press-subtle']!).alpha).toBeGreaterThan(colour(tokens['--glass-tone-hover-subtle']!).alpha);
	});
});

it('a surface that starts afresh drops the shading of the glass it sits in', () => {
	const reset = RULES.find((rule) => rule.selector.startsWith(':where(') && rule.declarations['--glass-fg'] === 'initial')!;
	expect(reset).toBeDefined();
	for (const name of WASHES) expect(reset.declarations[name], name).toBe('initial');
});

const HOVER = 'var(--glass-tone-hover-bg, var(--glass-hover-bg))';
const PRESS = 'var(--glass-tone-press-bg, var(--glass-active-bg))';
const HOVER_SUBTLE = 'var(--glass-tone-hover-subtle, var(--glass-hover-subtle))';
const PRESS_SUBTLE = 'var(--glass-tone-press-subtle, var(--glass-active-subtle))';

/** Each hover and press fill under a label on toned glass: the component, the rule, its at-rule, the property and the value. */
const STATES: [string, string, string, string | null, string, string][] = [
	['ActionSheet', '.glass-action-sheet-button:hover:not(:disabled)', actionSheetSource, null, 'background-image', `linear-gradient(${HOVER}, ${HOVER})`],
	['ActionSheet', '.glass-action-sheet-button:active:not(:disabled)', actionSheetSource, null, 'background-image', `linear-gradient(${PRESS}, ${PRESS})`],
	['Alert', '.glass-alert-button:hover:not(:disabled)', alertSource, null, 'background-image', `linear-gradient(${HOVER}, ${HOVER})`],
	['MenuItem', '.menu-item:hover', menuItemSource, null, 'background', HOVER_SUBTLE],
	['MenuItem', '.menu-item:active', menuItemSource, null, 'background', PRESS_SUBTLE],
	['MenuItem', '.menu-item:focus-visible', menuItemSource, null, 'background', HOVER_SUBTLE],
	['MenuSubmenu', '.menu-submenu-trigger:hover', menuSubmenuSource, null, 'background', HOVER_SUBTLE],
	['Picker', '.picker-select:hover:not(:disabled)', pickerSource, '@media (hover: hover)', 'background', HOVER],
	['Picker', '.picker-select:active:not(:disabled)', pickerSource, null, 'background', PRESS],
	['Stepper', '.stepper-button:hover:not(:disabled)::before', stepperSource, '@media (hover: hover)', 'background-color', HOVER],
	[
		'Stepper',
		'.stepper-button:active:not(:disabled)::before',
		stepperSource,
		null,
		'background-color',
		'var(--glass-tone-press-bg, color-mix(in srgb, currentColor 16%, transparent))'
	],
	['IconButton', '.icon-button.variant-plain:hover', iconButtonSource, null, 'background', HOVER_SUBTLE],
	['SegmentedControl', '.segmented-item:not(.is-selected):not(:disabled):active', segmentedSource, null, 'background', PRESS_SUBTLE],
];

describe('hover and press fills under labels', () => {
	it.each(STATES)('%s %s reads the tone shading first', (_name, selector, source, at, property, value) => {
		expect(declarationsOf(componentRules(source), selector, at)?.[property]).toBe(value);
	});

	it('a ListRow keeps the theme fills, as its text keeps the theme colour', () => {
		// Its title reads --color-text, not --glass-fg, so a shade that follows
		// the tone could lean toward it. Its hover and press stay the theme's.
		const rules = componentRules(listRowSource);
		expect(declarationsOf(rules, '.list-row.interactive:hover')?.['background']).toBe('var(--glass-hover-subtle)');
		expect(declarationsOf(rules, '.row-title')?.['color']).toBe('var(--color-text, var(--glass-text-color-default))');
	});

	it('a held segment is shaded, not faded, so its label keeps its contrast', () => {
		const held = declarationsOf(componentRules(segmentedSource), '.segmented-item:not(.is-selected):not(:disabled):active')!;
		expect(held['opacity']).toBeUndefined();
	});
});
