/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import ButtonWrapper from '../wrappers/ButtonWrapper.svelte';
import buttonSource from '../../src/lib/components/interactive/Button.svelte?raw';
import { componentRules, declarationsOf, specificity, unscoped } from '../helpers/componentCss';

const button = () => screen.getByRole('button');
const style = () => button().getAttribute('style') ?? '';

describe('Button sizes and shapes', () => {
	it('renders xl larger than lg', () => {
		render(ButtonWrapper, { props: { size: 'xl' } });
		expect(button()).toHaveClass('size-xl');
		expect(style()).toContain('--btn-padding: 20px 40px');
		expect(style()).toContain('--btn-font-size: 1.1875rem');
	});

	it('leaves a default Button exactly as before', () => {
		render(ButtonWrapper, { props: {} });
		expect(style().replace(/\s+/g, ' ').trim()).toBe('--btn-padding: 12px 24px; --btn-font-size: 1rem;');
		expect(button()).not.toHaveAttribute('data-shape');
		expect(button()).not.toHaveAttribute('data-role');
		expect(button()).not.toHaveAttribute('aria-busy');
		expect(button()).not.toHaveAttribute('aria-label');
		expect(button().querySelector('.button-spinner')).toBeNull();
		expect(button().querySelector('.button-label')).toBeNull();
	});

	it('keeps the capsule when asked for by name', () => {
		render(ButtonWrapper, { props: { shape: 'capsule' } });
		expect(style()).not.toContain('--btn-radius');
		expect(button()).not.toHaveAttribute('data-shape');
	});

	it('makes a circle square', () => {
		render(ButtonWrapper, { props: { shape: 'circle', size: 'lg', variant: 'glass' } });
		expect(button()).toHaveAttribute('data-shape', 'circle');
		expect(style()).toContain('--btn-radius: 50%');
		expect(style()).toContain('aspect-ratio: 1 / 1');
		expect(style()).toContain('--btn-padding: 16px;');
	});

	it('gives a rounded rect the small radius', () => {
		render(ButtonWrapper, { props: { shape: 'roundedRect' } });
		expect(button()).toHaveAttribute('data-shape', 'roundedRect');
		expect(style()).toContain('--btn-radius: var(--glass-radius-sm)');
		expect(style()).not.toContain('aspect-ratio');
	});

	it('shapes a link too', () => {
		render(ButtonWrapper, { props: { shape: 'roundedRect', href: '/x' } });
		expect(screen.getByRole('link')).toHaveAttribute('data-shape', 'roundedRect');
	});

	it('reads the radius from --btn-radius, a capsule when unset', () => {
		const rules = componentRules(buttonSource);
		expect(declarationsOf(rules, '.button')?.['border-radius']).toBe(
			'var(--btn-radius, var(--glass-radius-full))'
		);
	});
});

describe('Button roles', () => {
	it.each(['cancel', 'destructive', 'confirm'] as const)('marks the %s role', (buttonRole) => {
		render(ButtonWrapper, { props: { buttonRole } });
		expect(button()).toHaveAttribute('data-role', buttonRole);
		expect(button()).toHaveClass('variant-filled');
		// A Button role is not an ARIA role: the element stays a button.
		expect(button()).not.toHaveAttribute('role');
	});

	it('treats primary as confirm', () => {
		render(ButtonWrapper, { props: { buttonRole: 'primary' } });
		expect(button()).toHaveAttribute('data-role', 'confirm');
		expect(button()).toHaveClass('role-confirm');
	});

	it('ignores an unknown role', () => {
		render(ButtonWrapper, { props: { buttonRole: 'close' as 'cancel' } });
		expect(button()).not.toHaveAttribute('data-role');
		expect(button()).not.toHaveClass('role-confirm');
		expect(button()).not.toHaveClass('role-destructive');
	});

	it('turns the accent to danger for destructive, and only for destructive', () => {
		render(ButtonWrapper, { props: { buttonRole: 'destructive', variant: 'tinted' } });
		expect(button()).toHaveClass('role-destructive');
		expect(button()).not.toHaveClass('role-confirm');
		const rule = declarationsOf(componentRules(buttonSource), '.button.role-destructive')!;
		expect(rule['--color-accent']).toBe('var(--color-danger)');
		expect(rule['--color-on-accent']).toBe('var(--color-on-danger, white)');
		expect(rule['--_accent-text']).toContain('var(--color-danger-text,');
	});

	it('sets a confirm label in semibold', () => {
		render(ButtonWrapper, { props: { buttonRole: 'confirm' } });
		expect(button()).toHaveClass('role-confirm');
		expect(declarationsOf(componentRules(buttonSource), '.button.role-confirm')?.['font-weight']).toBe('600');
	});

	it('marks a link role too', () => {
		render(ButtonWrapper, { props: { buttonRole: 'destructive', href: '/x' } });
		expect(screen.getByRole('link')).toHaveAttribute('data-role', 'destructive');
		expect(screen.getByRole('link')).toHaveClass('role-destructive');
	});
});

