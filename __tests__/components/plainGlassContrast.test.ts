/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { contrast, hex, type Rgb } from '../helpers/contrast';

/**
 * WCAG 2.2 AA 1.4.3 for the plain glass Button in both themes. The fill is see
 * through, and compositing is linear in the backdrop channels, so black and
 * white behind it bound every other backdrop, blurred and saturated ones
 * included.
 */

const rules = componentRules(buttonSource);
const LIGHT = ":where(:root[data-theme='light']) ";
const STATES = [
	['at rest', ''],
	['on hover', ':hover'],
	['when pressed', ':active']
] as const;

/** The library fill, innermost fallback of the page's fill tokens. */
function fill(prefix: string, pseudo: string): { colour: Rgb; alpha: number } {
	const value = declarationsOf(rules, `${prefix}.button.is-glass${pseudo}::before`)!['background']!;
	const match = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)\)+$/.exec(value.replace(/\s+/g, ' '));
	if (!match) throw new Error(`unexpected fill: ${value}`);
	return {
		colour: [Number(match[1]), Number(match[2]), Number(match[3])],
		alpha: Number(match[4])
	};
}

const painted = ({ colour, alpha }: { colour: Rgb; alpha: number }, backdrop: number) =>
	colour.map((c) => alpha * c + (1 - alpha) * backdrop) as Rgb;

/** How much of the prominent glass fill is opaque. */
const prominent =
	Number(
		/black\) (\d+)%, transparent/.exec(
			declarationsOf(rules, '.button.is-glass.is-tinted::before')!['background']!.replace(/\s+/g, ' ')
		)![1]
	) / 100;

describe.each<[string, string, string]>([
	['dark', '', '#f5f5f7'],
	['light', LIGHT, '#1d1d1f']
])('plain glass in the %s theme', (_theme, prefix, label) => {
	describe.each(STATES)('%s', (_state, pseudo) => {
		it.each([
			['black', 0],
			['white', 255]
		])('keeps its label at 4.5:1 over %s', (_backdrop, level) => {
			expect(contrast(hex(label), painted(fill(prefix, pseudo), level))).toBeGreaterThanOrEqual(4.5);
		});

		it('is more see-through than prominent glass', () => {
			expect(fill(prefix, pseudo).alpha).toBeLessThan(prominent);
		});
	});

	it('changes on hover and again when pressed', () => {
		const looks = STATES.map(([, pseudo]) => JSON.stringify(fill(prefix, pseudo)));
		expect(new Set(looks).size).toBe(3);
	});

	it.each(STATES)('reads the page fill tokens first %s', (_state, pseudo) => {
		const value = declarationsOf(rules, `${prefix}.button.is-glass${pseudo}::before`)!['background']!;
		const token = pseudo ? `var\\(--glass-button-fill-${pseudo.slice(1)}, ` : '';
		expect(value).toMatch(new RegExp(`^${token}var\\(--glass-button-fill, rgba\\(`));
	});
});
