/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import fc from 'fast-check';
import { compile } from 'svelte/compiler';
import Picker from '../../src/lib/components/interactive/Picker.svelte';
import PickerWrapper from '../wrappers/PickerWrapper.svelte';
import source from '../../src/lib/components/interactive/Picker.svelte?raw';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';

const FUZZ_SEED = 20261207;

const select = () => screen.getByRole('combobox') as HTMLSelectElement;
const bound = () => screen.getByTestId('bound-value').textContent;

async function choose(value: string, el = select()) {
	el.value = value;
	await fireEvent.change(el);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('Picker', () => {
	describe('semantics', () => {
		it('is a native select named by its visible label', () => {
			render(PickerWrapper, { props: { label: 'Flavour' } });

			expect(select().tagName).toBe('SELECT');
			expect(screen.getByRole('combobox', { name: 'Flavour' })).toBe(select());
			expect(screen.getByText('Flavour').tagName).toBe('LABEL');
		});

		it('links the label with for and id, so the name is the label alone', () => {
			const { container } = render(PickerWrapper, {});

			expect(container.querySelector('label')!.htmlFor).toBe(select().id);
			expect(select()).toHaveAccessibleName('Flavour');
		});

		it('keeps the label for assistive technology when it is hidden', () => {
			const { container } = render(PickerWrapper, { props: { hidesLabel: true } });

			expect(screen.getByRole('combobox', { name: 'Flavour' })).toBeInTheDocument();
			expect(container.querySelector('label')).toHaveClass('is-hidden');
		});

		it('lists every option with its label, disabled ones marked', () => {
			render(PickerWrapper, {});

			const options = screen.getAllByRole('option') as HTMLOptionElement[];
			expect(options.map((o) => o.textContent)).toEqual(['Vanilla', 'Chocolate', 'Pistachio', 'Mint']);
			expect(options.map((o) => o.value)).toEqual(['vanilla', 'chocolate', 'pistachio', 'mint']);
			expect(options.map((o) => o.disabled)).toEqual([false, false, true, false]);
		});

		it('hides the chevrons from assistive technology', () => {
			const { container } = render(PickerWrapper, {});

			expect(container.querySelector('.picker-glyph')).toHaveAttribute('aria-hidden', 'true');
		});

		it('passes name and required to the select', () => {
			render(PickerWrapper, { props: { name: 'flavour', required: true } });

			expect(select()).toHaveAttribute('name', 'flavour');
			expect(select()).toBeRequired();
		});

		it('applies a custom class alongside its own', () => {
			const { container } = render(PickerWrapper, { props: { class: 'mine' } });

			expect(container.querySelector('.picker')).toHaveClass('mine');
		});
	});

	describe('value', () => {
		it('selects the bound value', () => {
			render(PickerWrapper, { props: { initial: 'mint' } });

			expect(select().value).toBe('mint');
			expect((screen.getByRole('option', { name: 'Mint' }) as HTMLOptionElement).selected).toBe(true);
		});

		it('writes a choice through the binding and reports it', async () => {
			const onchange = vi.fn();
			render(PickerWrapper, { props: { onchange } });

			await choose('vanilla');

			expect(bound()).toBe('vanilla');
			expect(onchange).toHaveBeenCalledWith('vanilla');
		});

		it('follows a value set from outside', async () => {
			render(PickerWrapper, {});

			await fireEvent.click(screen.getByTestId('set-outside'));

			expect(select().value).toBe('mint');
		});

		it('does not report on render', () => {
			const onchange = vi.fn();
			render(PickerWrapper, { props: { onchange } });

			expect(onchange).not.toHaveBeenCalled();
		});

		it('shows the placeholder, and chooses nothing, when the value matches no option', () => {
			const { container } = render(PickerWrapper, { props: { initial: '', placeholder: 'Choose a flavour' } });

			const placeholder = container.querySelector('option')!;
			expect(placeholder.textContent).toBe('Choose a flavour');
			expect(placeholder.hidden).toBe(true);
			expect(placeholder.selected).toBe(true);
			expect(placeholder.disabled).toBe(true);
			expect(placeholder.value).toBe('');
			expect(bound()).toBe('');
		});

		it('shows a blank choice, not the first option, when nothing matches and there is no placeholder', () => {
			render(PickerWrapper, { props: { initial: 'nope' } });

			expect(select().value).toBe('');
			expect((screen.getByRole('option', { name: 'Vanilla' }) as HTMLOptionElement).selected).toBe(false);
			expect(bound()).toBe('nope');
		});

		it('drops the placeholder once a real option is chosen', async () => {
			const { container } = render(PickerWrapper, { props: { initial: '', placeholder: 'Choose' } });
			expect(container.querySelectorAll('option')).toHaveLength(5);

			await choose('mint');

			expect(container.querySelectorAll('option')).toHaveLength(4);
			expect(container.querySelector('option')!.textContent).toBe('Vanilla');
		});

		it('selects only the first of options that share a value', () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(PickerWrapper, {
				props: {
					initial: 'a',
					options: [
						{ value: 'a', label: 'First' },
						{ value: 'a', label: 'Second' }
					]
				}
			});

			expect((screen.getByRole('option', { name: 'First' }) as HTMLOptionElement).selected).toBe(true);
			expect((screen.getByRole('option', { name: 'Second' }) as HTMLOptionElement).selected).toBe(false);
		});

		it('works without a handler', async () => {
			render(PickerWrapper, {});

			await choose('mint');

			expect(bound()).toBe('mint');
		});
	});

	describe('disabled', () => {
		it('disables the select and marks the root', () => {
			const { container } = render(PickerWrapper, { props: { disabled: true } });

			expect(select()).toBeDisabled();
			expect(container.querySelector('.picker')).toHaveClass('is-disabled');
		});

		it('never reports a choice from a disabled picker, even from a scripted event', async () => {
			const onchange = vi.fn();
			render(PickerWrapper, { props: { disabled: true, onchange } });

			await choose('mint');

			expect(bound()).toBe('chocolate');
			expect(select().value).toBe('chocolate');
			expect(onchange).not.toHaveBeenCalled();
		});

		it('never takes a disabled option, even from a scripted event', async () => {
			const onchange = vi.fn();
			render(PickerWrapper, { props: { onchange } });

			const pistachio = screen.getByRole('option', { name: 'Pistachio' }) as HTMLOptionElement;
			pistachio.disabled = false;
			await choose('pistachio');

			expect(bound()).toBe('chocolate');
			expect(onchange).not.toHaveBeenCalled();
		});
	});

	describe('forms', () => {
		it('goes back to its first value on form reset, in the DOM and the binding', async () => {
			vi.useFakeTimers();
			render(PickerWrapper, { props: { initial: 'chocolate' } });
			await choose('mint');

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(select().value).toBe('chocolate');
			expect(bound()).toBe('chocolate');
			vi.useRealTimers();
		});

		it('goes back to its placeholder when it started on one', async () => {
			vi.useFakeTimers();
			const { container } = render(PickerWrapper, { props: { initial: '', placeholder: 'Choose', required: true } });
			await choose('mint');

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(bound()).toBe('');
			expect(select().value).toBe('');
			expect(container.querySelector('option')!.textContent).toBe('Choose');
			expect(select().checkValidity()).toBe(false);
			vi.useRealTimers();
		});

		it('sends the value under its name', () => {
			render(PickerWrapper, { props: { name: 'flavour' } });

			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([['flavour', 'chocolate']]);
		});
	});

	describe('developer misuse', () => {
		it('warns about an empty label, repeated values and empty option labels', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(Picker, {
				props: {
					label: '',
					options: [
						{ value: 'a', label: 'A' },
						{ value: 'a', label: ' ' }
					]
				}
			});

			expect(warn.mock.calls.map((call) => call[0])).toEqual([
				'[glasslikeui] Picker: the label is empty, so the control has no accessible name.',
				'[glasslikeui] Picker: the value "a" is used by more than one option; only the first can be chosen.',
				'[glasslikeui] Picker: an option has an empty label, so it has no accessible name.'
			]);
		});

		it('warns about no options and still renders', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(Picker, { props: { label: 'Empty', options: [] } });

			expect(select()).toBeInTheDocument();
			expect(warn).toHaveBeenCalledWith('[glasslikeui] Picker: there are no options to choose from.');
		});

		it('does not warn when used well', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(PickerWrapper, {});

			expect(warn).not.toHaveBeenCalled();
		});
	});

	describe(`fuzz (seed ${FUZZ_SEED})`, () => {
		it('takes every enabled option and refuses every disabled one', async () => {
			const options = fc.uniqueArray(
				fc.record({ value: fc.stringMatching(/^[a-z]{1,6}$/), label: fc.stringMatching(/^[A-Z][a-z]{0,6}$/), disabled: fc.boolean() }),
				{ minLength: 1, maxLength: 6, selector: (option) => option.value }
			);
			await fc.assert(
				fc.asyncProperty(options, fc.nat(), async (list, pick) => {
					const target = list[pick % list.length]!;
					const { unmount } = render(PickerWrapper, { props: { initial: '', options: list } });
					const el = screen.getByRole('combobox', { hidden: true }) as HTMLSelectElement;
					const option = [...el.options].find((o) => o.value === target.value)!;
					option.disabled = false;
					el.value = target.value;
					await fireEvent.change(el);
					const result = screen.getByTestId('bound-value').textContent;
					unmount();
					return target.disabled ? result === '' : result === target.value;
				}),
				{ seed: FUZZ_SEED, numRuns: 40 }
			);
		});
	});

	describe('the pressed mark', () => {
		// Chromium opens the native list on mousedown and never matches :active
		// on the select, so the picker marks a pointer press for its style.
		const mark = () => select().parentElement!.hasAttribute('data-pressed');

		it('marks a primary pointer press', async () => {
			render(PickerWrapper);
			await fireEvent.pointerDown(select(), { button: 0, isPrimary: true, pointerType: 'mouse' });
			expect(mark()).toBe(true);
		});

		it.each([
			['the pointer is cancelled', () => fireEvent(window, new Event('pointercancel'))],
			['the pointer moves with no button held, as once the list has closed', () => fireEvent.pointerMove(window, { buttons: 0 })],
			['an option is chosen', () => fireEvent.change(select(), { target: { value: select().options[select().options.length - 1]!.value } })],
			['a key is pressed', () => fireEvent.keyDown(select(), { key: 'Escape' })],
			['the select loses focus', () => fireEvent.blur(select())],
			['the window loses focus', () => fireEvent(window, new Event('blur'))]
		])('unmarks it when %s', async (_reason, end) => {
			render(PickerWrapper);
			await fireEvent.pointerDown(select(), { button: 0, isPrimary: true, pointerType: 'mouse' });
			await end();
			expect(mark()).toBe(false);
		});

		it('keeps it while the pointer moves with the button held', async () => {
			render(PickerWrapper);
			await fireEvent.pointerDown(select(), { button: 0, isPrimary: true, pointerType: 'mouse' });
			await fireEvent.pointerMove(window, { buttons: 1 });
			expect(mark()).toBe(true);
		});

		it('keeps it after the pointer comes up, while the list it opened may be open', async () => {
			// Chromium sends the page a pointerup as soon as the list opens.
			render(PickerWrapper);
			await fireEvent.pointerDown(select(), { button: 0, isPrimary: true, pointerType: 'mouse' });
			await fireEvent.pointerUp(window);
			expect(mark()).toBe(true);
			await fireEvent.pointerMove(window, { buttons: 0 });
			expect(mark()).toBe(false);
		});

		it.each([
			['a secondary button', { button: 2, isPrimary: true, pointerType: 'mouse' }],
			['a pointer that is not the primary one', { button: 0, isPrimary: false, pointerType: 'mouse' }],
			// Touch and pen match :active on the select, and after a tap no move
			// with no button held would come to end the mark.
			['a touch', { button: 0, isPrimary: true, pointerType: 'touch' }],
			['a pen', { button: 0, isPrimary: true, pointerType: 'pen' }]
		])('does not mark it for %s', async (_name, init) => {
			render(PickerWrapper);
			await fireEvent.pointerDown(select(), init);
			expect(mark()).toBe(false);
		});

		it('does not mark a disabled picker', async () => {
			render(Picker, { props: { label: 'Size', options: [{ value: 's', label: 'Small' }], disabled: true } });
			await fireEvent.pointerDown(select(), { button: 0, isPrimary: true, pointerType: 'mouse' });
			expect(mark()).toBe(false);
		});

		it('never puts the mark in a selector list with :has(), which a browser without :has() drops whole', () => {
			const css = compile(source, { filename: 'Picker.svelte', css: 'external' }).css!.code.replace(/\/\*[\s\S]*?\*\//g, '');
			const preludes = [...css.matchAll(/([^{}]+)\{/g)].map((match) => match[1]!);
			const marked = preludes.filter((prelude) => prelude.includes('[data-pressed]'));
			expect(marked.length).toBeGreaterThan(0);
			for (const prelude of marked) expect(prelude, prelude).not.toMatch(/:has\(/);
		});

		it('styles the mark as :active', () => {
			const rules = componentRules(source);
			expect(declarationsOf(rules, '.picker-control[data-pressed] > .picker-select:not(:disabled)')).toEqual(
				declarationsOf(rules, '.picker-select:active:not(:disabled)')
			);
			expect(declarationsOf(rules, '.picker-control[data-pressed]')).toEqual(
				declarationsOf(rules, '.picker-control:has(> .picker-select:active:not(:disabled))')
			);
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('gives the select a touch target at least 44px tall', () => {
			expect(declarationsOf(rules, '.picker-select')!['min-height']).toBe('44px');
		});

		it('draws its own chevrons instead of the native arrow', () => {
			expect(declarationsOf(rules, '.picker-select')!['appearance']).toBe('none');
			expect(declarationsOf(rules, '.picker-glyph')!['pointer-events']).toBe('none');
		});

		const ACCENT_TEXT =
			'var(--glass-fg-accent, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white))))';

		it('shows the bare value with no fill and no edge at rest, as in iOS Settings', () => {
			const select = declarationsOf(rules, '.picker-select')!;
			expect(select['background']).toBe('transparent');
			expect(select['border']).toBe('var(--glass-border-width, 0.5px) solid var(--_edge)');
			expect(declarationsOf(rules, '.picker')!['--_edge']).toBe('transparent');
		});

		it('draws the value and chevrons in the accent text colour, the measured glass accent first', () => {
			expect(declarationsOf(rules, '.picker')!['--_value']).toBe(ACCENT_TEXT);
			expect(declarationsOf(rules, '.picker-select')!['color']).toBe('var(--_value)');
			expect(declarationsOf(rules, '.picker-glyph')!['color']).toBe('var(--_value)');
		});

		it('keeps the label in the text colour', () => {
			expect(declarationsOf(rules, '.picker')!['color']).toBe('var(--glass-fg, var(--color-text))');
		});

		it('shows a hover and a pressed state', () => {
			expect(declarationsOf(rules, '.picker-select:hover:not(:disabled)', '@media (hover: hover)')!['background']).toBe('var(--glass-tone-hover-subtle, var(--glass-hover-bg))');
			expect(declarationsOf(rules, '.picker-select:active:not(:disabled)')!['background']).toBe('var(--glass-tone-press-subtle, var(--glass-active-bg))');
		});

		it('sits at the end of the row, value and chevrons together', () => {
			expect(declarationsOf(rules, '.picker')!['justify-content']).toBe('space-between');
			expect(declarationsOf(rules, '.picker-select')!['text-align']).toBe('end');
		});

		it('opens the native list in the theme colours, so its options stay readable', () => {
			expect(declarationsOf(rules, '.picker-select')!['color-scheme']).toBe('dark');
			expect(declarationsOf(rules, ":where(:root[data-theme='light']) .picker-select")!['color-scheme']).toBe('light');
			const option = declarationsOf(rules, '.picker-select option')!;
			expect(option['color']).toBe('CanvasText');
			expect(option['background-color']).toBe('Canvas');
		});

		it('draws the shared focus ring on the select, inside when a container would clip it', () => {
			const selector = ':where(.picker-select:focus-visible)';
			expect(declarationsOf(rules, selector)!['outline']).toBe(
				'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))'
			);
			expect(specificity(selector)).toBe(0);
			expect(declarationsOf(rules, ":where(.picker-select[data-focus-ring='inset']:focus-visible)")!['outline-color']).toBe(
				'var(--glass-focus-ring-color, currentColor)'
			);
			const offset = ".picker-select[data-focus-ring='inset']:where(:focus-visible)";
			expect(declarationsOf(rules, offset)!['outline-offset']).toBe('calc(-2 * var(--glass-focus-ring-width, 2px))');
			expect(specificity(offset)).toBe(200);
		});

		it('darkens the edge under more contrast and draws one under forced colours', () => {
			// The value's accent text colour at full strength: currentColor at 60% was 2.94:1 in the light theme.
			const edge = 'var(--_value)';
			expect(declarationsOf(rules, '.picker', '@media (prefers-contrast: more)')!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, ":where(:root[data-contrast='more']) .picker")!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, '.picker-select', '@media (forced-colors: active)')!['border']).toBe('1px solid CanvasText');
		});
	});
});
