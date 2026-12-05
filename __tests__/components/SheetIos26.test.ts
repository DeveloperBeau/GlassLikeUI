/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';
import { resolveToken } from '../helpers/cssCascade';
import { colour, worstContrast } from '../helpers/colourMath';
import { glassButtonVars } from '../../src/lib/constants/variants';
import type { Rgb } from '../helpers/contrast';

/**
 * iOS 26 sheets below full height float inset from the screen edges on Liquid
 * Glass (WWDC25 323, "Build a SwiftUI app with the new design"). The header
 * has no hairline under it, and its close button is a glass button like the
 * toolbar's.
 */

const sheetRules = componentRules(sheetSource);
const iconRules = componentRules(iconButtonSource);
const frame = () => document.querySelector('.sheet-inset-frame');

describe('Sheet inset default', () => {
	it('floats inset when no inset prop is given', async () => {
		render(SheetWrapper);
		await tick();
		expect(frame()).not.toBeNull();
		expect(document.querySelector('[role="dialog"]')?.parentElement).toBe(frame());
	});

	it('still sits edge to edge with inset={false}', async () => {
		render(SheetWrapper, { props: { inset: false } });
		await tick();
		expect(frame()).toBeNull();
		expect(document.querySelector('[role="dialog"]')?.parentElement).toHaveClass('sheet-backdrop');
	});
});

describe('Sheet header', () => {
	it('draws no hairline under the header', () => {
		const header = declarationsOf(sheetRules, '.sheet-header')!;
		for (const property of ['border', 'border-bottom', 'border-block-end', 'box-shadow']) {
			expect(header[property], property).toBeUndefined();
		}
	});
});

/**
 * The plain glass IconButton rules, renamed for the close button. Sheet is a
 * primitive and cannot import IconButton (see Documentation/Architecture/rings.md),
 * so it repeats the rules, and this keeps the two from drifting apart.
 */
const GLASS_RULES = iconRules
	.map((rule) => ({ ...rule, selector: unscoped(rule.selector) }))
	.filter((rule) => rule.selector.includes('.icon-button.is-glass') && !rule.selector.includes('.is-tinted'))
	.map((rule) => ({ ...rule, selector: rule.selector.replace('.icon-button.is-glass', '.sheet-close-btn') }));

describe('Sheet close button glass', () => {
	it('finds the glass rules to copy', () => {
		expect(GLASS_RULES.length).toBeGreaterThanOrEqual(10);
	});

	it.each(GLASS_RULES.map((r) => [r.at ?? 'no at-rule', r.selector, r] as const))(
		'matches the glass IconButton for %s %s',
		(_at, selector, rule) => {
			const own = declarationsOf(sheetRules, selector, rule.at);
			expect(own, selector).toBeDefined();
			// The sheet names its transitions rather than using all (see
			// SheetDismiss.test.ts). glassPressBounce.test.ts checks its timing.
			const { transition: _transition, ...rest } = rule.declarations;
			expect(own).toMatchObject(rest);
		}
	);

	it('sets the glass variant blur, saturation and opacity the IconButton gets inline', () => {
		const base = declarationsOf(sheetRules, '.sheet-close-btn')!;
		const glass = glassButtonVars('glass')!;
		expect(base['--btn-glass-blur']).toBe(`${glass.blur}px`);
		expect(base['--btn-glass-saturation']).toBe(String(glass.saturation));
		expect(base['--btn-glass-opacity']).toBe(String(glass.opacity));
	});

	it('drops the old flat tint', () => {
		const base = declarationsOf(sheetRules, '.sheet-close-btn')!;
		expect(base.background).toBe('transparent');
		expect(declarationsOf(sheetRules, '.sheet-close-btn:hover')?.background).toBeUndefined();
	});

	// The sheet as composited over white, black and dark pages (see sheetFocusRing.test.ts).
	const SHEETS: Record<'dark' | 'light', Rgb[]> = {
		dark: [
			[53, 53, 54.6],
			[22.4, 22.4, 24],
			[25.76, 25.76, 27.6]
		],
		light: [
			[242.76, 242.76, 242.76],
			[224.4, 224.4, 224.4],
			[226.416, 226.416, 226.56]
		]
	};
	const LIGHT = ":where(:root[data-theme='light']) ";

	it.each([
		['dark', 'rest', '', ''],
		['dark', 'hover', '', ':hover'],
		['dark', 'pressed', '', ':active'],
		['light', 'rest', LIGHT, ''],
		['light', 'hover', LIGHT, ':hover'],
		['light', 'pressed', LIGHT, ':active']
	] as const)('holds 4.5:1 for the glyph on the %s sheet, %s', (theme, _name, prefix, state) => {
		const page = { attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} };
		const tokens = { '--glass-text-color-default': resolveToken(tokensCss, '--glass-text-color-default', page)! };
		const ink = colour(declarationsOf(sheetRules, '.sheet-close-btn')!.color!, tokens);
		const fill = colour(declarationsOf(sheetRules, `${prefix}.sheet-close-btn${state}::before`)!.background!, tokens);
		expect(worstContrast(ink, fill, SHEETS[theme])).toBeGreaterThanOrEqual(4.5);
	});
});
