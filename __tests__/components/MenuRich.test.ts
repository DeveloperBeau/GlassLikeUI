import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import MenuRichWrapper from '../wrappers/MenuRichWrapper.svelte';
import MenuWrapper from '../wrappers/MenuWrapper.svelte';

async function open(props = {}) {
	const onpick = vi.fn();
	const r = render(MenuRichWrapper, { onpick, ...props });
	await fireEvent.click(screen.getByRole('button', { name: 'Options' }));
	await tick();
	return { ...r, onpick };
}

const focused = () => document.activeElement as HTMLElement;

describe('Menu sections, submenus, checkable and disabled items', () => {
	afterEach(() => {
		document.documentElement.removeAttribute('data-reduced-motion');
	});

	describe('sections', () => {
		it('renders each section as a named group, with a visual title', async () => {
			await open();
			const group = screen.getByRole('group', { name: 'Edit' });
			expect(within(group).getAllByRole('menuitem')).toHaveLength(2);
			expect(group.querySelector('.menu-section-title')).toHaveTextContent('Edit');
			expect(group.querySelector('.menu-section-title')).toHaveAttribute('aria-hidden', 'true');
		});

		it('leaves an untitled section unnamed, with no title row', async () => {
			await open();
			const groups = screen.getAllByRole('group');
			expect(groups[1]).not.toHaveAttribute('aria-label');
			expect(groups[1]!.querySelector('.menu-section-title')).toBeNull();
		});

		it('marks the layout size, large by default', async () => {
			await open();
			expect(screen.getByRole('group', { name: 'Edit' })).toHaveAttribute('data-size', 'large');
		});

		it.each(['small', 'medium'] as const)('lays the section out at %s', async (size) => {
			await open({ size });
			const group = screen.getByRole('group', { name: 'Edit' });
			expect(group).toHaveAttribute('data-size', size);
			expect(group).toHaveClass(`size-${size}`);
		});

		it('falls back to large for an unknown size', async () => {
			await open({ size: 'huge' });
			expect(screen.getByRole('group', { name: 'Edit' })).toHaveAttribute('data-size', 'large');
		});

		it('keeps the title as the accessible name in the small layout', async () => {
			await open({ size: 'small' });
			expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument();
		});
	});

	describe('checkable items', () => {
		it('renders a checked item as a menuitemcheckbox with aria-checked', async () => {
			await open();
			const item = screen.getByRole('menuitemcheckbox', { name: 'Show grid' });
			expect(item).toHaveAttribute('aria-checked', 'true');
			expect(item.querySelector('.menu-item-check svg')).not.toBeNull();
		});

		it('calls onclick and closes the menu', async () => {
			const { onpick } = await open();
			await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Show grid' }));
			expect(onpick).toHaveBeenCalledWith('grid');
			expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		});

		it('shows the new state when reopened', async () => {
			await open();
			await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Show grid' }));
			await fireEvent.click(screen.getByRole('button', { name: 'Options' }));
			const item = screen.getByRole('menuitemcheckbox', { name: 'Show grid' });
			expect(item).toHaveAttribute('aria-checked', 'false');
			expect(item.querySelector('.menu-item-check svg')).toBeNull();
		});

		it('leaves a plain item a menuitem with no aria-checked', async () => {
			await open();
			expect(screen.getByRole('menuitem', { name: 'Copy' })).not.toHaveAttribute('aria-checked');
		});
	});

	describe('disabled items', () => {
		it('marks a disabled item aria-disabled and keeps it focusable by the arrows', async () => {
			await open();
			const del = screen.getByRole('menuitem', { name: 'Delete' });
			expect(del).toHaveAttribute('aria-disabled', 'true');
			await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
			expect(focused()).toBe(del);
		});

		it('does not run its action or close the menu', async () => {
			const { onpick } = await open();
			await fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
			expect(onpick).not.toHaveBeenCalled();
			expect(screen.getByRole('menu')).toBeInTheDocument();
		});

		it('drops the href of a disabled link item', async () => {
			await open();
			const help = screen.getByRole('menuitem', { name: 'Help' });
			expect(help.tagName).toBe('BUTTON');
			expect(help).not.toHaveAttribute('href');
			expect(help).toHaveAttribute('aria-disabled', 'true');
		});
	});

	describe('submenus', () => {
		const trigger = () => screen.getByRole('menuitem', { name: 'Sort by' });

		it('renders a collapsed submenu item', async () => {
			await open();
			expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
			expect(trigger()).toHaveAttribute('aria-expanded', 'false');
			expect(trigger()).not.toHaveAttribute('aria-controls');
			expect(screen.getAllByRole('menu')).toHaveLength(1);
		});

		it('opens in place on click, keeping the menu open', async () => {
			await open();
			await fireEvent.click(trigger());
			await tick();
			expect(trigger()).toHaveAttribute('aria-expanded', 'true');
			const sub = screen.getByRole('menu', { name: 'Sort by' });
			expect(trigger()).toHaveAttribute('aria-controls', sub.id);
			expect(focused()).toBe(within(sub).getByRole('menuitemcheckbox', { name: 'Name' }));
		});

		it('opens on ArrowRight and closes on ArrowLeft, returning focus', async () => {
			await open();
			trigger().focus();
			await fireEvent.keyDown(trigger(), { key: 'ArrowRight' });
			await tick();
			expect(focused()).toHaveAccessibleName('Name');
			await fireEvent.keyDown(focused(), { key: 'ArrowLeft' });
			await tick();
			expect(screen.queryByRole('menu', { name: 'Sort by' })).not.toBeInTheDocument();
			expect(focused()).toBe(trigger());
			expect(screen.getByRole('menu')).toBeInTheDocument();
		});

		it('opens on ArrowLeft under right to left text', async () => {
			await open();
			trigger().closest('.glass-menu')!.setAttribute('dir', 'rtl');
			trigger().style.direction = 'rtl';
			trigger().focus();
			await fireEvent.keyDown(trigger(), { key: 'ArrowRight' });
			expect(screen.queryByRole('menu', { name: 'Sort by' })).not.toBeInTheDocument();
			await fireEvent.keyDown(trigger(), { key: 'ArrowLeft' });
			await tick();
			expect(screen.getByRole('menu', { name: 'Sort by' })).toBeInTheDocument();
		});

		it('Escape in the submenu closes only the submenu', async () => {
			await open();
			await fireEvent.click(trigger());
			await tick();
			await fireEvent.keyDown(focused(), { key: 'Escape' });
			await tick();
			expect(screen.queryByRole('menu', { name: 'Sort by' })).not.toBeInTheDocument();
			expect(screen.getByRole('menu')).toBeInTheDocument();
			expect(focused()).toBe(trigger());
		});

		it('arrow keys cycle within the submenu only', async () => {
			await open();
			await fireEvent.click(trigger());
			await tick();
			await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
			expect(focused()).toHaveAccessibleName('Date');
			await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
			expect(focused()).toHaveAccessibleName('Name');
			await fireEvent.keyDown(focused(), { key: 'End' });
			expect(focused()).toHaveAccessibleName('Date');
		});

		it('arrow keys in the menu skip the items of an open submenu', async () => {
			await open();
			await fireEvent.click(trigger());
			await tick();
			trigger().focus();
			await fireEvent.keyDown(trigger(), { key: 'ArrowDown' });
			expect(focused()).toHaveAccessibleName('Help');
		});

		it('choosing a submenu item runs it and closes the whole menu', async () => {
			const { onpick } = await open();
			await fireEvent.click(trigger());
			await tick();
			await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Date' }));
			expect(onpick).toHaveBeenCalledWith('date');
			expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		});

		it('a second click collapses the submenu', async () => {
			await open();
			await fireEvent.click(trigger());
			await tick();
			await fireEvent.click(trigger());
			await tick();
			expect(trigger()).toHaveAttribute('aria-expanded', 'false');
		});

		it('ignores keys that neither open nor move', async () => {
			await open();
			trigger().focus();
			const ev = new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true });
			trigger().dispatchEvent(ev);
			expect(ev.defaultPrevented).toBe(false);
			expect(trigger()).toHaveAttribute('aria-expanded', 'false');
		});
	});

	describe('keyboard over sections', () => {
		it('moves through items across sections, wrapping', async () => {
			await open();
			expect(focused()).toHaveAccessibleName('Copy');
			await fireEvent.keyDown(focused(), { key: 'End' });
			expect(focused()).toHaveAccessibleName('Help');
			await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
			expect(focused()).toHaveAccessibleName('Copy');
			await fireEvent.keyDown(focused(), { key: 'ArrowUp' });
			expect(focused()).toHaveAccessibleName('Help');
		});

		it('leaves unhandled keys alone', async () => {
			await open();
			const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
			focused().dispatchEvent(ev);
			expect(ev.defaultPrevented).toBe(false);
		});
	});

	describe('grow from the trigger (morph)', () => {
		it('does not animate in script by default', async () => {
			const animate = vi.fn();
			const original = HTMLElement.prototype.animate;
			HTMLElement.prototype.animate = animate as unknown as typeof original;
			try {
				render(MenuWrapper);
				await fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
				await tick();
				expect(animate).not.toHaveBeenCalled();
				expect(screen.getByRole('menu')).not.toHaveClass('morph');
			} finally {
				HTMLElement.prototype.animate = original;
			}
		});

		it('grows the panel from the trigger box when morph is set', async () => {
			const animate = vi.fn(() => ({}) as Animation);
			const original = HTMLElement.prototype.animate;
			HTMLElement.prototype.animate = animate as unknown as typeof original;
			try {
				await open({ morph: true });
				expect(screen.getByRole('menu')).toHaveClass('morph');
				expect(animate).toHaveBeenCalledTimes(1);
				const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
				expect(frames[0]!.transform).toMatch(/^translate\(.*\) scale\(/);
				expect(frames[2]!.transform).toBe('none');
			} finally {
				HTMLElement.prototype.animate = original;
			}
		});

		it('only fades under reduced motion', async () => {
			document.documentElement.setAttribute('data-reduced-motion', 'true');
			const animate = vi.fn(() => ({}) as Animation);
			const original = HTMLElement.prototype.animate;
			HTMLElement.prototype.animate = animate as unknown as typeof original;
			try {
				await open({ morph: true });
				expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
			} finally {
				HTMLElement.prototype.animate = original;
			}
		});
	});
});
