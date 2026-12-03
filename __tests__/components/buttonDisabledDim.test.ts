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
		'matches the dimming rule as a %s <button>',
		(variant) => {
			render(ButtonWrapper, { props: { variant, disabled: true } });
			const button = screen.getByRole('button');
			expect(button.matches(':disabled')).toBe(true);
			expect(button).toBeDisabled();
		}
	);

	it('leaves an enabled button undimmed', () => {
		render(ButtonWrapper, { props: {} });
		expect(screen.getByRole('button').matches(':disabled')).toBe(false);
	});
});
