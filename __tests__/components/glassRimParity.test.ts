/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import actionSheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import type { CssRule } from '../helpers/cssCascade';

/**
 * Glass draws its rim the same on every edge: a thin --glass-highlight line
 * and a soft glow inside, and the line alone under reduced transparency. The
 * glass buttons, the sheet and the alert drew a line along the top only, so
 * they did not match the glass beside them. These read the compiled CSS,
 * since jsdom paints nothing.
 */

const MEDIA = '@media (prefers-reduced-transparency: reduce)';
const ATTRIBUTE = ":where([data-reduced-transparency='true']) ";

/** The top-level parts of a box-shadow list, whitespace normalised. */
function shadows(value: string | undefined): string[] {
	if (!value) return [];
	const parts: string[] = [];
	let depth = 0;
	let current = '';
	for (const char of value) {
		if (char === '(') depth++;
		if (char === ')') depth--;
		if (char === ',' && depth === 0) {
			parts.push(current);
			current = '';
		} else current += char;
	}
	parts.push(current);
	return parts.map((part) => part.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

const insetOnly = (value: string | undefined) => shadows(value).filter((part) => part.startsWith('inset'));

function boxShadow(rules: CssRule[], selector: string, at: string | null = null): string | undefined {
	return declarationsOf(rules, selector, at)?.['box-shadow'];
}

const glassRules = componentRules(glassSource);
// Glass draws its rim with a .glass-rim element before its content (see glassInPlace.browser.ts).
const RIM = shadows(boxShadow(glassRules, '.glass-rim'));
const RIM_REDUCED = shadows(boxShadow(glassRules, '.glass-rim', MEDIA));

const SURFACES: [string, CssRule[], string][] = [
	['Button', componentRules(buttonSource), '.button.is-glass::after'],
	['IconButton', componentRules(iconButtonSource), '.icon-button.is-glass::after'],
	['Sheet close button', componentRules(sheetSource), '.sheet-close-btn::after'],
	['Sheet', componentRules(sheetSource), '.sheet-container'],
	['Alert', componentRules(alertSource), '.glass-alert'],
	['ActionSheet, centred', componentRules(actionSheetSource), '.glass-action-sheet:not(.anchored)'],
	['ActionSheet, anchored group', componentRules(actionSheetSource), '.glass-action-sheet-group']
];

describe('the glass rim', () => {
	it('Glass draws a line and a glow on every edge, and the line alone under reduced transparency', () => {
		expect(RIM).toEqual(['inset 0 0 0 0.5px var(--glass-highlight)', 'inset 0 0 10px 0 rgba(255, 255, 255, 0.06)']);
		expect(RIM_REDUCED).toEqual(['inset 0 0 0 0.5px var(--glass-highlight)']);
		expect(shadows(boxShadow(glassRules, `${ATTRIBUTE}.glass-rim`))).toEqual(RIM_REDUCED);
	});

	describe.each(SURFACES)('%s', (_name, rules, selector) => {
		it('draws the same rim as Glass, with no top-only line', () => {
			const value = boxShadow(rules, selector);
			expect(insetOnly(value)).toEqual(RIM);
			expect(value).not.toMatch(/inset 0 1px 0/);
		});

		it('drops the glow under reduced transparency, by the media query and by the attribute', () => {
			expect(insetOnly(boxShadow(rules, selector, MEDIA))).toEqual(RIM_REDUCED);
			expect(insetOnly(boxShadow(rules, `${ATTRIBUTE}${selector}`))).toEqual(RIM_REDUCED);
		});
	});

	it('the action sheet keeps its drop shadows', () => {
		const rules = componentRules(actionSheetSource);
		expect(shadows(boxShadow(rules, '.glass-action-sheet:not(.anchored)'))[0]).toBe('0 24px 60px -12px var(--glass-shadow)');
		expect(shadows(boxShadow(rules, '.glass-action-sheet-group'))[0]).toBe('0 16px 48px -12px var(--glass-shadow)');
	});

	it('the sheet and the alert keep their drop shadows', () => {
		expect(shadows(boxShadow(componentRules(sheetSource), '.sheet-container'))[0]).toBe('0 -8px 32px -8px var(--glass-shadow)');
		expect(shadows(boxShadow(componentRules(alertSource), '.glass-alert'))[0]).toBe('0 24px 60px -12px var(--glass-shadow)');
	});
});
