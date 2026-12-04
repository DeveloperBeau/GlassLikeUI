/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * iOS 26 glass "reacts to user interaction by scaling, bouncing, and
 * shimmering" (WWDC25 323). Pressed, a glass button grows a little, and on
 * release it settles back with a small overshoot. Under reduced motion it
 * does neither. The press used to only darken the fill.
 */

const PARTS = [
	['Button', componentRules(buttonSource), '.button.is-glass'],
	['IconButton', componentRules(iconButtonSource), '.icon-button.is-glass'],
	['Sheet close button', componentRules(sheetSource), '.sheet-close-btn']
] as const;

/** The y values of a cubic-bezier() in a transition, or null. */
function bezierYs(transition: string, property: string): [number, number] | null {
	const part = transition.split(/,(?![^(]*\))/).find((p) => p.trim().startsWith(`${property} `));
	const match = part && /cubic-bezier\(\s*[\d.]+,\s*([\d.-]+),\s*[\d.]+,\s*([\d.-]+)\s*\)/.exec(part);
	return match ? [Number(match[1]), Number(match[2])] : null;
}

describe.each(PARTS)('%s press feedback', (_name, rules, selector) => {
	it('grows a little while pressed, by more than 1% and at most 8%', () => {
		const scale = Number(declarationsOf(rules, `${selector}:active`)?.scale);
		expect(scale).toBeGreaterThan(1.01);
		expect(scale).toBeLessThanOrEqual(1.08);
	});

	it('bounces: the scale eases with an overshoot', () => {
		const ys = bezierYs(declarationsOf(rules, selector)?.transition ?? '', 'scale');
		expect(ys).not.toBeNull();
		expect(Math.max(...ys!)).toBeGreaterThan(1);
	});

	it('keeps the other transitions on the fast timing', () => {
		expect(declarationsOf(rules, selector)?.transition).toMatch(/var\(--transition-fast\)/);
	});

	it('does not grow under reduced motion, from the media query or the attribute', () => {
		expect(declarationsOf(rules, `${selector}:active`, '@media (prefers-reduced-motion: reduce)')?.scale).toBe('none');
		expect(declarationsOf(rules, `:where([data-reduced-motion='true']) ${selector}:active`)?.scale).toBe('none');
	});
});