describe('Button loading', () => {
	it('is busy and blocked but still focusable, keeping its name', () => {
		render(ButtonWrapper, { props: { text: 'Save', loading: true } });
		const b = screen.getByRole('button', { name: 'Save' });
		expect(b).toHaveAttribute('aria-busy', 'true');
		expect(b).toHaveAttribute('aria-disabled', 'true');
		expect(b).not.toBeDisabled();
		b.focus();
		expect(b).toHaveFocus();
		expect(b).toHaveClass('is-loading');
	});

	it('shows a hidden spinner over the transparent label', () => {
		render(ButtonWrapper, { props: { text: 'Save', loading: true } });
		const spinner = button().querySelector('.button-spinner')!;
		expect(spinner).toHaveAttribute('aria-hidden', 'true');
		expect(spinner.querySelector('.progress-spinner')).toBeInTheDocument();
		expect(button().querySelector('.button-label')).toHaveTextContent('Save');
		expect(screen.queryByRole('progressbar')).toBeNull();
	});

	it('does not call onclick', async () => {
		const onclick = vi.fn();
		render(ButtonWrapper, { props: { loading: true, onclick } });
		await fireEvent.click(button());
		expect(onclick).not.toHaveBeenCalled();
	});

	it('does not submit its form', async () => {
		const submit = vi.fn((e: Event) => e.preventDefault());
		const { container } = render(ButtonWrapper, { props: { loading: true, type: 'submit' } });
		const form = document.createElement('form');
		form.addEventListener('submit', submit);
		form.appendChild(container.querySelector('button')!);
		document.body.appendChild(form);
		await fireEvent.click(form.querySelector('button')!);
		expect(submit).not.toHaveBeenCalled();
		form.remove();
	});

	it('calls onclick again once loading ends', async () => {
		const onclick = vi.fn();
		const { rerender } = render(ButtonWrapper, { props: { loading: true, onclick } });
		await rerender({ loading: false, onclick });
		await fireEvent.click(button());
		expect(onclick).toHaveBeenCalledTimes(1);
		expect(button()).not.toHaveAttribute('aria-busy');
	});

	it('speaks the loading label in place of the label', () => {
		render(ButtonWrapper, { props: { text: 'Save', loading: true, loadingLabel: 'Saving' } });
		expect(screen.getByRole('button', { name: 'Saving' })).toBeInTheDocument();
	});

	it('ignores the loading label while not loading', () => {
		render(ButtonWrapper, { props: { text: 'Save', loadingLabel: 'Saving' } });
		expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
	});

	it('leaves aria-disabled to the disabled attribute when both are set', () => {
		render(ButtonWrapper, { props: { loading: true, disabled: true } });
		expect(button()).toBeDisabled();
		expect(button()).not.toHaveAttribute('aria-disabled');
	});

	it('blocks a link while loading, as a disabled one', async () => {
		const onclick = vi.fn();
		render(ButtonWrapper, {
			props: { text: 'Open', href: '/x', target: '_blank', loading: true, loadingLabel: 'Opening', onclick }
		});
		const link = screen.getByRole('link', { name: 'Opening' });
		expect(link).not.toHaveAttribute('href');
		expect(link).not.toHaveAttribute('target');
		expect(link).not.toHaveAttribute('rel');
		expect(link).toHaveAttribute('aria-disabled', 'true');
		expect(link).toHaveAttribute('aria-busy', 'true');
		await fireEvent.click(link);
		expect(onclick).not.toHaveBeenCalled();
	});

	it('keeps a focused link focusable, and focused, when it starts loading', async () => {
		const onclick = vi.fn();
		const { rerender } = render(ButtonWrapper, { props: { text: 'Open', href: '/x', onclick } });
		const link = screen.getByRole('link', { name: 'Open' });
		link.focus();
		expect(link).toHaveFocus();
		await rerender({ text: 'Open', href: '/x', onclick, loading: true });
		expect(link).not.toHaveAttribute('href');
		expect(link).toHaveAttribute('tabindex', '0');
		expect(link).toHaveFocus();
		// Activation (Enter on a link fires click) does nothing while loading.
		await fireEvent.click(link);
		expect(onclick).not.toHaveBeenCalled();
		expect(link).toHaveFocus();
		await rerender({ text: 'Open', href: '/x', onclick, loading: false });
		expect(link).toHaveAttribute('href', '/x');
		expect(link).not.toHaveAttribute('tabindex');
		expect(link).toHaveFocus();
	});

	it('leaves a disabled loading link out of the Tab order', () => {
		render(ButtonWrapper, { props: { href: '/x', loading: true, disabled: true } });
		expect(screen.getByRole('link')).not.toHaveAttribute('tabindex');
	});

	it('keeps the spinner centred above the glass label layer', () => {
		const rules = componentRules(buttonSource);
		const spinner = declarationsOf(rules, '.button.is-loading > .button-spinner')!;
		expect(spinner['position']).toBe('absolute');
		expect(spinner['--progress-spinner-color']).toBe('currentColor');
		expect(declarationsOf(rules, '.button.is-loading > .button-label')?.['opacity']).toBe('0');
		// The ProgressView sets its own colour, which the spinner would otherwise read.
		expect(declarationsOf(rules, '.button.is-loading > .button-spinner > .progress-view')?.['color']).toBe('inherit');
	});

	it('outranks the glass rule that would make the spinner relative', () => {
		const rules = componentRules(buttonSource);
		const sel = (s: string) => rules.find((r) => r.at === null && unscoped(r.selector) === s)!.selector;
		expect(specificity(sel('.button.is-loading > .button-spinner'))).toBeGreaterThan(
			specificity(sel('.button.is-glass > *'))
		);
	});
});
