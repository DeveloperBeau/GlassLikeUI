/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import fc from 'fast-check';
import { detachComponentStyles, scaledTimeout } from '../helpers/fuzzBudget';
import ToggleWrapper from '../wrappers/ToggleWrapper.svelte';
import source from '../../src/lib/components/interactive/Toggle.svelte?raw';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';

const FUZZ_SEED = 20261203;

const sw = () => screen.getByRole('switch', { hidden: true }) as HTMLInputElement;
const toggle = (container: HTMLElement) => container.querySelector('.toggle') as HTMLLabelElement;
const thumb = (container: HTMLElement) => container.querySelector('.toggle-thumb') as HTMLElement;
const bound = () => screen.getByTestId('bound-value').textContent;
/** Where a dragged knob sits, from the off end. Empty while it is not dragged. */
const offset = (container: HTMLElement) => thumb(container).style.getPropertyValue('--_offset');

async function down(target: Element, x: number, button = 0, isPrimary = true) {
	await fireEvent.pointerDown(target, { clientX: x, button, isPrimary });
}
/** Lets the task the pointerup ran in finish. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
async function moveTo(x: number) {
	await fireEvent.pointerMove(window, { clientX: x });
}
async function up() {
	await fireEvent.pointerUp(window);
}

/** A whole drag on the switch, ending in the click the browser sends after it. */
async function drag(target: Element, dx: number) {
	await down(target, 100);
	await moveTo(100 + dx);
	await up();
	await fireEvent.click(target);
}

