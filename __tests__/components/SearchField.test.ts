/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { tick } from 'svelte';
import { render, screen, fireEvent } from '@testing-library/svelte';
import SearchField from '../../src/lib/components/interactive/SearchField.svelte';
import SearchFieldWrapper from '../wrappers/SearchFieldWrapper.svelte';
import source from '../../src/lib/components/interactive/SearchField.svelte?raw';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';
import { spokenPlaces } from '../helpers/spokenText';

const field = () => screen.getByRole('searchbox') as HTMLInputElement;
const bound = () => screen.getByTestId('bound-value').textContent;
const clearButton = () => screen.queryByRole('button', { name: 'Clear' });
const hint = () => document.querySelector('.search-field-hint');

async function type(text: string, input = field()) {
	input.value = text;
	await fireEvent.input(input);
}

function press(key: string, init: KeyboardEventInit = {}) {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
	field().dispatchEvent(event);
	return event;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('SearchField', () => {
	describe('semantics', () => {
		it('is a search input named Search, in an unnamed search landmark, by default', () => {
			render(SearchFieldWrapper, {});

			expect(field().type).toBe('search');
			expect(screen.getByRole('searchbox', { name: 'Search', description: '' })).toBe(field());
			expect(screen.getByRole('search', { name: '' })).toContainElement(field());
			expect(screen.getByRole('search')).not.toHaveAttribute('aria-label');
		});

		it('names the field from label, and the landmark not at all', () => {
			render(SearchFieldWrapper, { props: { label: 'Search mail' } });

			expect(screen.getByRole('searchbox', { name: 'Search mail', description: '' })).toBe(field());
			expect(screen.getByRole('search', { name: '' })).toContainElement(field());
		});

		it('names the landmark from landmarkLabel, for a page with more than one', () => {
			render(SearchFieldWrapper, { props: { label: 'Search mail', landmarkLabel: 'Mail' } });

			expect(screen.getByRole('search', { name: 'Mail' })).toContainElement(field());
			expect(screen.getByRole('searchbox', { name: 'Search mail' })).toBe(field());
		});

		it('leaves the landmark unnamed when landmarkLabel repeats the label or is blank', () => {
			const { unmount } = render(SearchFieldWrapper, { props: { label: 'Search mail', landmarkLabel: ' search  MAIL ' } });
			expect(screen.getByRole('search')).not.toHaveAttribute('aria-label');
			unmount();

			render(SearchFieldWrapper, { props: { landmarkLabel: '  ' } });
			expect(screen.getByRole('search')).not.toHaveAttribute('aria-label');
		});

		it('ignores landmarkLabel without a landmark', () => {
			render(SearchFieldWrapper, { props: { landmark: false, landmarkLabel: 'Mail' } });

			expect(screen.queryByRole('search')).toBeNull();
			expect(screen.queryByLabelText('Mail')).toBeNull();
		});
	});

	describe('the label is exposed once', () => {
		for (const [what, props, text] of [
			['the default label', {}, 'Search'],
			['a given label', { label: 'Search the controls' }, 'Search the controls'],
			['a placeholder that repeats the label', { label: 'Search mail', placeholder: 'Search mail' }, 'Search mail'],
			['a placeholder that repeats it in other case and spacing', { label: 'Search mail', placeholder: ' search  Mail' }, 'Search mail'],
			['glass', { label: 'Search mail', variant: 'glass' }, 'Search mail'],
			['a landmarkLabel that repeats it', { label: 'Search mail', landmarkLabel: 'Search mail' }, 'Search mail']
		] as const) {
			it(`with ${what}`, () => {
				const { container } = render(SearchFieldWrapper, { props });

				expect(spokenPlaces(container, text)).toEqual(['input[aria-label]']);
				expect(field()).not.toHaveAttribute('placeholder');
				expect(field()).not.toHaveAttribute('aria-placeholder');
			});
		}

		it('keeps a distinct placeholder as a real one, read after the name', () => {
			const { container } = render(SearchFieldWrapper, { props: { label: 'Search mail', placeholder: 'Names, places' } });

			expect(field()).toHaveAttribute('placeholder', 'Names, places');
			expect(hint()).toBeNull();
			expect(spokenPlaces(container, 'Search mail')).toEqual(['input[aria-label]']);
			expect(spokenPlaces(container, 'Names, places')).toEqual(['input[placeholder]']);
		});

		it('shows no hint for an empty placeholder', () => {
			render(SearchFieldWrapper, { props: { placeholder: '' } });

			expect(field()).not.toHaveAttribute('placeholder');
			expect(hint()).toBeNull();
		});

		it('exposes the clear button by its own name only, with its glyph hidden', async () => {
			const { container } = render(SearchFieldWrapper, { props: { initial: 'tea', label: 'Search mail' } });

			expect(spokenPlaces(container, 'Clear')).toEqual(['button[aria-label]']);
			expect(clearButton()!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
			expect(spokenPlaces(container, 'Search mail')).toEqual(['input[aria-label]']);
		});
	});

	describe('the drawn hint', () => {
		it('draws the label over the empty field, hidden from assistive technology', () => {
			render(SearchFieldWrapper, { props: { label: 'Search mail' } });

			expect(hint()).toHaveTextContent('Search mail');
			expect(hint()).toHaveAttribute('aria-hidden', 'true');
			expect(field().parentElement).toContainElement(hint() as HTMLElement);
			expect(field().compareDocumentPosition(hint()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		});

		it('draws a placeholder that repeats the label as written', () => {
			render(SearchFieldWrapper, { props: { label: 'Search mail', placeholder: 'search MAIL' } });
			expect(hint()).toHaveTextContent('search MAIL');
		});

		it('goes while the field has text and comes back when it is cleared', async () => {
			render(SearchFieldWrapper, {});

			await type('t');
			expect(hint()).toBeNull();
			await fireEvent.click(clearButton()!);
			expect(hint()).not.toBeNull();
		});

		it('is not drawn over a value set from outside', async () => {
			render(SearchFieldWrapper, {});
			await fireEvent.click(screen.getByTestId('set-outside'));
			expect(hint()).toBeNull();
		});

		it('is not drawn over a first value, and comes back on a form reset to empty', async () => {
			const { unmount } = render(SearchFieldWrapper, { props: { initial: 'tea' } });
			expect(hint()).toBeNull();
			unmount();

			vi.useFakeTimers();
			render(SearchFieldWrapper, {});
			await type('tea');
			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);
			expect(hint()).not.toBeNull();
			vi.useRealTimers();
		});

		it('goes in the same task as a form reset to a first value, before the binding is restored', async () => {
			vi.useFakeTimers();
			render(SearchFieldWrapper, { props: { initial: 'tea' } });
			await type('');
			expect(hint()).not.toBeNull();

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await tick();
			// The restore waits a task, and the browser may paint before it.
			expect(bound()).toBe('');
			expect(field().value).toBe('tea');
			expect(hint()).toBeNull();

			await vi.advanceTimersByTimeAsync(0);
			expect(bound()).toBe('tea');
			expect(hint()).toBeNull();
			vi.useRealTimers();
		});

		it('stays away over typed text while a reset to an empty first value is pending, and after it is cancelled', async () => {
			vi.useFakeTimers();
			render(SearchFieldWrapper, {});
			await type('tea');
			const form = screen.getByTestId('form') as HTMLFormElement;
			form.addEventListener('reset', (event) => event.preventDefault());

			form.reset();
			await tick();
			expect(field().value).toBe('tea');
			expect(hint()).toBeNull();
			await vi.advanceTimersByTimeAsync(0);
			expect(hint()).toBeNull();
			vi.useRealTimers();
		});

		it('comes back after a cancelled reset', async () => {
			vi.useFakeTimers();
			render(SearchFieldWrapper, { props: { initial: 'tea' } });
			await type('');
			const form = screen.getByTestId('form') as HTMLFormElement;
			form.addEventListener('reset', (event) => event.preventDefault());

			form.reset();
			await vi.advanceTimersByTimeAsync(0);
			expect(field().value).toBe('');
			expect(hint()).not.toBeNull();
			vi.useRealTimers();
		});

		it('is drawn in a disabled empty field, as a placeholder is', () => {
			render(SearchFieldWrapper, { props: { disabled: true } });
			expect(hint()).not.toBeNull();
		});

		it('drops the landmark when asked, keeping the named field', () => {
			render(SearchFieldWrapper, { props: { landmark: false } });

			expect(screen.queryByRole('search')).toBeNull();
			expect(screen.getByRole('searchbox', { name: 'Search' })).toBeInTheDocument();
		});

		it('shows a search key on touch keyboards and turns off autocorrect', () => {
			render(SearchFieldWrapper, {});

			expect(field()).toHaveAttribute('enterkeyhint', 'search');
			expect(field()).toHaveAttribute('autocomplete', 'off');
			expect(field()).toHaveAttribute('spellcheck', 'false');
		});

		it('passes name through', () => {
			render(SearchFieldWrapper, { props: { name: 'q' } });
			expect(field()).toHaveAttribute('name', 'q');
		});

		it('draws a magnifier hidden from assistive technology', () => {
			const { container } = render(SearchFieldWrapper, {});

			expect(container.querySelector('.search-field-glyph')).toHaveAttribute('aria-hidden', 'true');
		});

		it('applies a custom class and marks the variant', () => {
			const { container } = render(SearchFieldWrapper, { props: { class: 'mine' } });

			const root = container.querySelector('.search-field')!;
			expect(root).toHaveClass('mine');
			expect(root).toHaveAttribute('data-variant', 'fill');
		});
	});

	describe('glass variant', () => {
		it('sits on a capsule of glass', () => {
			const { container } = render(SearchFieldWrapper, { props: { variant: 'glass' } });

			const glass = container.querySelector('.glass-surface')!;
			expect(glass).not.toBeNull();
			expect(glass).toHaveAttribute('data-glass-shape', 'capsule');
			expect(glass).toContainElement(field());
			expect(container.querySelector('.search-field')).toHaveAttribute('data-variant', 'glass');
		});

		it('has no glass with the default fill', () => {
			const { container } = render(SearchFieldWrapper, {});

			expect(container.querySelector('.glass-surface')).toBeNull();
		});

		it('keeps the landmark and the field with glass', () => {
			render(SearchFieldWrapper, { props: { variant: 'glass' } });

			expect(screen.getByRole('search')).toContainElement(field());
		});
	});

	describe('value and submit', () => {
		it('writes typed text through the binding and reports it', async () => {
			const oninput = vi.fn();
			render(SearchFieldWrapper, { props: { oninput } });

			await type('tea');

			expect(bound()).toBe('tea');
			expect(oninput).toHaveBeenCalledWith('tea');
		});

		it('follows a value set from outside', async () => {
			render(SearchFieldWrapper, {});

			await fireEvent.click(screen.getByTestId('set-outside'));

			expect(field().value).toBe('tea');
		});

		it('submits the text on Enter', async () => {
			const onsubmit = vi.fn();
			render(SearchFieldWrapper, { props: { onsubmit, initial: 'green tea' } });

			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(onsubmit).toHaveBeenCalledWith('green tea');
		});

		it('submits an empty search too', async () => {
			const onsubmit = vi.fn();
			render(SearchFieldWrapper, { props: { onsubmit } });

			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(onsubmit).toHaveBeenCalledWith('');
		});

		it('does not submit while composing', async () => {
			const onsubmit = vi.fn();
			render(SearchFieldWrapper, { props: { onsubmit } });

			await fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });

			expect(onsubmit).not.toHaveBeenCalled();
		});

		it('does not report on render', () => {
			const oninput = vi.fn();
			const onsubmit = vi.fn();
			render(SearchFieldWrapper, { props: { oninput, onsubmit, initial: 'x' } });

			expect(oninput).not.toHaveBeenCalled();
			expect(onsubmit).not.toHaveBeenCalled();
		});
	});

	describe('clearing', () => {
		it('shows a named clear button only while there is text', async () => {
			render(SearchFieldWrapper, {});

			expect(clearButton()).toBeNull();
			await type('a');
			expect(clearButton()).toBeInTheDocument();
			expect(clearButton()).toHaveAttribute('type', 'button');
			// Explicit, as Safari's default Tab passes over buttons.
			expect(clearButton()).toHaveAttribute('tabindex', '0');
			expect(field().compareDocumentPosition(clearButton()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		});

		it('takes the clear button name from clearLabel', () => {
			render(SearchFieldWrapper, { props: { initial: 'a', clearLabel: 'Borrar' } });

			expect(screen.getByRole('button', { name: 'Borrar' })).toBeInTheDocument();
		});

		it('clears from the button, reports it and keeps focus in the field', async () => {
			const oninput = vi.fn();
			const onclear = vi.fn();
			render(SearchFieldWrapper, { props: { initial: 'tea', oninput, onclear } });

			await fireEvent.click(clearButton()!);

			expect(bound()).toBe('');
			expect(oninput).toHaveBeenCalledWith('');
			expect(onclear).toHaveBeenCalledTimes(1);
			expect(document.activeElement).toBe(field());
		});

		it('keeps focus in the field on a mouse press of the button', () => {
			render(SearchFieldWrapper, { props: { initial: 'tea' } });

			const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
			clearButton()!.dispatchEvent(event);

			expect(event.defaultPrevented).toBe(true);
		});

		it('clears on Escape and keeps that Escape from what is around it', async () => {
			const onescape = vi.fn();
			const onclear = vi.fn();
			render(SearchFieldWrapper, { props: { initial: 'tea', onescape, onclear } });

			const event = press('Escape');
			await tick();

			expect(bound()).toBe('');
			expect(event.defaultPrevented).toBe(true);
			expect(onescape).not.toHaveBeenCalled();
			expect(onclear).toHaveBeenCalledTimes(1);
		});

		it('passes Escape on when the field is already empty, so a sheet can close', () => {
			const onescape = vi.fn();
			render(SearchFieldWrapper, { props: { onescape } });

			const event = press('Escape');

			expect(event.defaultPrevented).toBe(false);
			expect(onescape).toHaveBeenCalledTimes(1);
		});

		it('puts focus back in the field when the focused button clears it', async () => {
			render(SearchFieldWrapper, { props: { initial: 'tea' } });

			clearButton()!.focus();
			await fireEvent.click(clearButton()!);

			expect(document.activeElement).toBe(field());
			expect(clearButton()).toBeNull();
		});

		it('works without handlers', async () => {
			render(SearchFieldWrapper, { props: { initial: 'tea' } });

			await fireEvent.click(clearButton()!);
			await fireEvent.keyDown(field(), { key: 'Enter' });

			expect(bound()).toBe('');
		});
	});

	describe('disabled', () => {
		it('disables the input, hides the clear button and marks the root', () => {
			const { container } = render(SearchFieldWrapper, { props: { disabled: true, initial: 'tea' } });

			expect(field()).toBeDisabled();
			expect(clearButton()).toBeNull();
			expect(container.querySelector('.search-field')).toHaveClass('is-disabled');
		});

		it('never reports from a disabled field, even from a scripted event', async () => {
			const oninput = vi.fn();
			const onsubmit = vi.fn();
			render(SearchFieldWrapper, { props: { disabled: true, initial: 'kept', oninput, onsubmit } });

			await type('changed');
			await fireEvent.keyDown(field(), { key: 'Enter' });
			await fireEvent.keyDown(field(), { key: 'Escape' });

			expect(bound()).toBe('kept');
			expect(field().value).toBe('kept');
			expect(oninput).not.toHaveBeenCalled();
			expect(onsubmit).not.toHaveBeenCalled();
		});
	});

	describe('developer misuse', () => {
		it('warns about an empty label', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(SearchField, { props: { label: ' ' } });

			expect(warn).toHaveBeenCalledWith('[glasslikeui] SearchField: the label is empty, so the control has no accessible name.');
		});

		it('renders with no props at all', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(SearchField, {});

			expect(screen.getByRole('searchbox', { name: 'Search' })).toBeInTheDocument();
			expect(warn).not.toHaveBeenCalled();
		});
	});

	describe('forms', () => {
		it('goes back to its first value on form reset, in the DOM, the binding and the clear button', async () => {
			vi.useFakeTimers();
			render(SearchFieldWrapper, { props: { initial: 'tea' } });
			await type('');

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(field().value).toBe('tea');
			expect(field().defaultValue).toBe('tea');
			expect(bound()).toBe('tea');
			expect(clearButton()).toBeInTheDocument();
			vi.useRealTimers();
		});

		it('tells the form about a clear with a native input event', async () => {
			render(SearchFieldWrapper, { props: { initial: 'tea' } });
			const seen: string[] = [];
			screen.getByTestId('form').addEventListener('input', (event) => seen.push((event.target as HTMLInputElement).value));

			press('Escape');
			await tick();

			expect(seen).toEqual(['']);
		});

		it('clears on Escape from the focused clear button, keeping the key from what is around it', async () => {
			const onescape = vi.fn();
			render(SearchFieldWrapper, { props: { initial: 'tea', onescape } });
			const button = clearButton()!;
			button.focus();

			const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			button.dispatchEvent(event);
			await tick();

			expect(bound()).toBe('');
			expect(event.defaultPrevented).toBe(true);
			expect(onescape).not.toHaveBeenCalled();
			expect(document.activeElement).toBe(field());
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('rings the clear button itself, inside its 44px target, with no specificity', () => {
			const selector = ':where(.search-field-clear:focus-visible)';
			const ring = declarationsOf(rules, selector)!;
			expect(ring['outline']).toBe('var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))');
			expect(ring['outline-offset']).toBe('calc(-1 * var(--glass-focus-ring-width, 2px))');
			expect(ring['box-shadow']).toContain('--glass-focus-ring-halo-color');
			expect(specificity(selector)).toBe(0);
			expect(declarationsOf(rules, '.search-field-clear')!['border-radius']).toBe('var(--glass-radius-full)');
		});

		it('rings the box only for the input, so the clear button does not get two rings', () => {
			expect(declarationsOf(rules, ':where(.search-field-box:focus-within)')).toBeUndefined();
		});

		it('pads the input by its logical sides, so it mirrors under dir="rtl"', () => {
			const input = declarationsOf(rules, '.search-field-input')!;
			expect(input['padding']).toBeUndefined();
			expect(input['padding-block']).toBe('10px');
			expect(input['padding-inline']).toBe('0 12px');
		});

		it('sets the clear button beside the input, not over it', () => {
			expect(declarationsOf(rules, '.search-field-clear')!['margin-inline-start']).toBeUndefined();
			expect(declarationsOf(rules, '.search-field-box.has-clear .search-field-input')!['padding-inline-end']).toBe('0');
		});

		it('is a capsule at least 44px tall, with a 44px clear button', () => {
			const box = declarationsOf(rules, '.search-field-box')!;
			expect(box['min-height']).toBe('44px');
			expect(box['border-radius']).toBe('var(--glass-radius-full)');
			const clear = declarationsOf(rules, '.search-field-clear')!;
			expect(clear['width']).toBe('44px');
			expect(clear['height']).toBe('44px');
		});

		it('follows the glass tone, else the theme text', () => {
			expect(declarationsOf(rules, '.search-field')!['color']).toBe('var(--glass-fg, var(--color-text))');
		});

		it('fills with the token, the wash on toned glass, else the theme fill', () => {
			expect(declarationsOf(rules, '.search-field-box')!['background']).toBe(
				'var(--glass-field-fill, var(--glass-fg-wash, var(--_fill)))'
			);
		});

		it('leaves the fill to the glass in the glass variant', () => {
			const glass = declarationsOf(rules, ".search-field[data-variant='glass'] .search-field-box")!;
			expect(glass['background']).toBe('transparent');
			expect(glass['border-color']).toBe('transparent');
		});

		it('draws the glyph, placeholder and hint in the secondary colour', () => {
			const secondary = 'var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)))';
			expect(declarationsOf(rules, '.search-field-glyph')!['color']).toBe(secondary);
			expect(declarationsOf(rules, '.search-field-input::placeholder')!['color']).toBe(secondary);
			expect(declarationsOf(rules, '.search-field-hint')!['color']).toBe(secondary);
		});

		it('sets the hint where the input sets its text: same box, padding and size', () => {
			const entry = declarationsOf(rules, '.search-field-entry')!;
			expect(entry['position']).toBe('relative');
			expect(entry['flex']).toBe('1 1 auto');
			expect(entry['min-width']).toBe('0');
			const input = declarationsOf(rules, '.search-field-input')!;
			const drawn = declarationsOf(rules, '.search-field-hint')!;
			expect(drawn['position']).toBe('absolute');
			expect(drawn['inset']).toBe('0');
			expect(drawn['padding-block']).toBe(input['padding-block']);
			expect(drawn['padding-inline']).toBe(input['padding-inline']);
			expect(drawn['font-size']).toBe(input['font-size']);
			expect(drawn['font']).toBe('inherit');
		});

		it('lets presses through the hint to the input, and cuts a long hint at the edge as a placeholder is', () => {
			expect(declarationsOf(rules, '.search-field-hint')!['pointer-events']).toBe('none');
			const text = declarationsOf(rules, '.search-field-hint-text')!;
			expect(text['white-space']).toBe('nowrap');
			expect(text['text-overflow']).toBe('clip');
			expect(text['overflow']).toBe('hidden');
		});

		it('hides the hint under autofilled text and greys it as a placeholder in forced colours', () => {
			expect(declarationsOf(rules, '.search-field-input:autofill + .search-field-hint')!['display']).toBe('none');
			expect(declarationsOf(rules, '.search-field-input:-webkit-autofill + .search-field-hint')!['display']).toBe('none');
			expect(declarationsOf(rules, '.search-field-hint', '@media (forced-colors: active)')!['color']).toBe('GrayText');
		});

		it('never animates the hint, so reduced motion has nothing to stop', () => {
			const drawn = declarationsOf(rules, '.search-field-hint')!;
			expect(drawn['transition']).toBeUndefined();
			expect(drawn['animation']).toBeUndefined();
		});

		it("hides the browser's own clear button and decoration", () => {
			expect(declarationsOf(rules, '.search-field-input::-webkit-search-cancel-button')!['display']).toBe('none');
			expect(declarationsOf(rules, '.search-field-input::-webkit-search-decoration')!['display']).toBe('none');
		});

		it('dims a disabled field inside the box, never on the root around the glass, which would break its blur', () => {
			expect(declarationsOf(rules, '.search-field.is-disabled')).toBeUndefined();
			expect(declarationsOf(rules, '.search-field.is-disabled .search-field-box')!['opacity']).toBe('0.5');
		});

		it('draws the shared focus ring on the box with no specificity, inside when clipped', () => {
			const selector = ':where(.search-field-box:has(.search-field-input:focus-visible))';
			expect(declarationsOf(rules, selector)!['outline']).toContain('--glass-focus-ring-color');
			expect(specificity(selector)).toBe(0);
			const offset = ".search-field-box[data-focus-ring='inset']:where(:has(.search-field-input:focus-visible))";
			expect(declarationsOf(rules, offset)!['outline-offset']).toBe('calc(-2 * var(--glass-focus-ring-width, 2px))');
		});

		it('darkens the edge under more contrast and draws one under forced colours', () => {
			const edge = 'color-mix(in srgb, currentColor 60%, transparent)';
			expect(declarationsOf(rules, '.search-field', '@media (prefers-contrast: more)')!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, ":where(:root[data-contrast='more']) .search-field")!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, '.search-field-box', '@media (forced-colors: active)')!['border']).toBe('1px solid CanvasText');
		});
	});
});
