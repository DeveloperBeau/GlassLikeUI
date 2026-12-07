/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import source from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import ActionSheetWrapper from '../wrappers/ActionSheetWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';

/**
 * The ActionSheet runs the adaptive tone as the Alert does: on the sheet in
 * its centred form, and on each glass group when it sits by its anchor. jsdom
 * neither paints nor hit tests, so the tone is driven through stubs and the
 * styling is read from the compiled CSS.
 */

const rules = componentRules(source);
const rule = (selector: string) => rules.find((r) => unscoped(r.selector) === selector)?.declarations;
const ACTIONS = [
	{ label: 'Delete Photo', role: 'destructive' as const },
	{ label: 'Cancel', role: 'cancel' as const }
];

function setViewport(width: number) {
	Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}
const WIDTH = window.innerWidth;

beforeEach(() => {
	Object.defineProperty(document, 'elementsFromPoint', {
		configurable: true,
		value: () => [...document.querySelectorAll('.glass-action-sheet, .glass-action-sheet-group, .glass-action-sheet-backdrop')]
	});
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return { left: 20, top: 200, width: 300, height: 180, right: 320, bottom: 380, x: 20, y: 200 } as DOMRect;
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	setViewport(WIDTH);
	Reflect.deleteProperty(document, 'elementsFromPoint');
});

async function open(anchored: boolean) {
	render(ActionSheetWrapper, { props: { actions: ACTIONS, anchored } });
	await fireEvent.click(document.getElementById('opener')!);
	await tick();
}

describe('ActionSheet tone wiring', () => {
	it('tones the centred sheet itself', async () => {
		setViewport(390);
		await open(false);
		const sheet = document.querySelector<HTMLElement>('.glass-action-sheet')!;
		expect(sheet.getAttribute('data-glass-tone')).toMatch(/^(light|dark)$/);
		expect(document.querySelector('.glass-action-sheet-group')!.hasAttribute('data-glass-tone')).toBe(false);
	});

	it('tones each glass group of a sheet by its anchor, where the glass is', async () => {
		setViewport(1280);
		await open(true);
		const sheet = document.querySelector<HTMLElement>('.glass-action-sheet')!;
		expect(sheet).toHaveAttribute('data-placement', 'anchored');
		expect(sheet.hasAttribute('data-glass-tone')).toBe(false);
		const groups = [...document.querySelectorAll<HTMLElement>('.glass-action-sheet-group')];
		expect(groups).toHaveLength(2);
		for (const group of groups) expect(group.getAttribute('data-glass-tone')).toMatch(/^(light|dark)$/);
	});
});

describe('ActionSheet tone styling', () => {
	const SURFACES = ['.glass-action-sheet', '.glass-action-sheet-group'];

	it.each(SURFACES)('%s takes each tone value from the live public token', (selector) => {
		expect(declarationsOf(rules, selector)).toMatchObject({
			'--_glass-tone-label-fill-light': 'var(--glass-highlight)',
			'--_glass-tone-label-fill-dark': 'var(--glass-highlight)',
			'--_glass-tone-danger-strength-light': 'var(--glass-danger-text-strength, 25%)',
			'--_glass-tone-danger-strength-dark': 'var(--glass-danger-text-strength, 25%)'
		});
	});

	it.each(SURFACES)("%s takes the other theme's tokens for a tone that is not the theme's", (selector) => {
		expect(rule(`:root:not([data-theme='light']) ${selector}`)).toEqual({
			'--_glass-tone-label-fill-light': 'var(--glass-theme-light-highlight)',
			'--_glass-tone-danger-strength-light': 'var(--glass-theme-light-danger-text-strength)'
		});
		expect(rule(`:root[data-theme='light'] ${selector}`)).toEqual({
			'--_glass-tone-label-fill-dark': 'var(--glass-theme-dark-highlight)',
			'--_glass-tone-danger-strength-dark': 'var(--glass-theme-dark-danger-text-strength)'
		});
	});

	it.each(['light', 'dark'])('a %s surface sets only private variables, inherited by its buttons', (tone) => {
		for (const selector of SURFACES) {
			expect(rule(`${selector}[data-glass-tone='${tone}']`)).toEqual({
				'--_sheet-capsule': `var(--_glass-tone-label-fill-${tone})`,
				'--_sheet-danger-strength': `var(--_glass-tone-danger-strength-${tone})`,
				'--_sheet-toward': tone === 'light' ? 'black' : 'white'
			});
		}
	});

	it('paints the veil over the glass of the centred sheet and of each group', () => {
		const veiled = 'linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg)';
		expect(declarationsOf(rules, '.glass-action-sheet:not(.anchored)')?.background).toBe(veiled);
		expect(declarationsOf(rules, '.glass-action-sheet-group')?.background).toBe(veiled);
	});

	it('draws the capsule and mixes the danger text from those variables', () => {
		const button = declarationsOf(rules, '.glass-action-sheet-button')!;
		expect(button['background-color']).toBe('var(--_sheet-capsule, var(--glass-highlight))');
		expect(button['--_danger-text']).toBe(
			'var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--_sheet-danger-strength, var(--glass-danger-text-strength, 25%)), var(--_sheet-toward, var(--glass-text-toward, white))))'
		);
		expect(declarationsOf(rules, '.glass-action-sheet-button.destructive')?.color).toBe(
			'var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)))'
		);
	});

	it('gives each group the text colour of its own tone, for a sheet by its anchor', () => {
		expect(declarationsOf(rules, '.glass-action-sheet-group')?.color).toBe(
			'var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)))'
		);
		expect(declarationsOf(rules, '.glass-action-sheet-message')?.color).toBe(
			'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text, var(--glass-text-color-default, #f5f5f7))))'
		);
	});

	it('no rule on the sheet sets a public token', () => {
		for (const r of rules.filter((r) => /\.glass-action-sheet(?:-group)?(?![-\w])/.test(unscoped(r.selector)))) {
			for (const name of Object.keys(r.declarations)) {
				if (name.startsWith('--')) expect(name.startsWith('--_'), `${r.selector} sets ${name}`).toBe(true);
			}
		}
	});
});