describe('Toggle knob', () => {
	describe('solid', () => {
		it('keeps a solid knob when asked for, with no glass class', () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'solid' } });

			expect(toggle(container)).not.toHaveClass('is-glass-knob');
		});

		it('does not press or drag the solid knob', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'solid', onchange } });

			await down(sw(), 100);
			expect(toggle(container)).not.toHaveClass('is-pressed');
			await moveTo(140);
			expect(thumb(container).getAttribute('style')).toBeNull();
			await up();

			expect(onchange).not.toHaveBeenCalled();
		});

		it('still flips on the click that ends a pointer move, as before', async () => {
			render(ToggleWrapper, { props: { knob: 'solid' } });

			await drag(sw(), 40);

			expect(sw().checked).toBe(true);
		});
	});

	describe('glass', () => {
		it('marks the toggle so the knob can turn to glass', () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass' } });

			expect(toggle(container)).toHaveClass('is-glass-knob');
		});

		it('gives the default switch the glass knob', () => {
			const { container } = render(ToggleWrapper, {});

			expect(toggle(container)).toHaveClass('is-glass-knob');
		});

		it('turns the knob to glass while pressed, and back on release', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass' } });

			await down(sw(), 100);
			expect(toggle(container)).toHaveClass('is-pressed');

			await up();
			expect(toggle(container)).not.toHaveClass('is-pressed');
		});

		it('lets go on pointercancel without changing the value', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await down(sw(), 100);
			await moveTo(140);
			await fireEvent(window, new PointerEvent('pointercancel'));

			expect(toggle(container)).not.toHaveClass('is-pressed');
			expect(toggle(container)).not.toHaveClass('is-dragging');
			expect(onchange).not.toHaveBeenCalled();
			expect(sw().checked).toBe(false);
		});

		it('shows the side the knob is on while dragged, and the value again on release', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', initial: true } });
			expect(toggle(container).dataset.dragSide).toBeUndefined();

			await down(sw(), 100);
			await moveTo(94);
			expect(toggle(container).dataset.dragSide).toBe('on');
			await moveTo(85);
			expect(toggle(container).dataset.dragSide).toBe('off');
			expect(sw().checked).toBe(true);
			expect(sw()).toHaveAttribute('aria-checked', 'true');
			await moveTo(95);
			expect(toggle(container).dataset.dragSide).toBe('on');
			await moveTo(80);

			await up();
			expect(toggle(container).dataset.dragSide).toBeUndefined();
			expect(sw().checked).toBe(false);
		});

		it('drops the dragged side on pointercancel', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', initial: true } });

			await down(sw(), 100);
			await moveTo(80);
			expect(toggle(container).dataset.dragSide).toBe('off');
			await fireEvent(window, new PointerEvent('pointercancel'));

			expect(toggle(container).dataset.dragSide).toBeUndefined();
			expect(sw().checked).toBe(true);
		});

		it('ignores a press with a button other than the main one', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass' } });

			await down(sw(), 100, 2);

			expect(toggle(container)).not.toHaveClass('is-pressed');
		});

		it('ignores a second finger, which is not the primary pointer', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass' } });

			await down(sw(), 100, 0, false);

			expect(toggle(container)).not.toHaveClass('is-pressed');
		});

		it('ignores a second pointer moving and lifting mid-drag', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true, pointerId: 1 });
			await fireEvent.pointerMove(window, { clientX: 108, pointerId: 1 });
			expect(offset(container)).toBe('8px');

			// A second finger moves far right, then lifts and cancels.
			await fireEvent.pointerMove(window, { clientX: 400, pointerId: 2 });
			expect(offset(container)).toBe('8px');
			await fireEvent.pointerUp(window, { pointerId: 2 });
			await fireEvent(window, new PointerEvent('pointercancel', { pointerId: 2 }));
			expect(toggle(container)).toHaveClass('is-dragging');
			expect(onchange).not.toHaveBeenCalled();

			// The first finger lets go short of the middle: the switch stays off.
			await fireEvent.pointerUp(window, { pointerId: 1 });
			expect(toggle(container)).not.toHaveClass('is-pressed');
			expect(sw().checked).toBe(false);
			expect(onchange).not.toHaveBeenCalled();
		});

		it('still answers a keyboard click after a drag let go off the label', async () => {
			const onchange = vi.fn();
			render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			// Let go off the label: the browser sends no click.
			await down(sw(), 100);
			await moveTo(120);
			await up();
			expect(sw().checked).toBe(true);
			await nextTask();

			// Space on a focused checkbox is a click with detail 0.
			await fireEvent.click(sw(), { detail: 0 });

			expect(sw().checked).toBe(false);
			expect(onchange.mock.calls).toEqual([[true], [false]]);
		});

		it('ignores pointer moves and releases with no press', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await moveTo(140);
			await up();

			expect(toggle(container)).not.toHaveClass('is-dragging');
			expect(onchange).not.toHaveBeenCalled();
		});

		it('still flips on a plain click, a tap with no drag', async () => {
			const onchange = vi.fn();
			render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await down(sw(), 100);
			await moveTo(103);
			await up();
			await fireEvent.click(sw());

			expect(sw().checked).toBe(true);
			expect(onchange).toHaveBeenCalledTimes(1);
			expect(onchange).toHaveBeenCalledWith(true);
		});

		it('moves the knob with the pointer once past the slop', async () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'glass' } });

			await down(sw(), 100);
			await moveTo(104);
			expect(thumb(container).getAttribute('style')).toBeNull();

			await moveTo(108);
			expect(toggle(container)).toHaveClass('is-dragging');
			expect(offset(container)).toBe('8px');

			await moveTo(400);
			expect(offset(container)).toBe('22px');
		});

		it('turns on when dragged past the middle, exactly once', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await drag(sw(), 15);

			expect(sw().checked).toBe(true);
			expect(sw()).toHaveAttribute('aria-checked', 'true');
			expect(bound()).toBe('true');
			expect(onchange.mock.calls).toEqual([[true]]);
			expect(thumb(container).getAttribute('style')).toBeNull();
		});

		it('turns off when an on switch is dragged back past the middle', async () => {
			const onchange = vi.fn();
			render(ToggleWrapper, { props: { knob: 'glass', initial: true, onchange } });

			await drag(sw(), -15);

			expect(sw().checked).toBe(false);
			expect(onchange.mock.calls).toEqual([[false]]);
		});

		it('stays as it was when the drag ends on the same side', async () => {
			const onchange = vi.fn();
			render(ToggleWrapper, { props: { knob: 'glass', onchange } });

			await drag(sw(), 8);

			expect(sw().checked).toBe(false);
			expect(onchange).not.toHaveBeenCalled();
		});

		it('swallows the click that ends a drag started on the label text', async () => {
			render(ToggleWrapper, { props: { knob: 'glass' } });

			await drag(screen.getByText('Wi-Fi'), 15);

			expect(sw().checked).toBe(true);
		});

		it('lets the next click through after a drag', async () => {
			render(ToggleWrapper, { props: { knob: 'glass' } });

			await drag(sw(), 15);
			await fireEvent.click(sw());

			expect(sw().checked).toBe(false);
		});

		it('does not press or drag a disabled switch', async () => {
			const onchange = vi.fn();
			const { container } = render(ToggleWrapper, { props: { knob: 'glass', disabled: true, onchange } });

			await drag(sw(), 15);

			expect(toggle(container)).not.toHaveClass('is-pressed');
			expect(sw().checked).toBe(false);
			expect(onchange).not.toHaveBeenCalled();
		});

		it('removes its window listeners when unmounted', () => {
			const remove = vi.spyOn(window, 'removeEventListener');
			const { unmount } = render(ToggleWrapper, { props: { knob: 'glass' } });

			unmount();

			expect(remove.mock.calls.map(([type]) => type)).toEqual(
				expect.arrayContaining(['pointermove', 'pointerup', 'pointercancel'])
			);
			remove.mockRestore();
		});

		it('drops a press under way when switched back to the solid knob', async () => {
			const { container, rerender } = render(ToggleWrapper, { props: { knob: 'glass' } });
			await down(sw(), 100);

			await rerender({ knob: 'solid' });

			expect(toggle(container)).not.toHaveClass('is-pressed');
			expect(toggle(container)).not.toHaveClass('is-glass-knob');
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// A drag ends on the side the knob was let go on, reports only a real
		// change, and the click after it never flips the switch back.
		// Each press reads the switch's direction, which no library rule sets
		// (noDirectionRule.test.ts holds that), so the runs leave the component
		// styles out of jsdom's cascade.
		it('ends every drag on the side it was let go on', async () => {
			const restoreStyles = detachComponentStyles();
			try {
				await fc.assert(
					fc.asyncProperty(fc.boolean(), fc.integer({ min: -60, max: 60 }), async (initial, dx) => {
						const onchange = vi.fn();
						const { unmount } = render(ToggleWrapper, { props: { knob: 'glass', initial, onchange } });
						await drag(sw(), dx);
						// Hand checked: a drag of 4px or less is a tap, which the click flips.
						// Off starts at 0px and on at 22px, so the middle is crossed at 11px either way.
						const tap = Math.abs(dx) <= 4;
						const expected = tap ? !initial : initial ? dx > -11 : dx > 11;
						expect(sw().checked).toBe(expected);
						expect(onchange).toHaveBeenCalledTimes(expected === initial ? 0 : 1);
						unmount();
					}),
					{ seed: FUZZ_SEED, numRuns: 60 }
				);
			} finally {
				restoreStyles();
			}
		}, scaledTimeout(700));
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('keeps a sideways touch drag on the glass knob from becoming a pan', () => {
			expect(declarationsOf(rules, '.toggle.is-glass-knob')!['touch-action']).toBe('pan-y');
		});

		it('leaves touch handling of a solid knob to the browser', () => {
			expect(declarationsOf(rules, '.toggle')!['touch-action']).toBeUndefined();
		});

		it('rests the knob as a solid white capsule', () => {
			const resting = declarationsOf(rules, '.toggle-thumb')!;
			expect(resting['background']).toBe('#ffffff');
			expect(resting['border-radius']).toBe('var(--glass-radius-full)');
			expect(resting['scale']).toBeUndefined();
		});

		it('widens the pressed glass knob into see-through glass', () => {
			const pressed = declarationsOf(rules, '.toggle.is-glass-knob.is-pressed .toggle-thumb')!;
			expect(pressed['scale']).toBe('var(--_lens-scale)');
			expect(pressed['background']).toBe('rgba(255, 255, 255, 0.16)');
			expect(pressed['backdrop-filter']).toContain('blur(1px)');
		});

		it('animates the glass knob with the reduced motion aware token', () => {
			const knob = declarationsOf(rules, '.toggle.is-glass-knob .toggle-thumb')!;
			expect(knob['transition']).toContain('scale var(--transition-fast)');
		});

		it('does not animate the position of a dragged knob', () => {
			const dragging = declarationsOf(rules, '.toggle.is-glass-knob.is-dragging .toggle-thumb')!;
			expect(dragging['transition']).not.toContain('inset-inline-start');
			expect(dragging['transition']).not.toContain('transform');
		});

		it('fills the track of a dragged knob for the side it is on, over the value', () => {
			const checked = specificity('.toggle-input:checked ~ .toggle-track');
			const off = declarationsOf(rules, ".toggle[data-drag-side='off'] .toggle-input ~ .toggle-track")!;
			const on = declarationsOf(rules, ".toggle[data-drag-side='on'] .toggle-input ~ .toggle-track")!;
			expect(off['background']).toBe('var(--_track-off)');
			expect(on['background']).toBe(declarationsOf(rules, '.toggle-input:checked ~ .toggle-track')!['background']);
			expect(specificity(".toggle[data-drag-side='off'] .toggle-input ~ .toggle-track")).toBeGreaterThan(checked);
		});

		it('draws a dragged switch in the system colours of the side the knob is on, under forced colours', () => {
			const at = '@media (forced-colors: active)';
			const track = (side: string) => declarationsOf(rules, `.toggle[data-drag-side='${side}'] .toggle-input ~ .toggle-track`, at)!;
			const knob = (side: string) =>
				declarationsOf(rules, `.toggle[data-drag-side='${side}'] .toggle-input ~ .toggle-track .toggle-thumb`, at)!;
			expect(track('off')).toMatchObject({ background: 'Canvas', 'border-color': 'CanvasText' });
			expect(knob('off')['background']).toBe('CanvasText');
			expect(track('on')).toMatchObject({ background: 'Highlight', 'border-color': 'Highlight' });
			expect(knob('on')['background']).toBe('HighlightText');
		});

		it('keeps the pressed knob solid under reduced transparency', () => {
			const media = declarationsOf(
				rules,
				'.toggle.is-glass-knob.is-pressed .toggle-thumb',
				'@media (prefers-reduced-transparency: reduce)'
			)!;
			expect(media['background']).toBe('#ffffff');
			expect(media['backdrop-filter']).toBe('none');
			const attribute = declarationsOf(
				rules,
				":where([data-reduced-transparency='true']) .toggle.is-glass-knob.is-pressed .toggle-thumb"
			)!;
			expect(attribute['background']).toBe('#ffffff');
			expect(attribute['backdrop-filter']).toBe('none');
		});
	});
});
