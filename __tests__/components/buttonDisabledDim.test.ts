/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import ButtonWrapper from '../wrappers/ButtonWrapper.svelte';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

const rules = componentRules(buttonSource);

describe('a disabled Button', () => {
	it.each(['.button.disabled', '.button:disabled'])('dims %s and ignores the pointer', (selector) => {
		const d = declarationsOf(rules, selector);
		expect(d?.['opacity']).toBe('0.5');
		expect(d?.['pointer-events']).toBe('none');
	});

	it('dims as much as a disabled IconButton', () => {
		const icon = declarationsOf(componentRules(iconButtonSource), '.icon-button:disabled');
		expect(declarationsOf(rules, '.button:disabled')?.['opacity']).toBe(icon?.['opacity']);
	});

	it.each(['filled', 'outlined', 'plain', 'tinted', 'destructive', 'glass', 'glassProminent'] as const)(
		'puts a disabled %s <button> under the dimming rule',
		(variant) => {
			render(ButtonWrapper, { props: { variant, disabled: true } });
			const button = screen.getByRole('button');
			// The rule is .button:disabled, so the element needs both the base class and the state.
			expect(button).toHaveClass('button', `variant-${variant}`);
			expect(button.matches('.button:disabled')).toBe(true);
			expect(declarationsOf(rules, '.button:disabled')?.['opacity']).toBe('0.5');
		}
	);

	it('leaves an enabled button undimmed', () => {
		render(ButtonWrapper, { props: {} });
		const button = screen.getByRole('button');
		expect(button.matches('.button:disabled')).toBe(false);
		expect(button.matches('.button.disabled')).toBe(false);
	});
});
