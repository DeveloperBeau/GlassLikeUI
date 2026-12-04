/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import ToolbarWrapper from '../wrappers/ToolbarWrapper.svelte';
import toolbarSource from '../../src/lib/components/toolbar/Toolbar.svelte?raw';
import groupSource from '../../src/lib/components/toolbar/ToolbarItemGroup.svelte?raw';
import spacerSource from '../../src/lib/components/toolbar/ToolbarSpacer.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('Toolbar', () => {
	describe('semantics', () => {
		it('is a toolbar named by its label', () => {
			render(ToolbarWrapper, { props: { label: 'Formatting' } });

			expect(screen.getByRole('toolbar', { name: 'Formatting' })).toBeInTheDocument();
		});

		it('states a horizontal orientation by default', () => {
			render(ToolbarWrapper, {});

			expect(screen.getByRole('toolbar')).toHaveAttribute('aria-orientation', 'horizontal');
			expect(screen.getByRole('toolbar')).not.toHaveClass('is-vertical');
		});

		it('states a vertical orientation when asked', () => {
			render(ToolbarWrapper, { props: { orientation: 'vertical' } });

			expect(screen.getByRole('toolbar')).toHaveAttribute('aria-orientation', 'vertical');
			expect(screen.getByRole('toolbar')).toHaveClass('is-vertical');
		});

		it('applies a custom class alongside its own', () => {
			render(ToolbarWrapper, { props: { class: 'mine' } });

			expect(screen.getByRole('toolbar')).toHaveClass('toolbar');
			expect(screen.getByRole('toolbar')).toHaveClass('mine');
		});

		it('announces a labelled item group as a group', () => {
			render(ToolbarWrapper, { props: { groupLabel: 'History' } });

			const group = screen.getByRole('group', { name: 'History' });
			expect(group).toContainElement(button('Undo'));
			expect(group).toContainElement(button('Redo'));
		});

		it('leaves an unlabelled item group out of the accessibility tree', () => {
			render(ToolbarWrapper, {});

			expect(screen.queryByRole('group')).toBeNull();
		});

		it('treats an empty group label as none', () => {
			render(ToolbarWrapper, { props: { groupLabel: '' } });

			expect(screen.queryByRole('group')).toBeNull();
			expect(document.querySelector('.toolbar-group[aria-label]')).toBeNull();
		});

		it('draws each item group as one glass capsule', () => {
			const { container } = render(ToolbarWrapper, {});

			const capsules = container.querySelectorAll('.toolbar-group .glass-surface');
			expect(capsules).toHaveLength(3);
			capsules.forEach((capsule) => expect(capsule).toHaveAttribute('data-glass-shape', 'capsule'));
			expect(capsules[2]).toHaveClass('clear');
		});

		it('hides the spacers from assistive technology', () => {
			const { container } = render(ToolbarWrapper, {});

			const spacers = container.querySelectorAll('.toolbar-spacer');
			expect(spacers).toHaveLength(2);
			spacers.forEach((spacer) => expect(spacer).toHaveAttribute('aria-hidden', 'true'));
		});

		it('makes a spacer flexible unless it is asked to be fixed', () => {
			const { container } = render(ToolbarWrapper, {});

			const [fixed, flexible] = container.querySelectorAll('.toolbar-spacer');
			expect(fixed).toHaveClass('is-fixed');
			expect(fixed).not.toHaveClass('is-flexible');
			expect(flexible).toHaveClass('is-flexible');
			expect(flexible).not.toHaveClass('is-fixed');
		});
	});

	describe('keyboard', () => {
		it('is one tab stop, on the first control', () => {
			render(ToolbarWrapper, {});

			expect(['Undo', 'Redo', 'Share', 'Done'].map((name) => button(name).tabIndex)).toEqual([0, -1, -1, -1]);
			expect(button('Outside').tabIndex).toBe(0);
		});

		it('moves across groups with the arrow keys', async () => {
			render(ToolbarWrapper, {});
			button('Undo').focus();

			await fireEvent.keyDown(button('Undo'), { key: 'ArrowRight' });
			await fireEvent.keyDown(button('Redo'), { key: 'ArrowRight' });

			expect(button('Share')).toHaveFocus();
			expect(button('Share').tabIndex).toBe(0);
			expect(button('Undo').tabIndex).toBe(-1);
		});

		it('jumps to the last control with End and back with Home', async () => {
			render(ToolbarWrapper, {});
			button('Undo').focus();

			await fireEvent.keyDown(button('Undo'), { key: 'End' });
			expect(button('Done')).toHaveFocus();

			await fireEvent.keyDown(button('Done'), { key: 'Home' });
			expect(button('Undo')).toHaveFocus();
		});

		it('skips a disabled control', async () => {
			render(ToolbarWrapper, { props: { disableShare: true } });
			button('Redo').focus();

			await fireEvent.keyDown(button('Redo'), { key: 'ArrowRight' });

			expect(button('Done')).toHaveFocus();
		});

		it('uses Up and Down when vertical', async () => {
			render(ToolbarWrapper, { props: { orientation: 'vertical' } });
			button('Undo').focus();

			await fireEvent.keyDown(button('Undo'), { key: 'ArrowRight' });
			expect(button('Undo')).toHaveFocus();

			await fireEvent.keyDown(button('Undo'), { key: 'ArrowDown' });
			expect(button('Redo')).toHaveFocus();
		});

		it('follows a change of orientation', async () => {
			const { rerender } = render(ToolbarWrapper, {});
			await rerender({ orientation: 'vertical' });
			await tick();
			button('Undo').focus();

			await fireEvent.keyDown(button('Undo'), { key: 'ArrowDown' });

			expect(button('Redo')).toHaveFocus();
		});

		it('leaves the arrow keys to a text field in the toolbar', async () => {
			render(ToolbarWrapper, { props: { withField: true } });
			const field = screen.getByRole('textbox', { name: 'Search' });
			field.focus();

			await fireEvent.keyDown(field, { key: 'ArrowLeft' });

			expect(field).toHaveFocus();
		});
	});

	describe('styles', () => {
		it('lays a vertical toolbar out in a column', () => {
			const rules = componentRules(toolbarSource);
			expect(declarationsOf(rules, '.toolbar')!['flex-direction']).toBe('row');
			expect(declarationsOf(rules, '.toolbar.is-vertical')!['flex-direction']).toBe('column');
		});

		it('gives the toolbar itself no fill, so only the groups are glass', () => {
			const rules = componentRules(toolbarSource);
			expect(declarationsOf(rules, '.toolbar')!['background']).toBeUndefined();
		});

		it('stacks the controls of a group in a vertical toolbar', () => {
			const rules = componentRules(groupSource);
			expect(declarationsOf(rules, '.toolbar-group-items')!['flex-direction']).toBe('row');
			expect(declarationsOf(rules, '.toolbar.is-vertical .toolbar-group-items')!['flex-direction']).toBe('column');
		});

		it('lets a flexible spacer grow and holds a fixed one at its size', () => {
			const rules = componentRules(spacerSource);
			expect(declarationsOf(rules, '.toolbar-spacer.is-flexible')!['flex']).toBe('1 1 auto');
			expect(declarationsOf(rules, '.toolbar-spacer.is-fixed')!['flex']).toBe(
				'0 0 var(--toolbar-spacer-fixed, var(--spacing-xs))'
			);
		});
	});
});
