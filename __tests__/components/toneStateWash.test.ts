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
import disclosureGroupSource from '../../src/lib/components/list/DisclosureGroup.svelte?raw';
import segmentedSource from '../../src/lib/components/interactive/SegmentedControl.svelte?raw';
import { parseRules } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, luminance, type Rgb } from '../helpers/contrast';

/**
 * Hover and press on toned glass darken the control: well away from the light
 * label of the dark tone, so it only gains contrast under the pointer and
 * while held, and faintly under the dark label of the light tone, where the
 * glass is often near white already, so it keeps 4.5:1. The theme's own hover and press fills lean toward the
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

describe('the dark tone', () => {
	const tokens = toneTokens('dark');
	const fg = colour(tokens['--glass-fg']!).rgb;

	it.each(WASHES)('%s is black, away from the white label', (name) => {
		const wash = colour(tokens[name]!);
		expect(fg).toEqual([255, 255, 255]);
		expect(wash.rgb).toEqual([0, 0, 0]);
		expect(wash.alpha).toBeGreaterThan(0);
		expect(wash.alpha).toBeLessThan(1);
	});

	it.each(WASHES)('%s never lowers the contrast of a label that holds 4.5:1 at rest, danger labels included', (name) => {
		const wash = colour(tokens[name]!);
		for (const label of [fg, ...labels(fg)]) {
			for (const surface of GREYS) {
				// The tone's premise: a light label over darker glass.
				if (luminance(label) <= luminance(surface)) continue;
				const rest = contrast(label, surface);
				if (rest < 4.5) continue;
				expect(contrast(label, over(wash, surface)), `${label} on ${surface}`).toBeGreaterThanOrEqual(rest);
			}
		}
	});

	it.each(WASHES)('%s is visible over mid grey glass', (name) => {
		const grey: Rgb = [128, 128, 128];
		expect(contrast(over(colour(tokens[name]!), grey), grey)).toBeGreaterThanOrEqual(1.1);
	});
});

/**
 * The light tone darkens, faintly. The glass is often near white already,
 * where a lighter shade cannot show. The dark label keeps at least 4.5:1:
 * each wash is held to the lowest rest contrast the browser runs find on
 * light-toned glass for the controls that use it.
 */
