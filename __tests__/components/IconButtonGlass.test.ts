/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import IconButtonWrapper from '../wrappers/IconButtonWrapper.svelte';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import iconButtonSource from '../../src/lib/components/interactive/IconButton.svelte?raw';
import { componentRules, unscoped } from '../helpers/componentCss';

const button = () => screen.getByRole('button');

describe('IconButton glass variants', () => {
	it('renders glass as the neutral toolbar glass button', () => {
		render(IconButtonWrapper, { props: { variant: 'glass', label: 'Share' } });
		expect(button()).toHaveClass('variant-glass', 'is-glass');
		expect(button()).not.toHaveClass('is-tinted');
		const style = button().getAttribute('style')!;
		expect(style).toContain('--btn-glass-blur: 10px');
		expect(style).toContain('--btn-glass-saturation: 1.4');
		expect(style).toContain('--btn-glass-opacity: 0.3');
	});

	it('renders glassProminent tinted', () => {
		render(IconButtonWrapper, { props: { variant: 'glassProminent', label: 'Add' } });
		expect(button()).toHaveClass('is-glass', 'is-tinted');
		expect(button().getAttribute('style')).toContain('--btn-glass-blur: 20px');
		expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
	});

	it.each(['plain', 'filled'] as const)('leaves %s as before', (variant) => {
		render(IconButtonWrapper, { props: { variant, size: 'lg' } });
		expect(button()).not.toHaveClass('is-glass');
		expect(button().getAttribute('style')).toBe('--btn-size: 48px;');
	});

	it('stays a circle: a square box with a full radius', () => {
		const rules = componentRules(iconButtonSource);
		const base = rules.find((r) => r.at === null && unscoped(r.selector) === '.icon-button')!.declarations;
		expect(base['width']).toBe('var(--btn-size)');
		expect(base['height']).toBe('var(--btn-size)');
		expect(base['border-radius']).toBe('var(--glass-radius-full)');
	});

	it('paints its glass with exactly the rules of the glass Button', () => {
		const glassRules = (source: string, part: string) =>
			componentRules(source)
				.filter((r) => unscoped(r.selector).includes(`${part}.is-glass`))
				.map((r) => ({
					at: r.at,
					selector: unscoped(r.selector).replaceAll(part, '.PART'),
					declarations: Object.fromEntries(
						Object.entries(r.declarations).filter(([name]) => name !== 'position' || !r.selector.match(/is-glass(\.svelte-\w+)?$/))
					)
				}));
		expect(glassRules(iconButtonSource, '.icon-button')).toEqual(glassRules(buttonSource, '.button'));
	});
});
