/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import segmentedSource from '../../src/lib/components/interactive/SegmentedControl.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * Text and glyphs on glass read --glass-fg first, so they can follow the tone
 * of the backdrop behind the glass, as on iOS 26, once a page or the library
 * sets it. Unset, each falls back to the theme colour it used before.
 */

const THEME_TEXT = 'var(--color-text, var(--glass-text-color-default, #f5f5f7))';

const CASES: [string, string, string, string][] = [
	['Sheet', sheetSource, '.sheet-header', THEME_TEXT],
	['Sheet', sheetSource, '.sheet-title', THEME_TEXT],
	['Sheet', sheetSource, '.sheet-close-btn', THEME_TEXT],
	['Alert', alertSource, '.glass-alert', THEME_TEXT],
	['Button', buttonSource, '.button.is-glass', THEME_TEXT],
	['IconButton', iconButtonSource, '.icon-button.is-glass', THEME_TEXT],
	['SegmentedControl', segmentedSource, '.segmented', 'var(--color-text, var(--glass-text-color-default))']
];

describe.each(CASES)('%s %s', (_name, source, selector, fallback) => {
	it('reads --glass-fg, falling back to the theme colour', () => {
		expect(declarationsOf(componentRules(source), selector)?.color).toBe(`var(--glass-fg, ${fallback})`);
	});
});
