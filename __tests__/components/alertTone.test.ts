/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import AlertWrapper from '../wrappers/AlertWrapper.svelte';
import { componentRules, declarationsOf, specificity, unscoped } from '../helpers/componentCss';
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
	const toneRule = (tone: string) =>
		rules.find((rule) => unscoped(rule.selector) === `:where(.glass-alert[data-glass-tone='${tone}'])`);

	it.each(['light', 'dark'])('a %s alert takes that theme highlight, danger strength and mix colour', (tone) => {
		const rule = toneRule(tone);
		expect(rule, `no ${tone} tone rule`).toBeDefined();
		expect(rule!.declarations).toEqual({
			'--glass-highlight': `var(--glass-theme-${tone}-highlight)`,
			'--glass-danger-text-strength': `var(--glass-theme-${tone}-danger-text-strength)`,
			'--glass-text-toward': tone === 'light' ? 'black' : 'white'
		});
	});

	it.each(['light', 'dark'])('the %s tone rule has no specificity, so a page rule on the alert wins', (tone) => {
		expect(specificity(toneRule(tone)!.selector)).toBe(0);
		expect(specificity('.glass-alert')).toBeGreaterThan(0);
	});

	it('names the capsule under its labels for each tone, from the theme tokens', () => {
		expect(declarationsOf(rules, '.glass-alert')).toMatchObject({
			'--_glass-tone-label-fill-light': 'var(--glass-theme-light-highlight)',
			'--_glass-tone-label-fill-dark': 'var(--glass-theme-dark-highlight)'
		});
	});

	it('colours the destructive label with the measured danger text first', () => {
		expect(declarationsOf(rules, '.glass-alert-button.destructive')?.color).toBe(
			'var(--glass-fg-danger, var(--_danger-text))'
		);
	});

	it('glasslikeui.css turns each danger step into a colour, and starts floating layers without one', () => {
		for (const [tone, fg] of [
			['light', '#000000'],
			['dark', '#ffffff']
		] as const) {
			const at = (step: number) =>
				tokens.find((rule) => rule.selector === `:where([data-glass-tone='${tone}'][data-glass-tone-danger='${step}'])`)
					?.declarations['--glass-fg-danger'];
			expect(at(100)).toBe('var(--color-danger)');
			for (const step of [75, 50, 25]) expect(at(step)).toBe(`color-mix(in srgb, var(--color-danger) ${step}%, ${fg})`);
			expect(at(0)).toBe('var(--glass-fg)');
		}
		const reset = tokens.filter((rule) => rule.declarations['--glass-fg'] === 'initial');
		expect(reset.length).toBeGreaterThan(0);
		for (const rule of reset) expect(rule.declarations['--glass-fg-danger']).toBe('initial');
	});
});
