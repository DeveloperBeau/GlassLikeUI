/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { resolveToken } from '../helpers/cssCascade';
import { componentRules, specificity, unscoped } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 1.4.3 for glassProminent. The fill is see-through, so the label has to
 * hold 4.5:1 whatever is behind the button. Compositing is linear in the
 * backdrop channels, so black and white behind it bound every other backdrop,
 * blurred and saturated ones included.
 */

const rules = componentRules(buttonSource);
const STATES = [
	['at rest', ''],
	['on hover', ':hover'],
	['when pressed', ':active']
] as const;

const tinted = (pseudo: string) =>
	rules.find(
		(r) => r.at === null && unscoped(r.selector) === `.button.is-glass.is-tinted${pseudo}::before`
	);

/** The accent share of the shade and the opacity of the fill, both 0 to 1. */
function fill(pseudo: string): { shade: number; alpha: number } {
	const value = tinted(pseudo)?.declarations['background']?.replace(/\s+/g, ' ') ?? '';
	const match =
		/^color-mix\( ?in srgb, color-mix\(in srgb, var\(--color-accent\) ([\d.]+)%, black\) ([\d.]+)%, transparent ?\)$/.exec(
			value
		);
	if (!match) throw new Error(`unexpected fill: ${value}`);
	return { shade: Number(match[1]) / 100, alpha: Number(match[2]) / 100 };
}

const painted = (accent: Rgb, backdrop: number, pseudo: string): Rgb => {
	const { shade, alpha } = fill(pseudo);
	return accent.map((c) => alpha * shade * c + (1 - alpha) * backdrop) as Rgb;
};

const accent = hex(resolveToken(tokensCss, '--color-accent', { attributes: {}, features: {} })!);

describe.each(STATES)('glassProminent %s', (_name, pseudo) => {
	it.each([
		['black', 0],
		['white', 255]
	])('holds 4.5:1 with the default accent over %s', (_backdrop, level) => {
		expect(contrast([255, 255, 255], painted(accent, level, pseudo))).toBeGreaterThanOrEqual(4.5);
	});

	// A pale accent with a dark label: its worst backdrop is black.
	it.each([
		['black', 0],
		['white', 255]
	])('holds 4.5:1 for a pale accent and dark label over %s', (_backdrop, level) => {
		expect(
			contrast(hex('#0f1014'), painted(hex('#dcdff0'), level, pseudo))
		).toBeGreaterThanOrEqual(4.5);
	});

	it('still lets the backdrop through', () => {
		expect(fill(pseudo).alpha).toBeLessThanOrEqual(0.85);
	});
});

describe('glassProminent feedback', () => {
	it('shades the fill further on hover and again when pressed', () => {
		expect(fill(':hover').shade).toBeLessThan(fill('').shade);
		expect(fill(':active').shade).toBeLessThan(fill(':hover').shade);
	});

	it('lets the pressed fill win while the pointer is also over the button', () => {
		const hover = tinted(':hover')!;
		const active = tinted(':active')!;
		expect(specificity(active.selector)).toBe(specificity(hover.selector));
		expect(rules.indexOf(active)).toBeGreaterThan(rules.indexOf(hover));
	});

	it('labels the fill with --color-on-accent, white by default', () => {
		const label = rules.find(
			(r) => r.at === null && unscoped(r.selector) === '.button.is-glass.is-tinted'
		);
		expect(label?.declarations['color']).toBe('var(--color-on-accent, white)');
	});
});
