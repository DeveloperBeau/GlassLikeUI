import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import AlertWrapper from '../wrappers/AlertWrapper.svelte';

afterEach(() => vi.restoreAllMocks());

const state = () => document.getElementById('state')!.textContent;
const opener = () => document.getElementById('opener') as HTMLButtonElement;

async function openWith(props: Record<string, unknown>) {
	const result = render(AlertWrapper, { props });
	opener().focus();
	await fireEvent.click(opener());
	await tick();
	return result;
}

describe('Alert', () => {
	describe('semantics', () => {
		it('renders nothing while closed', () => {
			render(AlertWrapper);
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('is a modal alertdialog named by its title and described by its message', async () => {
			await openWith({ message: 'This cannot be undone.' });
			const dialog = screen.getByRole('alertdialog', { name: 'Delete photo?' });
			expect(dialog).toHaveAttribute('aria-modal', 'true');
			expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
			expect(screen.getByRole('heading', { level: 2, name: 'Delete photo?' })).toBeInTheDocument();
		});

		it('has no description without a message', async () => {
			await openWith({});
			expect(screen.getByRole('alertdialog')).not.toHaveAttribute('aria-describedby');
		});

		it('shows a single OK button when given no actions, or an empty list', async () => {
			await openWith({});
			expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Open', 'OK']);
		});

		it('falls back to OK for an empty list too', async () => {
			await openWith({ actions: [] });
			expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument();
		});

		it('makes the page behind inert while open', async () => {
			await openWith({});
			expect(document.getElementById('behind')).toHaveAttribute('inert');
		});
	});

	describe('layout', () => {
		it('puts two buttons in a row with cancel leading', async () => {
			await openWith({ actions: [{ label: 'Delete', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }] });
			const row = document.querySelector('.glass-alert-actions')!;
			expect(row).toHaveAttribute('data-axis', 'horizontal');
			expect([...row.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual(['Cancel', 'Delete']);
		});

		it('stacks three buttons with cancel last', async () => {
			await openWith({
				actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Save' }, { label: 'Discard', role: 'destructive' }]
			});
			const row = document.querySelector('.glass-alert-actions')!;
			expect(row).toHaveAttribute('data-axis', 'vertical');
			expect([...row.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual(['Save', 'Discard', 'Cancel']);
		});

		it('marks destructive, cancel, preferred and disabled buttons', async () => {
			await openWith({
				actions: [
					{ label: 'Cancel', role: 'cancel' },
					{ label: 'Delete', role: 'destructive', preferred: true },
					{ label: 'Later', disabled: true }
				]
			});
			expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('destructive', 'preferred');
			expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('cancel');
			expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
		});
	});

	describe('choosing', () => {
		it('runs the action, closes, calls onClose, and returns focus to the opener', async () => {
			const onclick = vi.fn();
			const onClose = vi.fn();
			await openWith({ actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive', onclick }], onClose });
			await fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
			await tick();
			expect(onclick).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alertdialog')).toBeNull();
			expect(state()).toBe('closed:');
			expect(document.activeElement).toBe(opener());
			expect(document.getElementById('behind')).not.toHaveAttribute('inert');
		});

		it('does not run or close for a disabled action', async () => {
			const onclick = vi.fn();
			await openWith({ actions: [{ label: 'Go', disabled: true, onclick }, { label: 'Cancel', role: 'cancel' }] });
			const go = screen.getByRole('button', { name: 'Go' });
			go.removeAttribute('disabled');
			await fireEvent.click(go);
			expect(onclick).not.toHaveBeenCalled();
			expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		});
	});

	describe('keyboard', () => {
		it('focuses the cancel button first, the least destructive choice', async () => {
			await openWith({ actions: [{ label: 'Delete', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }] });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('runs the cancel action on Escape', async () => {
			const cancel = vi.fn();
			const del = vi.fn();
			await openWith({ actions: [{ label: 'Delete', role: 'destructive', onclick: del }, { label: 'Cancel', role: 'cancel', onclick: cancel }] });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			await tick();
			expect(cancel).toHaveBeenCalledTimes(1);
			expect(del).not.toHaveBeenCalled();
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('acknowledges a one button alert on Escape', async () => {
			const onClose = vi.fn();
			await openWith({ onClose });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it('stays open on Escape when a choice is needed', async () => {
			await openWith({ actions: [{ label: 'Keep' }, { label: 'Delete', role: 'destructive' }] });
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		});

		it('keeps Tab inside the alert', async () => {
			await openWith({ actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'OK' }] });
			const ok = screen.getByRole('button', { name: 'OK' });
			ok.focus();
			await fireEvent.keyDown(ok, { key: 'Tab' });
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
		});

		it('ignores a click on the backdrop, since an alert needs a choice', async () => {
			await openWith({ actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'OK' }] });
			await fireEvent.click(document.querySelector('.glass-alert-backdrop')!);
			expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		});
	});

	describe('text field', () => {
		const field = { label: 'Name', placeholder: 'New album' };

		it('focuses the field first and binds its value', async () => {
			await openWith({ textField: field, actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Save', preferred: true }] });
			const input = screen.getByRole('textbox', { name: 'Name' });
			expect(document.activeElement).toBe(input);
			expect(input).toHaveAttribute('placeholder', 'New album');
			expect(input).toHaveAttribute('type', 'text');
			await fireEvent.input(input, { target: { value: 'Trips' } });
			expect(state()).toBe('open:Trips');
		});

		it('takes the given input type', async () => {
			await openWith({ textField: { label: 'Password', type: 'password' } });
			expect(document.querySelector('.glass-alert-field')).toHaveAttribute('type', 'password');
		});

		it('runs the preferred action on Return', async () => {
			const save = vi.fn();
			await openWith({ textField: field, actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Save', preferred: true, onclick: save }] });
			await fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
			expect(save).toHaveBeenCalledTimes(1);
			expect(screen.queryByRole('alertdialog')).toBeNull();
		});

		it('does nothing on Return with no preferred action, or while composing', async () => {
			await openWith({ textField: field, actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Save' }] });
			const input = screen.getByRole('textbox');
			const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
			input.dispatchEvent(event);
			expect(event.defaultPrevented).toBe(false);
			await fireEvent.keyDown(input, { key: 'a' });
			expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		});

		it('ignores Return during IME composition', async () => {
			const save = vi.fn();
			await openWith({ textField: field, actions: [{ label: 'Save', preferred: true, onclick: save }] });
			await fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', isComposing: true });
			expect(save).not.toHaveBeenCalled();
		});
	});

	describe('developer misuse', () => {
		it('warns about two cancel actions but still renders', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			await openWith({ actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Close', role: 'cancel' }] });
			expect(warn).toHaveBeenCalledWith(expect.stringContaining('[glasslikeui] Alert: more than one action'));
			expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		});
	});
});

describe('Alert closed by the browser', () => {
	it('closes with no action run when it has no Escape action, as the dialog is already gone', async () => {
		const first = vi.fn();
		const second = vi.fn();
		const onClose = vi.fn();
		await openWith({ actions: [{ label: 'Keep', onclick: first }, { label: 'Move', onclick: second }], onClose });
		document.querySelector('.glass-alert-backdrop')!.dispatchEvent(new Event('close'));
		await tick();
		expect(screen.queryByRole('alertdialog')).toBeNull();
		expect(first).not.toHaveBeenCalled();
		expect(second).not.toHaveBeenCalled();
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});
