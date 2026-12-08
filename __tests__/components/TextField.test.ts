/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { tick } from 'svelte';
import { render, screen, fireEvent } from '@testing-library/svelte';
import fc from 'fast-check';
import TextField from '../../src/lib/components/interactive/TextField.svelte';
import TextFieldWrapper from '../wrappers/TextFieldWrapper.svelte';
import source from '../../src/lib/components/interactive/TextField.svelte?raw';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';
import { spokenPlaces } from '../helpers/spokenText';

const FUZZ_SEED = 20261207;

const field = () => screen.getByRole('textbox') as HTMLInputElement;
const bound = () => screen.getByTestId('bound-value').textContent;
const clearButton = () => screen.queryByRole('button', { name: 'Clear' });
const hint = () => document.querySelector('.text-field-hint');

async function type(text: string, input = field()) {
	input.value = text;
	await fireEvent.input(input);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('TextField', () => {
	describe('semantics', () => {
		it('is a native text input named by its visible label', () => {
			render(TextFieldWrapper, { props: { label: 'Email' } });

			expect(field().tagName).toBe('INPUT');
			expect(screen.getByRole('textbox', { name: 'Email' })).toBe(field());
			expect(screen.getByText('Email').tagName).toBe('LABEL');
		});

		it('links the label to the input with for and id', () => {
			const { container } = render(TextFieldWrapper, {});

			const label = container.querySelector('label')!;
			expect(label.htmlFor).toBe(field().id);
			expect(field().id).not.toBe('');
		});

		it('gives two fields different ids', () => {
			render(TextFieldWrapper, { props: { label: 'First' } });
			render(TextFieldWrapper, { props: { label: 'Second' } });

			const [a, b] = screen.getAllByRole('textbox') as HTMLInputElement[];
			expect(a!.id).not.toBe(b!.id);
		});

		it('keeps the label for assistive technology when it is hidden', () => {
			const { container } = render(TextFieldWrapper, { props: { label: 'Code', hidesLabel: true } });

			expect(screen.getByRole('textbox', { name: 'Code' })).toBeInTheDocument();
			expect(container.querySelector('label')).toHaveClass('is-hidden');
		});

		it('shows the label by default', () => {
			const { container } = render(TextFieldWrapper, {});

			expect(container.querySelector('label')).not.toHaveClass('is-hidden');
		});

		it('passes the placeholder through', () => {
			render(TextFieldWrapper, { props: { placeholder: 'Jane Appleseed' } });

			expect(field()).toHaveAttribute('placeholder', 'Jane Appleseed');
			expect(hint()).toBeNull();
		});
	});

	describe('the label is exposed once', () => {
		it('as the visible label, with no placeholder by default', () => {
			const { container } = render(TextFieldWrapper, { props: { label: 'Email' } });

			expect(screen.getByRole('textbox', { name: 'Email', description: '' })).toBe(field());
			expect(spokenPlaces(container, 'Email')).toEqual(['label#text']);
			expect(field()).not.toHaveAttribute('placeholder');
			expect(hint()).toBeNull();
		});

		for (const placeholder of ['Email', ' email ', 'EMAIL']) {
			it(`draws a placeholder that repeats the label ("${placeholder}") without exposing it`, () => {
				const { container } = render(TextFieldWrapper, { props: { label: 'Email', placeholder } });

				expect(spokenPlaces(container, 'Email')).toEqual(['label#text']);
				expect(field()).not.toHaveAttribute('placeholder');
				expect(hint()).toHaveTextContent(placeholder.trim());
				expect(hint()).toHaveAttribute('aria-hidden', 'true');
			});
		}

		it('with the label hidden too', () => {
			const { container } = render(TextFieldWrapper, { props: { label: 'Code', hidesLabel: true, placeholder: 'Code' } });

			expect(spokenPlaces(container, 'Code')).toEqual(['label#text']);
			expect(screen.getByRole('textbox', { name: 'Code', description: '' })).toBe(field());
		});

		it('drops the drawn hint while there is text and brings it back when cleared', async () => {
			render(TextFieldWrapper, { props: { label: 'Email', placeholder: 'Email', clearable: true } });

			await type('a');
			expect(hint()).toBeNull();
			await fireEvent.click(clearButton()!);
			expect(hint()).not.toBeNull();
		});

		it('is not drawn over a value set from outside, and the field shows it', async () => {
			render(TextFieldWrapper, { props: { label: 'Email', placeholder: 'Email' } });
			expect(hint()).not.toBeNull();

			await fireEvent.click(screen.getByTestId('set-outside'));

			expect(field().value).toBe('From outside');
			expect(hint()).toBeNull();
		});

		it('is not drawn over text a number field cannot read, such as a lone minus', async () => {
			render(TextFieldWrapper, { props: { label: 'Amount', placeholder: 'Amount', type: 'number' } });
			const input = screen.getByRole('spinbutton') as HTMLInputElement;
			// jsdom cannot hold bad input, so the browser's report of it is stood in.
			Object.defineProperty(input, 'validity', { configurable: true, get: () => ({ badInput: true }) });
			input.value = '';
			await fireEvent.input(input);
			expect(hint()).toBeNull();

			Object.defineProperty(input, 'validity', { configurable: true, get: () => ({ badInput: false }) });
			await fireEvent.input(input);
			expect(hint()).not.toBeNull();
		});

		it('reads the input again when a value is set from outside, so unreadable text does not keep the hint away', async () => {
			render(TextFieldWrapper, { props: { label: 'Amount', placeholder: 'Amount', type: 'number' } });
			const input = screen.getByRole('spinbutton') as HTMLInputElement;
			let bad = true;
			Object.defineProperty(input, 'validity', { configurable: true, get: () => ({ badInput: bad }) });
			await fireEvent.input(input);
			expect(hint()).toBeNull();

			// The value set from outside replaces the unreadable text.
			bad = false;
			await fireEvent.click(screen.getByTestId('set-outside'));
			expect(hint()).toBeNull();
			await fireEvent.click(screen.getByTestId('clear-outside'));
			expect(input.value).toBe('');
			expect(hint()).not.toBeNull();
		});

		it('draws the hint again after a form reset clears unreadable text', async () => {
			vi.useFakeTimers();
			render(TextFieldWrapper, { props: { label: 'Amount', placeholder: 'Amount', type: 'number' } });
			const input = screen.getByRole('spinbutton') as HTMLInputElement;
			Object.defineProperty(input, 'validity', { configurable: true, get: () => ({ badInput: true }) });
			await fireEvent.input(input);
			expect(hint()).toBeNull();

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);
			expect(hint()).not.toBeNull();
			vi.useRealTimers();
		});

		it('goes in the same task as a form reset to a first value, and stays gone', async () => {
			vi.useFakeTimers();
			render(TextFieldWrapper, { props: { label: 'Email', placeholder: 'Email', initial: 'a@b.c' } });
			await type('');
			expect(hint()).not.toBeNull();

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await tick();
			expect(hint()).toBeNull();
			await vi.advanceTimersByTimeAsync(0);
			expect(bound()).toBe('a@b.c');
			expect(hint()).toBeNull();
			vi.useRealTimers();
		});

		it('is not drawn over a first value', () => {
			render(TextFieldWrapper, { props: { label: 'Email', placeholder: 'Email', initial: 'a@b.c' } });
			expect(hint()).toBeNull();
		});

		it('is a text input by default', () => {
			render(TextFieldWrapper, {});

			expect(field().type).toBe('text');
		});

		it.each(['email', 'url', 'tel'] as const)('renders type %s', (kind) => {
			render(TextFieldWrapper, { props: { type: kind } });

			expect(field().type).toBe(kind);
		});

		it('renders a password field, which has no textbox role', () => {
			const { container } = render(TextFieldWrapper, { props: { type: 'password', label: 'Password' } });

			const input = container.querySelector('input')!;
			expect(input.type).toBe('password');
			expect(screen.getByLabelText('Password')).toBe(input);
		});

		it('renders a number field as a spin button', () => {
			render(TextFieldWrapper, { props: { type: 'number', label: 'Age', initial: '30' } });

			const input = screen.getByRole('spinbutton', { name: 'Age' }) as HTMLInputElement;
			expect(input.type).toBe('number');
			expect(input.value).toBe('30');
		});

		it('passes name, autocomplete and required to the input', () => {
			render(TextFieldWrapper, { props: { name: 'email', autocomplete: 'email', required: true } });

			expect(field()).toHaveAttribute('name', 'email');
			expect(field()).toHaveAttribute('autocomplete', 'email');
			expect(field()).toBeRequired();
		});

		it('leaves name and autocomplete out when not given', () => {
			render(TextFieldWrapper, {});

			expect(field()).not.toHaveAttribute('name');
			expect(field()).not.toHaveAttribute('autocomplete');
			expect(field()).not.toBeRequired();
		});

		it('applies a custom class alongside its own', () => {
			const { container } = render(TextFieldWrapper, { props: { class: 'mine' } });

			const root = container.querySelector('.text-field')!;
			expect(root).toHaveClass('mine');
		});
	});

	describe('help and error text', () => {
		it('describes the input with the help text', () => {
			render(TextFieldWrapper, { props: { help: 'We never share it.' } });

			expect(field()).toHaveAccessibleDescription('We never share it.');
			expect(field()).not.toHaveAttribute('aria-invalid');
		});

		it('marks the input invalid and describes it with the error, before the help', () => {
			render(TextFieldWrapper, { props: { help: 'Your work address.', error: 'Enter an email address.' } });

			expect(field()).toHaveAttribute('aria-invalid', 'true');
			expect(field()).toHaveAccessibleDescription('Enter an email address. Your work address.');
		});

		it('has no description with neither', () => {
			render(TextFieldWrapper, {});

			expect(field()).not.toHaveAttribute('aria-describedby');
		});

		it('treats a blank error as no error', () => {
			render(TextFieldWrapper, { props: { error: '  ' } });

			expect(field()).not.toHaveAttribute('aria-invalid');
			expect(field()).not.toHaveAttribute('aria-describedby');
		});

		it('announces the error from a live region that is there before it', () => {
			const { container } = render(TextFieldWrapper, {});

			const live = container.querySelector('[aria-live="polite"]');
			expect(live).not.toBeNull();
			expect(live!.textContent!.trim()).toBe('');
		});

		it('puts the error in the live region', async () => {
			const { container, rerender } = render(TextFieldWrapper, {});

			await rerender({ error: 'Too short.' });

			expect(container.querySelector('[aria-live="polite"]')!.textContent).toContain('Too short.');
			expect(field()).toHaveAttribute('aria-invalid', 'true');
		});

		it('marks the root invalid for the styles', () => {
			const { container } = render(TextFieldWrapper, { props: { error: 'No.' } });

			expect(container.querySelector('.text-field')).toHaveClass('is-invalid');
		});

		it('hides the error glyph from assistive technology', () => {
			const { container } = render(TextFieldWrapper, { props: { error: 'No.' } });

			expect(container.querySelector('.text-field-error svg')).toHaveAttribute('aria-hidden', 'true');
		});
	});

	describe('value', () => {
		it('starts at the bound value', () => {
			render(TextFieldWrapper, { props: { initial: 'Ada' } });

			expect(field().value).toBe('Ada');
		});

		it('starts empty with no value', () => {
			render(TextField, { props: { label: 'Name' } });

			expect(field().value).toBe('');
		});

		it('writes typed text through the binding', async () => {
			render(TextFieldWrapper, {});

			await type('Grace');

			expect(bound()).toBe('Grace');
		});

		it('follows a value set from outside', async () => {
			render(TextFieldWrapper, {});

			await fireEvent.click(screen.getByTestId('set-outside'));

			expect(field().value).toBe('From outside');
		});

		it('keeps a number field value as text', async () => {
			render(TextFieldWrapper, { props: { type: 'number', label: 'Age' } });

			const input = screen.getByRole('spinbutton') as HTMLInputElement;
			input.value = '42';
			await fireEvent.input(input);

			expect(bound()).toBe('42');
		});

		it('calls oninput on each edit and onchange on commit', async () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(TextFieldWrapper, { props: { oninput, onchange } });

			await type('a');
			await type('ab');
			await fireEvent.change(field());

			expect(oninput.mock.calls).toEqual([['a'], ['ab']]);
			expect(onchange.mock.calls).toEqual([['ab']]);
		});

		it('does not report on render', () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(TextFieldWrapper, { props: { oninput, onchange, initial: 'x' } });

			expect(oninput).not.toHaveBeenCalled();
			expect(onchange).not.toHaveBeenCalled();
		});
	});

	describe('submit', () => {
		it('calls onsubmit with the text on Enter', async () => {
			const onsubmit = vi.fn();
			render(TextFieldWrapper, { props: { onsubmit, initial: 'hello' } });

			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(onsubmit).toHaveBeenCalledWith('hello');
		});

		it('does not submit while an input method is composing', async () => {
			const onsubmit = vi.fn();
			render(TextFieldWrapper, { props: { onsubmit } });

			await fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });

			expect(onsubmit).not.toHaveBeenCalled();
		});

		it('leaves Enter to the form, so implicit submission still works', async () => {
			render(TextFieldWrapper, { props: { onsubmit: vi.fn() } });

			const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
			field().dispatchEvent(event);

			expect(event.defaultPrevented).toBe(false);
		});

		it('ignores other keys', async () => {
			const onsubmit = vi.fn();
			render(TextFieldWrapper, { props: { onsubmit } });

			await fireEvent.keyDown(field(), { key: 'a' });

			expect(onsubmit).not.toHaveBeenCalled();
		});
	});

	describe('clear button', () => {
		it('is not there unless asked for', () => {
			render(TextFieldWrapper, { props: { initial: 'text' } });

			expect(clearButton()).toBeNull();
		});

		it('shows on a clearable field with text, named for assistive technology', () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			expect(clearButton()).toBeInTheDocument();
			expect(clearButton()).toHaveAttribute('type', 'button');
		});

		it('takes its name from clearLabel', () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true, clearLabel: 'Effacer' } });

			expect(screen.getByRole('button', { name: 'Effacer' })).toBeInTheDocument();
		});

		it('is in the Tab order, right after the input', () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			// Explicit, as Safari's default Tab passes over buttons.
			expect(clearButton()).toHaveAttribute('tabindex', '0');
			expect(field().compareDocumentPosition(clearButton()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		});

		it('is removed, not hidden, while the field is empty, so it is never an empty Tab stop', async () => {
			const { container } = render(TextFieldWrapper, { props: { initial: 'a', clearable: true } });

			await type('');

			expect(container.querySelector('.text-field-clear')).toBeNull();
		});

		it('puts focus back in the field when the focused button clears it', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			clearButton()!.focus();
			await fireEvent.click(clearButton()!);

			expect(document.activeElement).toBe(field());
		});

		it('hides on an empty field and appears once there is text', async () => {
			render(TextFieldWrapper, { props: { clearable: true } });

			expect(clearButton()).toBeNull();
			await type('a');
			expect(clearButton()).toBeInTheDocument();
		});

		it('hides on a disabled or read only field', () => {
			render(TextFieldWrapper, { props: { initial: 'a', clearable: true, disabled: true, label: 'One' } });
			render(TextFieldWrapper, { props: { initial: 'a', clearable: true, readonly: true, label: 'Two' } });

			expect(clearButton()).toBeNull();
		});

		it('empties the field, reports it, and puts focus back in the field', async () => {
			const oninput = vi.fn();
			const onclear = vi.fn();
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true, oninput, onclear } });

			await fireEvent.click(clearButton()!);

			expect(bound()).toBe('');
			expect(field().value).toBe('');
			expect(oninput).toHaveBeenCalledWith('');
			expect(onclear).toHaveBeenCalledTimes(1);
			expect(document.activeElement).toBe(field());
			expect(clearButton()).toBeNull();
		});

		it('keeps focus in the field on a mouse press', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
			clearButton()!.dispatchEvent(event);

			expect(event.defaultPrevented).toBe(true);
		});

		it('clears on Escape when clearable, and keeps Escape from the page', async () => {
			const onclear = vi.fn();
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true, onclear } });

			const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			field().dispatchEvent(event);
			await tick();

			expect(bound()).toBe('');
			expect(onclear).toHaveBeenCalledTimes(1);
			expect(event.defaultPrevented).toBe(true);
		});

		it('leaves Escape alone when not clearable', async () => {
			render(TextFieldWrapper, { props: { initial: 'text' } });

			const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			field().dispatchEvent(event);

			expect(bound()).toBe('text');
			expect(event.defaultPrevented).toBe(false);
		});

		it('does not clear a read only field on Escape', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true, readonly: true } });

			await fireEvent.keyDown(field(), { key: 'Escape' });

			expect(bound()).toBe('text');
		});

		it('works without handlers', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			await fireEvent.click(clearButton()!);
			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(bound()).toBe('');
		});
	});

	describe('disabled and read only', () => {
		it('disables the input and marks the root', () => {
			const { container } = render(TextFieldWrapper, { props: { disabled: true } });

			expect(field()).toBeDisabled();
			expect(container.querySelector('.text-field')).toHaveClass('is-disabled');
		});

		it('never reports a value from a disabled field, even from a scripted event', async () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(TextFieldWrapper, { props: { disabled: true, initial: 'kept', oninput, onchange } });

			await type('changed');
			await fireEvent.change(field());

			expect(bound()).toBe('kept');
			expect(field().value).toBe('kept');
			expect(oninput).not.toHaveBeenCalled();
			expect(onchange).not.toHaveBeenCalled();
		});

		it('does not submit from a disabled field', async () => {
			const onsubmit = vi.fn();
			render(TextFieldWrapper, { props: { disabled: true, onsubmit } });

			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(onsubmit).not.toHaveBeenCalled();
		});

		it('makes the input read only', () => {
			render(TextFieldWrapper, { props: { readonly: true } });

			expect(field()).toHaveAttribute('readonly');
		});
	});

	describe('developer misuse', () => {
		it('warns about an empty label', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(TextField, { props: { label: '' } });

			expect(warn).toHaveBeenCalledWith('[glasslikeui] TextField: the label is empty, so the control has no accessible name.');
		});

		it('does not warn with a label', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(TextField, { props: { label: 'Name' } });

			expect(warn).not.toHaveBeenCalled();
		});
	});

	describe(`fuzz (seed ${FUZZ_SEED})`, () => {
		it('writes any typed text through the binding unchanged', async () => {
			await fc.assert(
				fc.asyncProperty(fc.string({ maxLength: 40 }), async (text) => {
					const { unmount } = render(TextFieldWrapper, {});
					const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
					input.value = text;
					await fireEvent.input(input);
					const ok = screen.getByTestId('bound-value').textContent === input.value;
					unmount();
					return ok;
				}),
				{ seed: FUZZ_SEED, numRuns: 30 }
			);
		});
	});

	describe('forms', () => {
		it('goes back to its first value on form reset, in the DOM, the binding and the clear button', async () => {
			vi.useFakeTimers();
			render(TextFieldWrapper, { props: { initial: 'Initial', clearable: true } });
			await type('');
			expect(clearButton()).toBeNull();

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(field().value).toBe('Initial');
			expect(bound()).toBe('Initial');
			expect(clearButton()).toBeInTheDocument();
			vi.useRealTimers();
		});

		it('gives the input its first value as the default, so the native reset agrees', () => {
			render(TextFieldWrapper, { props: { initial: 'Initial' } });

			expect(field().defaultValue).toBe('Initial');
		});

		it('keeps the edit when the reset is cancelled', async () => {
			vi.useFakeTimers();
			render(TextFieldWrapper, { props: { initial: 'Initial' } });
			const form = screen.getByTestId('form') as HTMLFormElement;
			form.addEventListener('reset', (event) => event.preventDefault());
			await type('Edited');

			form.reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(bound()).toBe('Edited');
			vi.useRealTimers();
		});

		it('tells the form about a clear with a native input event', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });
			const seen: string[] = [];
			screen.getByTestId('form').addEventListener('input', (event) => seen.push((event.target as HTMLInputElement).value));

			await fireEvent.click(clearButton()!);
			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(seen).toEqual(['']);
		});

		it('sends the text under its name', () => {
			render(TextFieldWrapper, { props: { initial: 'Ada', name: 'who' } });

			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([['who', 'Ada']]);
		});
	});

	describe('Escape on the clear button', () => {
		it('clears, keeps the key from a sheet around it, and puts focus back in the field', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });
			const button = clearButton()!;
			button.focus();

			const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			const outer = vi.fn();
			screen.getByTestId('form').addEventListener('keydown', outer);
			button.dispatchEvent(event);
			await tick();

			expect(bound()).toBe('');
			expect(event.defaultPrevented).toBe(true);
			expect(outer).not.toHaveBeenCalled();
			expect(document.activeElement).toBe(field());
		});

		it('leaves other keys on the button alone', async () => {
			render(TextFieldWrapper, { props: { initial: 'text', clearable: true } });

			const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
			clearButton()!.dispatchEvent(event);

			expect(event.defaultPrevented).toBe(false);
			expect(bound()).toBe('text');
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('sets the drawn hint where the input sets its text, in the placeholder colour', () => {
			const input = declarationsOf(rules, '.text-field-input')!;
			const drawn = declarationsOf(rules, '.text-field-hint')!;
			expect(declarationsOf(rules, '.text-field-entry')!['position']).toBe('relative');
			expect(drawn['position']).toBe('absolute');
			expect(drawn['inset']).toBe('0');
			expect(drawn['padding']).toBe(input['padding']);
			expect(drawn['font-size']).toBe(input['font-size']);
			expect(drawn['color']).toBe(declarationsOf(rules, '.text-field-input::placeholder')!['color']);
			expect(drawn['pointer-events']).toBe('none');
			expect(declarationsOf(rules, '.text-field-hint-text')!['text-overflow']).toBe('clip');
			expect(declarationsOf(rules, '.text-field-input:autofill + .text-field-hint')!['display']).toBe('none');
			expect(declarationsOf(rules, '.text-field-hint', '@media (forced-colors: active)')!['color']).toBe('GrayText');
		});

		it('rings the clear button itself, inside its 44px target, with no specificity', () => {
			const selector = ':where(.text-field-clear:focus-visible)';
			const ring = declarationsOf(rules, selector)!;
			expect(ring['outline']).toBe('var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))');
			expect(ring['outline-offset']).toBe('calc(-1 * var(--glass-focus-ring-width, 2px))');
			expect(ring['box-shadow']).toContain('--glass-focus-ring-halo-color');
			expect(specificity(selector)).toBe(0);
			expect(declarationsOf(rules, '.text-field-clear')!['border-radius']).toBe('var(--glass-radius-full)');
		});

		it('rings the box only for the input, so the clear button does not get two rings', () => {
			expect(declarationsOf(rules, ':where(.text-field-box:focus-within)')).toBeUndefined();
		});

		it('never takes the live region out of the accessibility tree while it is empty', () => {
			for (const rule of rules) {
				if (/text-field-message/.test(rule.selector)) expect(rule.declarations['display'], rule.selector).toBeUndefined();
			}
			expect(declarationsOf(rules, '.text-field-message:empty')!['margin-top']).toBe('-6px');
		});

		it('gives the field a touch target of at least 44px', () => {
			expect(declarationsOf(rules, '.text-field-box')!['min-height']).toBe('44px');
			const clear = declarationsOf(rules, '.text-field-clear')!;
			expect(clear['width']).toBe('44px');
			expect(clear['height']).toBe('44px');
		});

		it('follows the glass tone, else the theme text', () => {
			expect(declarationsOf(rules, '.text-field')!['color']).toBe('var(--glass-fg, var(--color-text))');
		});

		it('fills with the token, the wash on toned glass, else the theme fill', () => {
			expect(declarationsOf(rules, '.text-field-box')!['background']).toBe(
				'var(--glass-field-fill, var(--glass-fg-wash, var(--_fill)))'
			);
		});

		it('reads secondary text from the glass tone, then the page', () => {
			const secondary = 'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)))';
			expect(declarationsOf(rules, '.text-field-help')!['color']).toBe(secondary);
			expect(declarationsOf(rules, '.text-field-input::placeholder')!['color']).toBe(secondary);
			expect(declarationsOf(rules, '.text-field-input::placeholder')!['opacity']).toBe('1');
		});

		it('draws the error in the danger text colour, or the glass tone on glass', () => {
			expect(declarationsOf(rules, '.text-field-error')!['color']).toBe(
				'var(--glass-fg, var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-danger-text-strength, 30%), var(--glass-text-toward, white))))'
			);
		});

		it('outlines an invalid field in the danger colour', () => {
			expect(declarationsOf(rules, '.text-field.is-invalid .text-field-box')!['border-color']).toBe('var(--color-danger)');
		});

		it('darkens the edge under more contrast, from the query or the attribute', () => {
			const edge = 'color-mix(in srgb, currentColor 60%, transparent)';
			expect(declarationsOf(rules, '.text-field', '@media (prefers-contrast: more)')!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, ":where(:root[data-contrast='more']) .text-field")!['--_edge']).toBe(edge);
		});

		it('draws an edge in system colours under forced colours', () => {
			expect(declarationsOf(rules, '.text-field-box', '@media (forced-colors: active)')!['border']).toBe('1px solid CanvasText');
		});

		it('draws the shared focus ring around the box while the input has focus, with no specificity', () => {
			const selector = ':where(.text-field-box:has(.text-field-input:focus-visible))';
			const ring = declarationsOf(rules, selector)!;
			expect(ring['outline']).toBe(
				'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))'
			);
			expect(ring['outline-offset']).toBe('var(--glass-focus-ring-offset, 2px)');
			expect(specificity(selector)).toBe(0);
		});

		it('moves the ring inside when a container would clip it', () => {
			expect(declarationsOf(rules, ":where(.text-field-box[data-focus-ring='inset']:has(.text-field-input:focus-visible))")!['outline-color']).toBe(
				'var(--glass-focus-ring-color, currentColor)'
			);
			const offset = ".text-field-box[data-focus-ring='inset']:where(:has(.text-field-input:focus-visible))";
			expect(declarationsOf(rules, offset)!['outline-offset']).toBe('calc(-2 * var(--glass-focus-ring-width, 2px))');
			expect(specificity(offset)).toBe(200);
		});

		it('takes the input out of the ring, which the box draws', () => {
			expect(declarationsOf(rules, '.text-field-input')!['outline']).toBe('none');
		});

		it('animates nothing outside the reduced motion aware tokens', () => {
			for (const rule of rules) {
				const transition = rule.declarations['transition'];
				if (transition) expect(transition).toMatch(/var\(--transition(-fast|-spring)?\)/);
			}
		});

		it('hides the label visually only', () => {
			const hidden = declarationsOf(rules, '.text-field-label.is-hidden')!;
			expect(hidden['position']).toBe('absolute');
			expect(hidden['clip-path']).toBe('inset(50%)');
			expect(hidden['display']).toBeUndefined();
		});
	});
});
