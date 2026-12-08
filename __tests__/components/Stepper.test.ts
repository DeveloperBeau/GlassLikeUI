/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import fc from 'fast-check';
import Stepper from '../../src/lib/components/interactive/Stepper.svelte';
import StepperWrapper from '../wrappers/StepperWrapper.svelte';
import source from '../../src/lib/components/interactive/Stepper.svelte?raw';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';

const FUZZ_SEED = 20261207;

const spin = () => screen.getByRole('spinbutton');
const bound = () => screen.getByTestId('bound-value').textContent;
const minus = () => screen.getByRole('button', { name: 'Decrease' }) as HTMLButtonElement;
const plus = () => screen.getByRole('button', { name: 'Increase' }) as HTMLButtonElement;

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('Stepper', () => {
	describe('semantics', () => {
		it('is a spin button named by its visible label, with its value and bounds', () => {
			render(StepperWrapper, { props: { label: 'Guests', initial: 3, min: 1, max: 8 } });

			const el = screen.getByRole('spinbutton', { name: 'Guests' });
			expect(el).toHaveAttribute('aria-valuenow', '3');
			expect(el).toHaveAttribute('aria-valuemin', '1');
			expect(el).toHaveAttribute('aria-valuemax', '8');
			expect(el).toHaveAttribute('tabindex', '0');
			expect(screen.getByText('Guests')).toBeVisible();
		});

		it('shows the value', () => {
			render(StepperWrapper, { props: { initial: 4 } });

			expect(spin()).toHaveTextContent('4');
		});

		it('shows and reads the value text when given one', () => {
			render(StepperWrapper, { props: { initial: 2, valueText: (v: number) => `${v} nights` } });

			expect(spin()).toHaveTextContent('2 nights');
			expect(spin()).toHaveAttribute('aria-valuetext', '2 nights');
		});

		it('has no value text unless asked', () => {
			render(StepperWrapper, {});

			expect(spin()).not.toHaveAttribute('aria-valuetext');
		});

		it('keeps the label for assistive technology when it is hidden', () => {
			const { container } = render(StepperWrapper, { props: { label: 'Copies', hidesLabel: true } });

			expect(screen.getByRole('spinbutton', { name: 'Copies' })).toBeInTheDocument();
			expect(container.querySelector('.stepper-label')).toHaveClass('is-hidden');
		});

		it('has minus and plus buttons out of the Tab order, described by the label', () => {
			render(StepperWrapper, {});

			for (const button of [minus(), plus()]) {
				expect(button).toHaveAttribute('type', 'button');
				expect(button).toHaveAttribute('tabindex', '-1');
				expect(button).toHaveAccessibleDescription('Guests');
			}
		});

		it('takes the button names from the label props', () => {
			render(StepperWrapper, { props: { decrementLabel: 'Moins', incrementLabel: 'Plus' } });

			expect(screen.getByRole('button', { name: 'Moins' })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Plus' })).toBeInTheDocument();
		});

		it('hides the glyphs and divider from assistive technology', () => {
			const { container } = render(StepperWrapper, {});

			for (const svg of container.querySelectorAll('svg')) expect(svg).toHaveAttribute('aria-hidden', 'true');
			expect(container.querySelector('.stepper-divider')).toHaveAttribute('aria-hidden', 'true');
		});

		it('applies a custom class alongside its own', () => {
			const { container } = render(StepperWrapper, { props: { class: 'mine' } });

			expect(container.querySelector('.stepper')).toHaveClass('mine');
		});
	});

	describe('value', () => {
		it('starts at 0 with no value, at the bottom of the default range', () => {
			render(Stepper, { props: { label: 'Count' } });

			expect(spin()).toHaveAttribute('aria-valuenow', '0');
			expect(spin()).toHaveAttribute('aria-valuemax', '100');
		});

		it('shows a value outside the bounds at the nearest bound, without writing it back', () => {
			render(StepperWrapper, { props: { initial: 50, max: 10 } });

			expect(spin()).toHaveAttribute('aria-valuenow', '10');
			expect(bound()).toBe('50');
		});

		it('follows a value set from outside', async () => {
			render(StepperWrapper, {});

			await fireEvent.click(screen.getByTestId('set-outside'));

			expect(spin()).toHaveAttribute('aria-valuenow', '7');
		});

		it('replaces bad bounds and step', () => {
			render(StepperWrapper, { props: { min: 5, max: 1, step: -1, initial: 5 } });

			expect(spin()).toHaveAttribute('aria-valuemin', '5');
			expect(spin()).toHaveAttribute('aria-valuemax', '5');
		});
	});

	describe('buttons', () => {
		it('steps up and down by step, through the binding, and reports each change', async () => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 2, step: 2, onchange } });

			await fireEvent.click(plus());
			expect(bound()).toBe('4');
			await fireEvent.click(minus());
			await fireEvent.click(minus());
			expect(bound()).toBe('0');
			expect(onchange.mock.calls).toEqual([[4], [2], [0]]);
		});

		it('disables minus at min and plus at max', () => {
			render(StepperWrapper, { props: { initial: 0, min: 0, max: 0 } });

			expect(minus()).toBeDisabled();
			expect(plus()).toBeDisabled();
		});

		it('disables only the button at its limit', async () => {
			render(StepperWrapper, { props: { initial: 9, max: 10 } });

			expect(plus()).toBeEnabled();
			await fireEvent.click(plus());
			expect(plus()).toBeDisabled();
			expect(minus()).toBeEnabled();
		});

		it('keeps both buttons on when it wraps, and wraps past the ends', async () => {
			render(StepperWrapper, { props: { initial: 10, max: 10, wraps: true } });

			expect(plus()).toBeEnabled();
			await fireEvent.click(plus());
			expect(bound()).toBe('0');
			await fireEvent.click(minus());
			expect(bound()).toBe('10');
		});

		it('keeps focus where it is on a mouse press', () => {
			render(StepperWrapper, {});

			const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
			plus().dispatchEvent(event);

			expect(event.defaultPrevented).toBe(true);
		});

		it('ignores a scripted click on a button at its limit', async () => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 10, max: 10, onchange } });

			plus().disabled = false;
			await fireEvent.click(plus());

			expect(bound()).toBe('10');
			expect(onchange).not.toHaveBeenCalled();
		});

		it('works without a handler', async () => {
			render(StepperWrapper, {});

			await fireEvent.click(plus());

			expect(bound()).toBe('3');
		});
	});

	describe('press and hold', () => {
		it('repeats after a pause while held, and the click that ends it adds nothing', async () => {
			vi.useFakeTimers();
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 0, onchange } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(399);
			expect(bound()).toBe('0');
			await vi.advanceTimersByTimeAsync(1);
			expect(bound()).toBe('1');
			await vi.advanceTimersByTimeAsync(200);
			expect(bound()).toBe('3');
			await fireEvent.pointerUp(window);
			await fireEvent.click(plus());
			await vi.advanceTimersByTimeAsync(500);

			expect(bound()).toBe('3');
			expect(onchange.mock.calls).toEqual([[1], [2], [3]]);
		});

		it('steps once for a short press', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0 } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(100);
			await fireEvent.pointerUp(window);
			await fireEvent.click(plus());
			await vi.advanceTimersByTimeAsync(1000);

			expect(bound()).toBe('1');
		});

		it('stops repeating at the limit', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0, max: 3 } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(5000);

			expect(bound()).toBe('3');
			expect(vi.getTimerCount()).toBe(0);
		});

		it('lets a later click step again after a hold that ended at the limit', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0, max: 2 } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(1000);
			await fireEvent.pointerUp(window);
			await vi.advanceTimersByTimeAsync(10);
			await fireEvent.click(minus());

			expect(bound()).toBe('1');
		});

		it.each([
			['the pointer leaves the button', () => fireEvent(plus(), new Event('pointerleave'))],
			['the window loses focus', () => fireEvent(window, new Event('blur'))],
			[
				'the page is hidden',
				() => {
					Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
					return fireEvent(document, new Event('visibilitychange'));
				}
			]
		])('stops a wrapping hold when %s, with no pointerup', async (_reason, end) => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0, max: 3, wraps: true } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(500);
			await end();
			const stopped = bound();
			await vi.advanceTimersByTimeAsync(3000);

			expect(bound()).toBe(stopped);
			expect(vi.getTimerCount()).toBe(0);
			Reflect.deleteProperty(document, 'visibilityState');
		});

		describe('the pressed mark', () => {
			// Firefox never matches :active on a button whose mousedown default is
			// prevented, so the held button is marked for the style to match.
			it('marks only the held button, and unmarks it when the pointer comes up', async () => {
				vi.useFakeTimers();
				render(StepperWrapper, { props: { initial: 0 } });

				await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
				expect(plus().hasAttribute('data-pressed')).toBe(true);
				expect(minus().hasAttribute('data-pressed')).toBe(false);
				await fireEvent.pointerUp(window);
				expect(plus().hasAttribute('data-pressed')).toBe(false);
			});

			it.each([
				['the pointer leaves the button', () => fireEvent(minus(), new Event('pointerleave'))],
				['the pointer is cancelled', () => fireEvent(window, new Event('pointercancel'))],
				['the window loses focus', () => fireEvent(window, new Event('blur'))],
				[
					'the page is hidden',
					() => {
						Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
						return fireEvent(document, new Event('visibilitychange'));
					}
				]
			])('unmarks it when %s', async (_reason, end) => {
				vi.useFakeTimers();
				render(StepperWrapper, { props: { initial: 5 } });

				await fireEvent.pointerDown(minus(), { button: 0, isPrimary: true });
				expect(minus().hasAttribute('data-pressed')).toBe(true);
				await end();
				expect(minus().hasAttribute('data-pressed')).toBe(false);
				Reflect.deleteProperty(document, 'visibilityState');
			});

			it('marks a held button with auto-repeat off too, and still steps once', async () => {
				vi.useFakeTimers();
				render(Stepper, { props: { label: 'Guests', value: 0, autorepeat: false } });

				await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
				expect(plus().hasAttribute('data-pressed')).toBe(true);
				await vi.advanceTimersByTimeAsync(2000);
				expect(spin().getAttribute('aria-valuenow')).toBe('0');
				await fireEvent.pointerUp(window);
				await fireEvent.click(plus());
				expect(plus().hasAttribute('data-pressed')).toBe(false);
				expect(spin().getAttribute('aria-valuenow')).toBe('1');
			});

			it.each([
				['a secondary button', { button: 2, isPrimary: true }],
				['a pointer that is not the primary one', { button: 0, isPrimary: false }]
			])('does not mark it for %s', async (_name, init) => {
				render(StepperWrapper, { props: { initial: 0 } });
				await fireEvent.pointerDown(plus(), init);
				expect(plus().hasAttribute('data-pressed')).toBe(false);
			});

			it('does not mark a disabled stepper', async () => {
				render(Stepper, { props: { label: 'Guests', value: 0, disabled: true } });
				await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
				expect(plus().hasAttribute('data-pressed')).toBe(false);
			});

			it('does not mark anything for the keyboard', async () => {
				render(StepperWrapper, { props: { initial: 0 } });
				await fireEvent.keyDown(spin(), { key: 'ArrowUp' });
				expect(bound()).toBe('1');
				expect(screen.getAllByRole('button').some((button) => button.hasAttribute('data-pressed'))).toBe(false);
			});
		});

		it('keeps repeating while the page stays visible', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0, max: 50 } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await fireEvent(document, new Event('visibilitychange'));
			await vi.advanceTimersByTimeAsync(600);

			expect(bound()).toBe('3');
		});

		it('does not capture the pointer, so a press dragged off the button ends as a native one does', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0 } });
			const capture = vi.fn();
			(plus() as HTMLButtonElement & { setPointerCapture: (id: number) => void }).setPointerCapture = capture;

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true, pointerId: 7 });

			expect(capture).not.toHaveBeenCalled();
		});

		it('stops on pointer cancel', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0 } });

			await fireEvent.pointerDown(minus(), { button: 0, isPrimary: true });
			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await fireEvent.pointerCancel(window);
			await vi.advanceTimersByTimeAsync(2000);

			expect(bound()).toBe('0');
		});

		it('does not repeat with autorepeat off', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0, autorepeat: false } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(2000);

			expect(bound()).toBe('0');
		});

		it('ignores a secondary button and a second finger', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 0 } });

			await fireEvent.pointerDown(plus(), { button: 2, isPrimary: true });
			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: false });
			await vi.advanceTimersByTimeAsync(2000);

			expect(bound()).toBe('0');
		});

		it('stops repeating when unmounted', async () => {
			vi.useFakeTimers();
			const { unmount } = render(StepperWrapper, { props: { initial: 0 } });

			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			unmount();

			expect(vi.getTimerCount()).toBe(0);
		});
	});

	describe('keyboard', () => {
		it.each([
			['ArrowUp', 5, '6'],
			['ArrowDown', 5, '4'],
			['PageUp', 5, '15'],
			['PageDown', 15, '5'],
			['Home', 5, '0'],
			['End', 5, '20']
		])('%s from %i gives %s', async (key, initial, expected) => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial, max: 20, onchange } });

			await fireEvent.keyDown(spin(), { key });

			expect(bound()).toBe(expected);
			expect(onchange).toHaveBeenCalledWith(Number(expected));
		});

		it('takes the keys it handles from the page', () => {
			render(StepperWrapper, {});

			const event = new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true });
			spin().dispatchEvent(event);

			expect(event.defaultPrevented).toBe(true);
		});

		it('leaves other keys alone', async () => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { onchange } });

			const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
			spin().dispatchEvent(event);
			await fireEvent.keyDown(spin(), { key: 'Tab' });

			expect(event.defaultPrevented).toBe(false);
			expect(onchange).not.toHaveBeenCalled();
		});

		it('does not report a key that changes nothing', async () => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 0, onchange } });

			await fireEvent.keyDown(spin(), { key: 'ArrowDown' });
			await fireEvent.keyDown(spin(), { key: 'Home' });

			expect(onchange).not.toHaveBeenCalled();
		});

		it('wraps with the arrows when it wraps', async () => {
			render(StepperWrapper, { props: { initial: 0, max: 5, wraps: true } });

			await fireEvent.keyDown(spin(), { key: 'ArrowDown' });

			expect(bound()).toBe('5');
		});
	});

	describe('disabled', () => {
		it('takes the spin button out of the Tab order, marks it, and disables both buttons', () => {
			const { container } = render(StepperWrapper, { props: { disabled: true } });

			expect(spin()).not.toHaveAttribute('tabindex');
			expect(spin()).toHaveAttribute('aria-disabled', 'true');
			expect(minus()).toBeDisabled();
			expect(plus()).toBeDisabled();
			expect(container.querySelector('.stepper')).toHaveClass('is-disabled');
		});

		it('ignores keys, scripted clicks and holds', async () => {
			vi.useFakeTimers();
			const onchange = vi.fn();
			render(StepperWrapper, { props: { disabled: true, onchange } });

			await fireEvent.keyDown(spin(), { key: 'ArrowUp' });
			plus().disabled = false;
			await fireEvent.click(plus());
			await fireEvent.pointerDown(plus(), { button: 0, isPrimary: true });
			await vi.advanceTimersByTimeAsync(2000);

			expect(bound()).toBe('2');
			expect(onchange).not.toHaveBeenCalled();
		});

		it('is not marked disabled when enabled', () => {
			render(StepperWrapper, {});

			expect(spin()).not.toHaveAttribute('aria-disabled');
		});
	});

	describe('forms', () => {
		it('sends the value under its name from a hidden input', () => {
			render(StepperWrapper, { props: { initial: 3, name: 'guests' } });

			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([['guests', '3']]);
		});

		it('sends the shown value, clamped to the bounds', () => {
			render(StepperWrapper, { props: { initial: 150, max: 100, name: 'n' } });

			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([['n', '100']]);
		});

		it('sends nothing while disabled, as a disabled control does not submit', () => {
			const { container } = render(StepperWrapper, { props: { initial: 4, name: 'dis', disabled: true } });

			expect(container.querySelector('input[type="hidden"]')).toBeDisabled();
			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([]);
		});

		it('sends nothing without a name', () => {
			const { container } = render(StepperWrapper, {});

			expect(container.querySelector('input')).toBeNull();
		});

		it('goes back to its first value on form reset', async () => {
			vi.useFakeTimers();
			render(StepperWrapper, { props: { initial: 3, name: 'guests' } });
			await fireEvent.click(plus());
			await fireEvent.click(plus());

			(screen.getByTestId('form') as HTMLFormElement).reset();
			await vi.advanceTimersByTimeAsync(0);

			expect(bound()).toBe('3');
			expect(spin()).toHaveAttribute('aria-valuenow', '3');
			expect([...new FormData(screen.getByTestId('form') as HTMLFormElement).entries()]).toEqual([['guests', '3']]);
		});
	});

	describe('a bound value outside the bounds', () => {
		it.each([
			['End', '100'],
			['ArrowUp', '100'],
			['Home', '0']
		])('is written back clamped on %s', async (key, expected) => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 150, max: 100, onchange } });

			await fireEvent.keyDown(spin(), { key });

			expect(bound()).toBe(expected);
			expect(onchange).toHaveBeenCalledWith(Number(expected));
		});

		it('does not report a key that leaves an in-bounds value as it was', async () => {
			const onchange = vi.fn();
			render(StepperWrapper, { props: { initial: 100, max: 100, onchange } });

			await fireEvent.keyDown(spin(), { key: 'End' });

			expect(onchange).not.toHaveBeenCalled();
		});
	});

	describe('developer misuse', () => {
		it('warns about an empty label', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			render(Stepper, { props: { label: '' } });

			expect(warn).toHaveBeenCalledWith('[glasslikeui] Stepper: the label is empty, so the control has no accessible name.');
		});
	});

	describe(`fuzz (seed ${FUZZ_SEED})`, () => {
		it('never leaves the bounds, however the keys are pressed', async () => {
			const keys = fc.array(fc.constantFrom('ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'), { maxLength: 12 });
			await fc.assert(
				fc.asyncProperty(fc.integer({ min: -20, max: 20 }), fc.integer({ min: 0, max: 30 }), keys, fc.boolean(), async (min, span, pressed, wraps) => {
					const { unmount } = render(StepperWrapper, { props: { initial: min, min, max: min + span, wraps } });
					const el = screen.getByRole('spinbutton', { hidden: true });
					for (const key of pressed) await fireEvent.keyDown(el, { key });
					const value = Number(screen.getByTestId('bound-value').textContent);
					unmount();
					return value >= min && value <= min + span;
				}),
				{ seed: FUZZ_SEED, numRuns: 40 }
			);
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('gives each button a touch target of at least 44 by 44', () => {
			const button = declarationsOf(rules, '.stepper-button')!;
			expect(button['height']).toBe('44px');
			expect(parseFloat(button['width']!)).toBeGreaterThanOrEqual(44);
		});

		it('follows the glass tone, else the theme text', () => {
			expect(declarationsOf(rules, '.stepper')!['color']).toBe('var(--glass-fg, var(--color-text))');
		});

		it('fills the capsule with the token, the wash on toned glass, else the theme fill', () => {
			expect(declarationsOf(rules, '.stepper-buttons')!['background']).toBe(
				'var(--glass-stepper-fill, var(--glass-fg-wash, var(--_fill)))'
			);
		});

		it('draws the shared focus ring on the capsule while the spin button has focus', () => {
			const selector = ':where(.stepper-value:focus-visible + .stepper-buttons)';
			const ring = declarationsOf(rules, selector)!;
			expect(ring['outline']).toBe(
				'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))'
			);
			expect(ring['outline-offset']).toBe('var(--glass-focus-ring-offset, 2px)');
			expect(specificity(selector)).toBe(0);
		});

		it('animates the press with the reduced motion aware token', () => {
			expect(declarationsOf(rules, '.stepper-button::before')!['transition']).toBe('background-color var(--transition-fast)');
		});

		it('darkens the edge under more contrast', () => {
			const edge = 'color-mix(in srgb, currentColor 60%, transparent)';
			expect(declarationsOf(rules, '.stepper', '@media (prefers-contrast: more)')!['--_edge']).toBe(edge);
			expect(declarationsOf(rules, ":where(:root[data-contrast='more']) .stepper")!['--_edge']).toBe(edge);
		});

		it('draws the capsule and divider in system colours under forced colours', () => {
			const FC = '@media (forced-colors: active)';
			expect(declarationsOf(rules, '.stepper-buttons', FC)!['border']).toBe('1px solid CanvasText');
			expect(declarationsOf(rules, '.stepper-divider', FC)!['background']).toBe('CanvasText');
			expect(declarationsOf(rules, '.stepper-button:disabled', FC)!['color']).toBe('GrayText');
		});

		it('uses tabular figures so the value does not jump as it changes', () => {
			expect(declarationsOf(rules, '.stepper-value')!['font-variant-numeric']).toBe('tabular-nums');
		});

		it('keeps the value on one line, cutting it short only once the label is down to its longest word', () => {
			expect(declarationsOf(rules, '.stepper-value')).toMatchObject({
				flex: '0 1 auto',
				'min-width': '2ch',
				overflow: 'hidden',
				'white-space': 'nowrap',
				'text-overflow': 'ellipsis'
			});
			expect(declarationsOf(rules, '.stepper-value')!['max-width']).toBeUndefined();
			// The stepper itself never grows past its container.
			expect(declarationsOf(rules, '.stepper')).toMatchObject({ 'max-width': '100%', 'box-sizing': 'border-box' });
			// The label gives way first, and only to its longest word.
			expect(declarationsOf(rules, '.stepper-label')).toEqual({ flex: '1 1000 auto' });
		});
	});
});