describe('the light tone', () => {
	const tokens = toneTokens('light');
	const fg = colour(tokens['--glass-fg']!).rgb;
	/**
	 * The lowest rest contrast on light-toned glass over the toneSurfaces
	 * backdrops: 4.76:1 for a segment on glass over #a0a0a0 in the dark theme
	 * (the -subtle pair), and 6.37:1 for a destructive capsule label (the -bg
	 * pair, on ActionSheet and Alert capsules).
	 */
	const LOWEST_REST: Record<(typeof WASHES)[number], number> = {
		'--glass-tone-hover-bg': 6.37,
		'--glass-tone-press-bg': 6.37,
		'--glass-tone-hover-subtle': 4.76,
		'--glass-tone-press-subtle': 4.76
	};
	/** How far each wash must set itself apart from the rest fill over white. */
	const SEEN: Record<(typeof WASHES)[number], number> = {
		'--glass-tone-hover-bg': 1.1,
		'--glass-tone-press-bg': 1.1,
		'--glass-tone-hover-subtle': 1.04,
		'--glass-tone-press-subtle': 1.06
	};

	it.each(WASHES)('%s is a faint black wash', (name) => {
		const wash = colour(tokens[name]!);
		expect(fg).toEqual([0, 0, 0]);
		expect(wash.rgb).toEqual([0, 0, 0]);
		expect(wash.alpha).toBeGreaterThan(0);
		expect(wash.alpha).toBeLessThanOrEqual(0.1);
	});

	it.each(WASHES)('%s keeps 4.5:1 for every label at the lowest rest contrast found, danger labels included', (name) => {
		const wash = colour(tokens[name]!);
		for (const label of [fg, ...labels(fg)]) {
			for (const surface of GREYS) {
				// The tone's premise: a dark label over lighter glass.
				if (luminance(label) >= luminance(surface)) continue;
				if (contrast(label, surface) < LOWEST_REST[name]) continue;
				expect(contrast(label, over(wash, surface)), `${label} on ${surface}`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	it.each(WASHES)('%s shows over white glass', (name) => {
		const white: Rgb = [255, 255, 255];
		expect(contrast(over(colour(tokens[name]!), white), white)).toBeGreaterThanOrEqual(SEEN[name]);
	});
});

describe.each(['light', 'dark'] as const)('the %s tone', (tone) => {
	const tokens = toneTokens(tone);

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
	['MenuSubmenu', '.menu-submenu-trigger:active', menuSubmenuSource, null, 'background', PRESS_SUBTLE],
	['Alert', '.glass-alert-button:active:not(:disabled)', alertSource, null, 'background-image', `linear-gradient(${PRESS}, ${PRESS})`],
	['Picker', '.picker-select:hover:not(:disabled)', pickerSource, '@media (hover: hover)', 'background', 'var(--glass-tone-hover-subtle, var(--glass-hover-bg))'],
	['Picker', '.picker-select:active:not(:disabled)', pickerSource, null, 'background', 'var(--glass-tone-press-subtle, var(--glass-active-bg))'],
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
	// As ListRow: the tone's row shading, then --glass-fg-wash, then the theme fills.
	[
		'DisclosureGroup',
		'.disclosure-header:hover',
		disclosureGroupSource,
		'@media (hover: hover)',
		'background',
		'var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)))'
	],
	[
		'DisclosureGroup',
		'.disclosure-header:active',
		disclosureGroupSource,
		null,
		'background',
		'var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)))'
	],
];

it('an open submenu takes the hover and press shading of the menu it sits in', () => {
	// A submenu panel is a menu, so the reset would start it afresh.
	const panel = declarationsOf(componentRules(menuSubmenuSource), '.menu-submenu-panel')!;
	for (const name of WASHES) expect(panel[name], name).toBe('inherit');
});

describe('hover and press fills under labels', () => {
	it.each(STATES)('%s %s reads the tone shading first', (_name, selector, source, at, property, value) => {
		expect(declarationsOf(componentRules(source), selector, at)?.[property]).toBe(value);
	});

	it('a ListRow follows the tone shading, as its text follows the tone', () => {
		// Its title reads --glass-fg, so its hover and press take the tone's row
		// shading, then --glass-fg-wash, then the theme fills, as DisclosureGroup.
		const rules = componentRules(listRowSource);
		expect(declarationsOf(rules, '.list-row.interactive:hover', '@media (hover: hover)')?.['background']).toBe(
			'var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)))'
		);
		expect(declarationsOf(rules, '.list-row.interactive:active')?.['background']).toBe(
			'var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)))'
		);
		expect(declarationsOf(rules, '.row-title')?.['color']).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default)))');
	});

	it('a held ListRow shrinks as a menu row does, and keeps its hit area', () => {
		const rules = componentRules(listRowSource);
		// Only a row that is its own link or button: a plain interactive row is
		// :active while a control in it is held, and must not move that control.
		expect(declarationsOf(rules, '.list-row.interactive:active')?.['scale']).toBeUndefined();
		for (const tag of ['a', 'button']) {
			expect(declarationsOf(rules, `${tag}.list-row.interactive:active`)?.['scale']).toBe('calc(1 - 0.03 * var(--glass-motion-enabled))');
			for (const swiped of ['[data-swipe-dragging]', "[data-swipe-state='open']", "[data-swipe-state='fullSwipe']"]) {
				expect(declarationsOf(rules, `.swipe-row${swiped} ${tag}.list-row.interactive:active`)?.['scale'], swiped).toBe('none');
			}
			expect(declarationsOf(rules, `${tag}.list-row.interactive::after`)).toEqual({ content: "''", position: 'absolute', inset: '0' });
			expect(declarationsOf(rules, `${tag}.list-row.interactive:active::after`)?.['inset']).toBe('-2%');
		}
		// The row does not clip, so the layer reaches past it. Its content clips the separator.
		expect(declarationsOf(rules, '.list-row')?.['overflow']).toBeUndefined();
		expect(declarationsOf(rules, '.list-row .row-content')?.['overflow']).toBe('hidden');
	});

	it('a DisclosureGroup header shades and shrinks as a ListRow that is its own control', () => {
		const row = componentRules(listRowSource);
		const header = componentRules(disclosureGroupSource);
		for (const [rowSelector, headerSelector, at] of [
			['.list-row.interactive:hover', '.disclosure-header:hover', '@media (hover: hover)'],
			['.list-row.interactive:active', '.disclosure-header:active', null]
		] as const) {
			expect(declarationsOf(header, headerSelector, at)?.['background']).toBe(declarationsOf(row, rowSelector, at)?.['background']);
		}
		expect(declarationsOf(header, '.disclosure-header:active:not(:has(a[href]:active)):not(:has(button:active)):not(:has(input:active)):not(:has(select:active)):not(:has(textarea:active)):not(:has([tabindex]:active))')?.['scale']).toBe(declarationsOf(row, 'button.list-row.interactive:active')?.['scale']);
		expect(declarationsOf(header, '.disclosure-header:active::after')?.['inset']).toBe(declarationsOf(row, 'button.list-row.interactive:active::after')?.['inset']);
		// Its own derived shading is the row's, too.
		for (const name of ['--_tone-hover', '--_tone-press']) {
			expect(declarationsOf(header, '.disclosure-group')?.[name], name).toBe(declarationsOf(row, '.list-row')?.[name]);
		}
	});

	it('a held segment is shaded, not faded, so its label keeps its contrast', () => {
		const held = declarationsOf(componentRules(segmentedSource), '.segmented-item:not(.is-selected):not(:disabled):active')!;
		expect(held['opacity']).toBeUndefined();
	});
});

/** The press shrink: its rule and the hit area kept under it, per control. Null where it draws no ::after. */
const PRESSES: [string, string, string, string | null][] = [
	['ActionSheet', '.glass-action-sheet-button:active:not(:disabled)', actionSheetSource, '.glass-action-sheet-button:active:not(:disabled)::after'],
	['Alert', '.glass-alert-button:active:not(:disabled)', alertSource, '.glass-alert-button:active:not(:disabled)::after'],
	['MenuItem', '.menu-item:active', menuItemSource, '.menu-item:active::after'],
	['MenuSubmenu', '.menu-submenu-trigger:active', menuSubmenuSource, '.menu-submenu-trigger:active::after'],
	['Picker', '.picker-control:has(> .picker-select:active:not(:disabled))', pickerSource, null],
	['Stepper', '.stepper-button:active:not(:disabled)', stepperSource, '.stepper-button:active:not(:disabled)::after'],
	[
		'SegmentedControl',
		'.segmented-item:not(.is-selected):not(:disabled):active',
		segmentedSource,
		'.segmented-item:not(.is-selected):not(:disabled):active::after'
	],
	['IconButton', '.icon-button.variant-plain:active', iconButtonSource, '.icon-button.variant-plain:active::after'],
	// The summary is its own control, as a ListRow that is its own link or button.
	['DisclosureGroup', '.disclosure-header:active:not(:has(a[href]:active)):not(:has(button:active)):not(:has(input:active)):not(:has(select:active)):not(:has(textarea:active)):not(:has([tabindex]:active))', disclosureGroupSource, '.disclosure-header:active::after']
];

describe('the press shrink', () => {
	it.each(PRESSES)('%s %s shrinks by 3%, and not under reduced motion', (_name, selector, source, slop) => {
		const rules = componentRules(source);
		// --glass-motion-enabled is 0 under reduced motion, which makes this scale 1.
		expect(declarationsOf(rules, selector)?.['scale']).toBe('calc(1 - 0.03 * var(--glass-motion-enabled))');
		if (slop) {
			// An empty layer, there at rest too, so a press adds nothing under the pointer.
			const base = declarationsOf(rules, `${slop.split(':')[0]}::after`)!;
			expect(base['content']).toBe("''");
			expect(base['position']).toBe('absolute');
			expect(base['inset']).toBe('0');
			// 2% out on each side more than makes up the 3% the control shrinks by.
			expect(declarationsOf(rules, slop)!['inset']).toBe('-2%');
		}
	});

	it('the stylesheet turns motion off under reduced motion, so no control shrinks there', () => {
		const media = RULES.filter((rule) => rule.at === '@media (prefers-reduced-motion: reduce)' && rule.declarations['--glass-motion-enabled'] !== undefined);
		expect(media.map((rule) => rule.declarations['--glass-motion-enabled'])).toContain('0');
		const marked = RULES.filter((rule) => /data-reduced-motion='true'/.test(rule.selector) && rule.declarations['--glass-motion-enabled'] !== undefined);
		expect(marked.map((rule) => rule.declarations['--glass-motion-enabled'])).toContain('0');
	});

	it('a section marked for reduced motion turns it off too, not only the root', () => {
		const inner = RULES.find((rule) => rule.selector === "[data-reduced-motion='true']:where(:not(:root))");
		expect(inner?.declarations['--glass-motion-enabled']).toBe('0');
	});

	it('the Picker shrinks its select and chevrons together, not the select alone', () => {
		const rules = componentRules(pickerSource);
		expect(declarationsOf(rules, '.picker-select:active:not(:disabled)')?.['scale']).toBeUndefined();
	});

	it('a disabled menu item does not shrink', () => {
		expect(declarationsOf(componentRules(menuItemSource), '.menu-item.disabled:active')?.['scale']).toBe('none');
	});
});
