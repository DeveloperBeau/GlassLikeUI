/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import fc from 'fast-check';
import Slider from '../../src/lib/components/interactive/Slider.svelte';
import SliderWrapper from '../wrappers/SliderWrapper.svelte';
import source from '../../src/lib/components/interactive/Slider.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

const FUZZ_SEED = 20261203;

const slider = () => screen.getByRole('slider') as HTMLInputElement;
const fuzzSlider = () => screen.getByRole('slider', { hidden: true }) as HTMLInputElement;
const bound = () => screen.getByTestId('bound-value').textContent;
const root = (container: HTMLElement) => container.querySelector('.slider') as HTMLElement;

/** Moves the native input to `to` the way a drag or a key press does. */
async function move(to: number | string, input = slider()) {
	input.value = String(to);
	await fireEvent.input(input);
}

async function commit(to: number | string, input = slider()) {
	await move(to, input);
	await fireEvent.change(input);
}

describe('Slider', () => {
	describe('semantics', () => {
		it('is a native range input with the slider role', () => {
			render(SliderWrapper, {});

			expect(slider().tagName).toBe('INPUT');
			expect(slider().type).toBe('range');
		});

		it('takes its accessible name from the label', () => {
			render(SliderWrapper, { props: { label: 'Brightness' } });

			expect(screen.getByRole('slider', { name: 'Brightness' })).toBeInTheDocument();
		});

		it('passes the bounds and step to the input, where they become aria values', () => {
			render(SliderWrapper, { props: { min: -10, max: 10, step: 0.5, initial: 2.5 } });

			expect(slider()).toHaveAttribute('min', '-10');
			expect(slider()).toHaveAttribute('max', '10');
			expect(slider()).toHaveAttribute('step', '0.5');
			expect(slider().value).toBe('2.5');
		});

		it('reads out the value text when given one', () => {
			render(SliderWrapper, { props: { initial: 40, valueText: (v: number) => `${v} percent` } });

			expect(slider()).toHaveAttribute('aria-valuetext', '40 percent');
		});

		it('updates the value text as the value changes', async () => {
			render(SliderWrapper, { props: { valueText: (v: number) => `${v} percent` } });

			await move(65);

			expect(slider()).toHaveAttribute('aria-valuetext', '65 percent');
		});

		it('has no value text unless asked', () => {
			render(SliderWrapper, {});

			expect(slider()).not.toHaveAttribute('aria-valuetext');
		});

		it('hides the drawn track and knob from assistive technology', () => {
			const { container } = render(SliderWrapper, {});

			expect(container.querySelector('.slider-track')).toHaveAttribute('aria-hidden', 'true');
			expect(container.querySelector('.slider-knob')).toHaveAttribute('aria-hidden', 'true');
		});

		it('applies a custom class alongside its own', () => {
			const { container } = render(SliderWrapper, { props: { class: 'mine' } });

			expect(root(container)).toHaveClass('slider');
			expect(root(container)).toHaveClass('mine');
		});
	});

	describe('value', () => {
		it('starts at the bound value', () => {
			render(SliderWrapper, { props: { initial: 30 } });

			expect(slider().value).toBe('30');
		});

		it('starts at the midpoint with no value, as a native slider does', () => {
			render(Slider, { props: { label: 'Level', min: 0, max: 10 } });

			expect(slider().value).toBe('5');
		});

		it('shows a value outside the bounds at the nearest bound', () => {
			render(SliderWrapper, { props: { initial: 250 } });

			expect(slider().value).toBe('100');
		});

		it('writes a moved value through the binding', async () => {
			render(SliderWrapper, {});

			await move(72);

			expect(bound()).toBe('72');
		});

		it('follows a value set from outside', async () => {
			render(SliderWrapper, {});

			await fireEvent.click(screen.getByTestId('set-75'));

			expect(slider().value).toBe('75');
		});

		it('calls oninput on every move and onchange once on commit', async () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(SliderWrapper, { props: { oninput, onchange } });

			await move(41);
			await move(42);
			await fireEvent.change(slider());

			expect(oninput.mock.calls).toEqual([[41], [42]]);
			expect(onchange.mock.calls).toEqual([[42]]);
		});

		it('does not report on render', () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(SliderWrapper, { props: { oninput, onchange } });

			expect(oninput).not.toHaveBeenCalled();
			expect(onchange).not.toHaveBeenCalled();
		});

		it('works without handlers', async () => {
			render(SliderWrapper, {});

			await commit(10);

			expect(bound()).toBe('10');
		});

		it('reports the settled value for a decimal step', async () => {
			const onchange = vi.fn();
			render(SliderWrapper, { props: { min: 0, max: 1, step: 0.1, initial: 0.5, onchange } });

			await commit(0.30000000000000004);

			expect(onchange).toHaveBeenCalledWith(0.3);
			expect(bound()).toBe('0.3');
		});
	});

	describe('fill and knob', () => {
		it('places the knob and the fill by the fraction of the track', async () => {
			const { container } = render(SliderWrapper, { props: { min: 0, max: 200, initial: 50 } });

			expect(root(container).style.getPropertyValue('--_fraction')).toBe('0.25');

			await move(150);

			expect(root(container).style.getPropertyValue('--_fraction')).toBe('0.75');
		});

		it('sits at the start when the bounds meet', () => {
			const { container } = render(SliderWrapper, { props: { min: 5, max: 5, initial: 5 } });

			expect(root(container).style.getPropertyValue('--_fraction')).toBe('0');
		});
	});

	describe('pressed knob', () => {
		it('turns to glass while the pointer is down and back when it comes up', async () => {
			const { container } = render(SliderWrapper, {});

			await fireEvent.pointerDown(slider());
			expect(root(container)).toHaveClass('is-pressed');

			await fireEvent.pointerUp(window);
			expect(root(container)).not.toHaveClass('is-pressed');
		});

		it('lets go when the pointer is cancelled', async () => {
			const { container } = render(SliderWrapper, {});

			await fireEvent.pointerDown(slider());
			await fireEvent(window, new Event('pointercancel'));

			expect(root(container)).not.toHaveClass('is-pressed');
		});

		it('lets go when the input loses pointer capture', async () => {
			const { container } = render(SliderWrapper, {});

			await fireEvent.pointerDown(slider());
			await fireEvent(slider(), new Event('lostpointercapture'));

			expect(root(container)).not.toHaveClass('is-pressed');
		});

		it('does not press a disabled slider', async () => {
			const { container } = render(SliderWrapper, { props: { disabled: true } });

			await fireEvent.pointerDown(slider());

			expect(root(container)).not.toHaveClass('is-pressed');
		});

		it('stops listening on the window once unmounted', async () => {
			const remove = vi.spyOn(window, 'removeEventListener');
			const { unmount } = render(SliderWrapper, {});

			unmount();

			expect(remove.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(['pointerup', 'pointercancel']));
			remove.mockRestore();
		});
	});

	describe('disabled', () => {
		it('disables the input and dims the control', () => {
			const { container } = render(SliderWrapper, { props: { disabled: true } });

			expect(slider()).toBeDisabled();
			expect(root(container)).toHaveClass('is-disabled');
		});

		it('ignores a programmatic input or change and restores the shown value', async () => {
			const oninput = vi.fn();
			const onchange = vi.fn();
			render(SliderWrapper, { props: { disabled: true, initial: 40, oninput, onchange } });

			await commit(90);

			expect(slider().value).toBe('40');
			expect(bound()).toBe('40');
			expect(oninput).not.toHaveBeenCalled();
			expect(onchange).not.toHaveBeenCalled();
		});
	});

	describe('keyboard', () => {
		// The arrow keys, Page Up and Down, Home and End come from the platform's
		// range input, which jsdom does not run. Assert the element that grants them.
		it('uses a native range input so the platform handles the keys', () => {
			render(SliderWrapper, {});

			expect(slider().type).toBe('range');
			expect(slider().tabIndex).toBe(0);
		});

		it('is reachable by keyboard', () => {
			render(SliderWrapper, {});

			slider().focus();

			expect(slider()).toHaveFocus();
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// Whatever the input reports, the binding and the handlers only ever see a
		// value inside the bounds and on a step.
		it('never reports a value off the bounds or off a step', async () => {
			await fc.assert(
				fc.asyncProperty(
					fc.integer({ min: -50, max: 50 }),
					fc.integer({ min: 1, max: 100 }),
					fc.constantFrom(1, 2, 5, 10),
					fc.array(fc.oneof(fc.double({ min: -500, max: 500, noNaN: true }), fc.constant('abc')), {
						minLength: 1,
						maxLength: 6
					}),
					async (min, span, step, moves) => {
						const seen: number[] = [];
						const { unmount } = render(SliderWrapper, {
							props: { min, max: min + span, step, initial: min, oninput: (v: number) => seen.push(v) }
						});
						for (const to of moves) await move(to, fuzzSlider());
						for (const v of seen) {
							expect(v).toBeGreaterThanOrEqual(min);
							expect(v).toBeLessThanOrEqual(min + span);
							expect((v - min) % step).toBe(0);
						}
						expect(seen).toHaveLength(moves.length);
						unmount();
					}
				),
				{ seed: FUZZ_SEED, numRuns: 40 }
			);
		});

		// A disabled slider reports nothing, however it is driven.
		it('never reports while disabled', async () => {
			await fc.assert(
				fc.asyncProperty(fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 6 }), async (moves) => {
					const onchange = vi.fn();
					const oninput = vi.fn();
					const { unmount } = render(SliderWrapper, { props: { disabled: true, oninput, onchange } });
					for (const to of moves) await commit(to, fuzzSlider());
					expect(oninput).not.toHaveBeenCalled();
					expect(onchange).not.toHaveBeenCalled();
					unmount();
				}),
				{ seed: FUZZ_SEED, numRuns: 30 }
			);
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('keeps the native input invisible over the drawn slider, on top for the pointer', () => {
			const input = declarationsOf(rules, '.slider-input')!;
			expect(input['opacity']).toBe('0');
			expect(input['position']).toBe('absolute');
			expect(input['z-index']).toBe('1');
		});

		it('sizes the native thumb to the drawn knob, so the pointer and the knob agree', () => {
			expect(declarationsOf(rules, '.slider-input::-webkit-slider-thumb')!['width']).toBe('var(--_knob-width)');
			expect(declarationsOf(rules, '.slider-input::-moz-range-thumb')!['width']).toBe('var(--_knob-width)');
		});

		it('places the knob and fill from the inline start, so they follow dir="rtl"', () => {
			expect(declarationsOf(rules, '.slider-knob')!['inset-inline-start']).toBe(
				'calc(var(--_fraction) * (100% - var(--_knob-width)))'
			);
			expect(declarationsOf(rules, '.slider-fill')!['inset-inline-start']).toBe('0');
		});

		it('fills with the accent unless the page sets its own fill', () => {
			expect(declarationsOf(rules, '.slider-fill')!['background']).toBe('var(--glass-slider-fill, var(--color-accent))');
		});

		const PRESSED = ['.slider.is-pressed .slider-knob', '.slider-input:active ~ .slider-knob'];

		it.each(PRESSED)('grows the pressed knob into see-through glass (%s)', (selector) => {
			const pressed = declarationsOf(rules, selector)!;
			expect(pressed['transform']).toBe('scale(1.5)');
			expect(pressed['background']).toBe('rgba(255, 255, 255, 0.16)');
			expect(pressed['backdrop-filter']).toContain('blur(1px)');
		});

		it('keeps the resting knob solid white', () => {
			const knob = declarationsOf(rules, '.slider-knob')!;
			expect(knob['background']).toBe('var(--glass-slider-knob, #ffffff)');
			expect(knob['backdrop-filter']).toBeUndefined();
		});

		it('animates the knob with the reduced motion aware token', () => {
			expect(declarationsOf(rules, '.slider-knob')!['transition']).toContain('transform var(--transition-fast)');
		});

		it.each(PRESSED)('keeps the pressed knob solid under reduced transparency (%s)', (selector) => {
			const media = declarationsOf(rules, selector, '@media (prefers-reduced-transparency: reduce)')!;
			expect(media['backdrop-filter']).toBe('none');
			expect(media['background']).toBe('var(--glass-slider-knob, #ffffff)');
			const attribute = declarationsOf(rules, `:where([data-reduced-transparency='true']) ${selector}`)!;
			expect(attribute['backdrop-filter']).toBe('none');
			expect(attribute['background']).toBe('var(--glass-slider-knob, #ffffff)');
		});

		describe('forced colours', () => {
			const FC = '@media (forced-colors: active)';

			it('outlines the track in the text colour', () => {
				expect(declarationsOf(rules, '.slider-track', FC)!['border']).toBe('1px solid CanvasText');
			});

			it('fills with Highlight', () => {
				const fill = declarationsOf(rules, '.slider-fill', FC)!;
				expect(fill['background']).toBe('Highlight');
				expect(fill['forced-color-adjust']).toBe('none');
			});

			it.each(['.slider-knob', ...PRESSED])('draws the knob in system colours with a border (%s)', (selector) => {
				const knob = declarationsOf(rules, selector, FC)!;
				expect(knob['background']).toBe('ButtonText');
				expect(knob['border']).toBe('2px solid CanvasText');
				expect(knob['backdrop-filter']).toBe('none');
				expect(knob['forced-color-adjust']).toBe('none');
			});

			it('draws a disabled slider in GrayText, not dimmed', () => {
				expect(declarationsOf(rules, '.slider.is-disabled .slider-track', FC)!['border-color']).toBe('GrayText');
				expect(declarationsOf(rules, '.slider.is-disabled .slider-fill', FC)!['background']).toBe('GrayText');
				expect(declarationsOf(rules, '.slider.is-disabled .slider-knob', FC)!['background']).toBe('GrayText');
				expect(declarationsOf(rules, '.slider.is-disabled', FC)!['opacity']).toBe('1');
			});

			it('draws the knob focus ring in Highlight, as the knob opts out of forced colours', () => {
				expect(declarationsOf(rules, ':where(.slider-input:focus-visible ~ .slider-knob)', FC)!['outline-color']).toBe(
					'Highlight'
				);
			});

			it('leaves the normal colours alone outside forced colours', () => {
				expect(declarationsOf(rules, '.slider-fill')!['background']).toBe('var(--glass-slider-fill, var(--color-accent))');
				expect(declarationsOf(rules, '.slider-knob')!['border']).toBeUndefined();
			});
		});

		it('draws the shared focus ring on the knob', () => {
			const ring = declarationsOf(rules, ':where(.slider-input:focus-visible ~ .slider-knob)')!;
			expect(ring['outline']).toContain('--glass-focus-ring-color');
		});
	});

	describe('tick marks', () => {
		const ticks = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.slider-tick')];

		it('draws none by default, so an existing slider looks as it did', () => {
			const { container } = render(SliderWrapper, { props: { step: 25 } });
			expect(ticks(container)).toHaveLength(0);
			expect(container.querySelector('.slider-ticks')).toBeNull();
		});

		it('draws one at every step for ticks, hidden from assistive technology', () => {
			const { container } = render(SliderWrapper, { props: { step: 25, ticks: true, initial: 50 } });
			expect(ticks(container).map((t) => t.style.getPropertyValue('--_tick'))).toEqual(['0', '0.25', '0.5', '0.75', '1']);
			expect(container.querySelector('.slider-ticks')).toHaveAttribute('aria-hidden', 'true');
			// The ticks under the fill are drawn in the fill's contrast colour.
			expect(ticks(container).map((t) => t.classList.contains('is-filled'))).toEqual([true, true, true, false, false]);
		});

		it('draws them at the values given', () => {
			const { container } = render(SliderWrapper, { props: { ticks: [0, 50, 100] } });
			expect(ticks(container).map((t) => t.style.getPropertyValue('--_tick'))).toEqual(['0', '0.5', '1']);
		});

		it('follows the value as it moves', async () => {
			const { container } = render(SliderWrapper, { props: { step: 50, ticks: true, initial: 0 } });
			expect(ticks(container).map((t) => t.classList.contains('is-filled'))).toEqual([true, false, false]);
			await move(100);
			expect(ticks(container).map((t) => t.classList.contains('is-filled'))).toEqual([true, true, true]);
		});

		it('places each tick under the knob centre at its value', () => {
			const tick = declarationsOf(componentRules(source), '.slider-tick');
			expect(tick?.['inset-inline-start']).toBe('calc(var(--_knob-width) / 2 + var(--_tick) * (100% - var(--_knob-width)))');
		});
	});

	describe('neutral value', () => {
		it('fills from the start by default, as before', () => {
			const { container } = render(SliderWrapper, { props: { initial: 30 } });
			expect(root(container)).not.toHaveClass('has-neutral');
			expect(root(container).style.getPropertyValue('--_fill-start')).toBe('');
		});

		it('fills from the neutral value to the knob, on either side', async () => {
			const { container } = render(SliderWrapper, { props: { min: -50, max: 50, initial: 30, neutralValue: 0 } });
			expect(root(container)).toHaveClass('has-neutral');
			expect(root(container).style.getPropertyValue('--_fill-start')).toBe('0.5');
			expect(root(container).style.getPropertyValue('--_fill-end')).toBe('0.8');
			await move(-20);
			expect(root(container).style.getPropertyValue('--_fill-start')).toBe('0.3');
			expect(root(container).style.getPropertyValue('--_fill-end')).toBe('0.5');
		});

		it('marks the ticks between the neutral value and the knob as filled', () => {
			const { container } = render(SliderWrapper, { props: { min: -50, max: 50, step: 25, initial: -25, ticks: true, neutralValue: 0 } });
			const filled = [...container.querySelectorAll('.slider-tick')].map((t) => t.classList.contains('is-filled'));
			expect(filled).toEqual([false, true, true, false, false]);
		});

		it('draws the fill between the two points, under the knob centres', () => {
			const fill = declarationsOf(componentRules(source), '.slider.has-neutral .slider-fill');
			expect(fill?.['inset-inline-start']).toBe('calc(var(--_knob-width) / 2 + var(--_fill-start) * (100% - var(--_knob-width)))');
			expect(fill?.width).toBe('calc((var(--_fill-end) - var(--_fill-start)) * (100% - var(--_knob-width)))');
		});

		it('keeps the value it reports: the neutral value only changes the drawing', async () => {
			const onchange = vi.fn();
			render(SliderWrapper, { props: { min: -50, max: 50, initial: 30, neutralValue: 0, onchange } });
			await commit(-10);
			expect(onchange).toHaveBeenCalledWith(-10);
			expect(bound()).toBe('-10');
		});
	});
});
