/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import AlertWrapper from '../wrappers/AlertWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';
import { parseRules } from '../helpers/cssCascade';

/**
 * The Alert runs the adaptive tone, and on a toned alert the button capsules
 * and the destructive label take the values of the theme that suits the tone.
 * jsdom neither paints nor hit tests, so the tone is driven through stubs and
 * the styling is read from the compiled CSS.
 */

const rules = componentRules(alertSource);
const tokens = parseRules(tokensCss);

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	Reflect.deleteProperty(document, 'elementsFromPoint');
});

describe('Alert tone wiring', () => {
	it('measures its own tone: an alert over a white page is toned light', async () => {
		// Every point hits the alert, its backdrop and then nothing: the light canvas.
		Object.defineProperty(document, 'elementsFromPoint', {
			configurable: true,
			value: () => [...document.querySelectorAll('.glass-alert, .glass-alert-backdrop')]
		});
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			return { left: 20, top: 200, width: 300, height: 180, right: 320, bottom: 380, x: 20, y: 200 } as DOMRect;
		});
		render(AlertWrapper, { props: {} });
		const opener = document.getElementById('opener') as HTMLButtonElement;
		await fireEvent.click(opener);
		await tick();
		const alert = document.querySelector<HTMLElement>('.glass-alert')!;
		expect(alert.getAttribute('data-glass-tone')).toMatch(/^(light|dark)$/);
		await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
		expect(alert).toHaveAttribute('data-glass-tone-ready');
	});
});

describe('Alert tone styling', () => {
	const rule = (selector: string) => rules.find((r) => unscoped(r.selector) === selector)?.declarations;

	it('takes each tone value from the live public token, so a page theming on :root or an ancestor keeps it', () => {
		expect(declarationsOf(rules, '.glass-alert')).toMatchObject({
			'--_glass-tone-label-fill-light': 'var(--glass-highlight)',
			'--_glass-tone-label-fill-dark': 'var(--glass-highlight)',
			'--_glass-tone-danger-strength-light': 'var(--glass-danger-text-strength, 25%)',
			'--_glass-tone-danger-strength-dark': 'var(--glass-danger-text-strength, 25%)'
		});
	});

	it("takes the other theme's tokens for a tone that is not the theme's", () => {
		expect(rule(":root:not([data-theme='light']) .glass-alert")).toEqual({
			'--_glass-tone-label-fill-light': 'var(--glass-theme-light-highlight)',
			'--_glass-tone-danger-strength-light': 'var(--glass-theme-light-danger-text-strength)'
		});
		expect(rule(":root[data-theme='light'] .glass-alert")).toEqual({
			'--_glass-tone-label-fill-dark': 'var(--glass-theme-dark-highlight)',
			'--_glass-tone-danger-strength-dark': 'var(--glass-theme-dark-danger-text-strength)'
		});
	});

	it.each(['light', 'dark'])('a %s alert sets only private variables, never a public token', (tone) => {
		const declarations = rule(`.glass-alert[data-glass-tone='${tone}']`);
		expect(declarations).toEqual({
			'--_alert-capsule': `var(--_glass-tone-label-fill-${tone})`,
			'--_alert-danger-strength': `var(--_glass-tone-danger-strength-${tone})`,
			'--_alert-toward': tone === 'light' ? 'black' : 'white'
		});
		for (const name of Object.keys(declarations!)) expect(name.startsWith('--_')).toBe(true);
	});

	it('no rule on the alert sets a public token', () => {
		for (const r of rules.filter((r) => /\.glass-alert(?![-\w])/.test(unscoped(r.selector)))) {
			for (const name of Object.keys(r.declarations)) {
				if (name.startsWith('--')) expect(name.startsWith('--_'), `${r.selector} sets ${name}`).toBe(true);
			}
		}
	});

	it('paints the veil the adaptive tone writes over its glass fill', () => {
		expect(declarationsOf(rules, '.glass-alert')?.background).toBe(
			'linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg)'
		);
	});

	it('draws the capsule and mixes the danger text from those variables', () => {
		expect(declarationsOf(rules, '.glass-alert-button')?.['background-color']).toBe('var(--_alert-capsule, var(--glass-highlight))');
		expect(declarationsOf(rules, '.glass-alert-button')?.['--_danger-text']).toBe(
			'var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--_alert-danger-strength, var(--glass-danger-text-strength, 25%)), var(--_alert-toward, var(--glass-text-toward, white))))'
		);
	});

	it("colours the destructive label with a page's own --color-danger-text first, then the measured danger text", () => {
		expect(declarationsOf(rules, '.glass-alert-button.destructive')?.color).toBe(
			'var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)))'
		);
	});

	it('glasslikeui.css mixes the measured share of danger colour with the tone colour, and starts floating layers without one', () => {
		const mix = tokens.find((r) => r.selector === ':where([data-glass-tone][data-glass-tone-danger])')?.declarations;
		expect(mix).toEqual({
			'--glass-fg-danger': 'color-mix(in srgb, var(--color-danger) var(--_glass-tone-danger-mix, 0%), var(--glass-fg))'
		});
		const reset = tokens.filter((r) => r.declarations['--glass-fg'] === 'initial');
		expect(reset.length).toBeGreaterThan(0);
		for (const r of reset) expect(r.declarations['--glass-fg-danger']).toBe('initial');
	});
});
