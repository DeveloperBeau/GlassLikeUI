/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import SegmentedControlWrapper from '../wrappers/SegmentedControlWrapper.svelte';
import segmentedSource from '../../src/lib/components/interactive/SegmentedControl.svelte?raw';
import sliderSource from '../../src/lib/components/interactive/Slider.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over, worstContrast } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * In iOS 26 the segmented control's thumb turns into Liquid Glass while it is
 * held or dragged, as the slider knob does (WWDC25 284 and 323). Dragging it
 * across the control moves the selection, which is committed on release.
 */

const thumb = () => document.querySelector('.segmented-thumb')!;
const radio = (name: string) => screen.getByRole('radio', { name });
const bound = () => screen.getByTestId('bound-value').textContent;

/** Lays the segments out 100px apart from x = 0, as jsdom does not. */
function layOut() {
	screen.getAllByRole('radio').forEach((el, i) => {
		el.getBoundingClientRect = () =>
			({ left: i * 100, right: i * 100 + 100, top: 0, bottom: 32, width: 100, height: 32, x: i * 100, y: 0 }) as DOMRect;
		Object.defineProperty(el, 'offsetLeft', { configurable: true, value: i * 100 });
		Object.defineProperty(el, 'offsetWidth', { configurable: true, value: 100 });
	});
}

/** Waits, bounded, for the thumb to sit over the segment that starts at `x`. */
async function thumbAt(x: number) {
	await vi.waitFor(() => expect(thumb().getAttribute('style')).toContain(`translateX(${x}px)`), { timeout: 1000 });
}

describe('SegmentedControl lens', () => {
	it('turns the thumb into a lens while the selected segment is held', async () => {
		render(SegmentedControlWrapper);
		expect(thumb()).not.toHaveClass('is-lens');
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		expect(thumb()).toHaveClass('is-lens');
		await fireEvent.pointerUp(window, { button: 0, clientX: 50 });
		expect(thumb()).not.toHaveClass('is-lens');
	});

	it('leaves the thumb alone when another segment is pressed', async () => {
		render(SegmentedControlWrapper);
		await fireEvent.pointerDown(radio('Week'), { button: 0, clientX: 150 });
		expect(thumb()).not.toHaveClass('is-lens');
	});

	it('ignores a press with a button other than the main one', async () => {
		render(SegmentedControlWrapper);
		await fireEvent.pointerDown(radio('Day'), { button: 2, clientX: 50 });
		expect(thumb()).not.toHaveClass('is-lens');
	});

	it('does nothing in a disabled control', async () => {
		render(SegmentedControlWrapper, { props: { disabled: true } });
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		expect(thumb()).not.toHaveClass('is-lens');
	});

	it('moves the selection to where the thumb is dropped, once', async () => {
		const onchange = vi.fn();
		render(SegmentedControlWrapper, { props: { onchange } });
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		await fireEvent.pointerMove(window, { clientX: 150 });
		await fireEvent.pointerMove(window, { clientX: 250 });
		expect(onchange).not.toHaveBeenCalled();
		expect(bound()).toBe('day');
		await fireEvent.pointerUp(window, { clientX: 250 });
		expect(bound()).toBe('month');
		expect(onchange).toHaveBeenCalledTimes(1);
		expect(onchange).toHaveBeenCalledWith('month');
		expect(radio('Month')).toHaveAttribute('aria-checked', 'true');
	});

	it('keeps the thumb on the last segment it can take when dragged over a disabled one', async () => {
		render(SegmentedControlWrapper, {
			props: {
				segments: [
					{ value: 'day', label: 'Day' },
					{ value: 'week', label: 'Week', disabled: true },
					{ value: 'month', label: 'Month' }
				]
			}
		});
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		await fireEvent.pointerMove(window, { clientX: 150 });
		expect(thumb()).toHaveClass('is-lens');
		await thumbAt(0);
		await fireEvent.pointerMove(window, { clientX: 250 });
		await thumbAt(200);
		await fireEvent.pointerUp(window, { clientX: 250 });
		expect(bound()).toBe('month');
	});

	it('puts the selection back when the drag is cancelled', async () => {
		const onchange = vi.fn();
		render(SegmentedControlWrapper, { props: { onchange } });
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		await fireEvent.pointerMove(window, { clientX: 250 });
		expect(thumb()).toHaveClass('is-lens');
		await thumbAt(200);
		await fireEvent.pointerCancel(window);
		expect(thumb()).not.toHaveClass('is-lens');
		await thumbAt(0);
		expect(bound()).toBe('day');
		expect(onchange).not.toHaveBeenCalled();
	});

	it('captures the pointer, so a release outside the window still ends the drag', async () => {
		render(SegmentedControlWrapper);
		const capture = vi.fn();
		radio('Day').setPointerCapture = capture;
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 7 });
		expect(capture).toHaveBeenCalledWith(7);
	});

	it('ends the drag without a change when the capture is lost', async () => {
		const onchange = vi.fn();
		render(SegmentedControlWrapper, { props: { onchange } });
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 7 });
		await fireEvent.pointerMove(window, { clientX: 250, pointerId: 7 });
		await fireEvent(radio('Day'), Object.assign(new Event('lostpointercapture'), { pointerId: 7 }));
		expect(thumb()).not.toHaveClass('is-lens');
		// A later hover and release do nothing.
		await fireEvent.pointerMove(window, { clientX: 150, pointerId: 7 });
		await fireEvent.pointerUp(window, { clientX: 150, pointerId: 7 });
		expect(bound()).toBe('day');
		expect(onchange).not.toHaveBeenCalled();
	});

	it('ends the drag, changing nothing, when a mouse moves with no button down', async () => {
		const onchange = vi.fn();
		render(SegmentedControlWrapper, { props: { onchange } });
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 1, pointerType: 'mouse', buttons: 1 });
		await fireEvent.pointerMove(window, { clientX: 250, pointerId: 1, pointerType: 'mouse', buttons: 1 });
		expect(thumb()).toHaveClass('is-lens');
		// The release happened outside the window and never reached the page.
		await fireEvent.pointerMove(window, { clientX: 150, pointerId: 1, pointerType: 'mouse', buttons: 0 });
		expect(thumb()).not.toHaveClass('is-lens');
		await fireEvent.pointerUp(window, { clientX: 150, pointerId: 1, pointerType: 'mouse' });
		expect(bound()).toBe('day');
		expect(onchange).not.toHaveBeenCalled();
	});

	it('keeps dragging when a finger moves, whatever its buttons say', async () => {
		render(SegmentedControlWrapper);
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 3, pointerType: 'touch' });
		await fireEvent.pointerMove(window, { clientX: 250, pointerId: 3, pointerType: 'touch', buttons: 0 });
		await fireEvent.pointerUp(window, { clientX: 250, pointerId: 3, pointerType: 'touch' });
		expect(bound()).toBe('month');
	});

	it('starts over when the dragging pointer presses again after a missed release', async () => {
		render(SegmentedControlWrapper);
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 1 });
		await fireEvent.pointerMove(window, { clientX: 250, pointerId: 1 });
		// Pressed again on Day with no release in between: a fresh press, not a drop.
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 1 });
		await fireEvent.pointerUp(window, { clientX: 50, pointerId: 1 });
		expect(bound()).toBe('day');
		expect(thumb()).not.toHaveClass('is-lens');
	});

	it('keeps the drag when another pointer loses its capture', async () => {
		render(SegmentedControlWrapper);
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 7 });
		await fireEvent(radio('Day'), Object.assign(new Event('lostpointercapture'), { pointerId: 8 }));
		expect(thumb()).toHaveClass('is-lens');
	});

	it('follows only the pointer that started the drag', async () => {
		const onchange = vi.fn();
		render(SegmentedControlWrapper, { props: { onchange } });
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50, pointerId: 1 });
		// A second finger presses and drags: it neither starts nor steers a drag.
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 60, pointerId: 2 });
		await fireEvent.pointerMove(window, { clientX: 250, pointerId: 2 });
		await thumbAt(0);
		await fireEvent.pointerUp(window, { clientX: 250, pointerId: 2 });
		expect(thumb()).toHaveClass('is-lens');
		expect(onchange).not.toHaveBeenCalled();
		// The first finger still drives it.
		await fireEvent.pointerMove(window, { clientX: 150, pointerId: 1 });
		await thumbAt(100);
		await fireEvent.pointerUp(window, { clientX: 150, pointerId: 1 });
		expect(bound()).toBe('week');
		expect(onchange).toHaveBeenCalledTimes(1);
	});

	it('does not let the click that ends a drag undo the drop', async () => {
		render(SegmentedControlWrapper);
		layOut();
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		await fireEvent.pointerMove(window, { clientX: 250 });
		await fireEvent.pointerUp(window, { clientX: 250 });
		// With the capture, the click lands on the segment the drag started on.
		await fireEvent.click(radio('Day'));
		expect(bound()).toBe('month');
		// The next task's click is a real one.
		await new Promise((resolve) => setTimeout(resolve, 0));
		await fireEvent.click(radio('Day'));
		expect(bound()).toBe('day');
	});

	it('lets a plain click on the held segment through', async () => {
		render(SegmentedControlWrapper);
		await fireEvent.pointerDown(radio('Day'), { button: 0, clientX: 50 });
		await fireEvent.pointerUp(window, { clientX: 50 });
		await fireEvent.click(radio('Week'));
		expect(bound()).toBe('week');
	});

	it('ignores pointer moves when nothing is held', async () => {
		render(SegmentedControlWrapper);
		layOut();
		await fireEvent.pointerMove(window, { clientX: 250 });
		await fireEvent.pointerUp(window, { clientX: 250 });
		expect(bound()).toBe('day');
	});
});

describe('SegmentedControl lens styles', () => {
	const rules = componentRules(segmentedSource);
	const lens = () => declarationsOf(rules, '.segmented-thumb.is-lens')!;
	const sliderLens = declarationsOf(componentRules(sliderSource), '.slider.is-pressed .slider-knob')!;

	it('is see-through glass with the slider lens rim', () => {
		expect(lens()['backdrop-filter']).toBe(sliderLens['backdrop-filter']);
		expect(lens()['-webkit-backdrop-filter']).toBe(sliderLens['-webkit-backdrop-filter']);
		expect(lens()['box-shadow']).toBe(sliderLens['box-shadow']);
		expect(colour(lens().background!, { '--_thumb': '#636366' }).alpha).toBeLessThan(1);
	});

	it('grows a little, and not under reduced motion', () => {
		expect(lens().scale).toMatch(/^1\.\d+ 1\.\d+$/);
		expect(declarationsOf(rules, '.segmented-thumb.is-lens', '@media (prefers-reduced-motion: reduce)')?.scale).toBe('none');
		expect(declarationsOf(rules, ":where([data-reduced-motion='true']) .segmented-thumb.is-lens")?.scale).toBe('none');
	});

	it('stays solid under reduced transparency', () => {
		for (const d of [
			declarationsOf(rules, '.segmented-thumb.is-lens', '@media (prefers-reduced-transparency: reduce)'),
			declarationsOf(rules, ":where([data-reduced-transparency='true']) .segmented-thumb.is-lens")
		]) {
			expect(d?.background).toBe('var(--_thumb)');
			expect(d?.['backdrop-filter']).toBe('none');
		}
	});

	// The label on the lens holds 4.5:1 with the lens over the track over a
	// white, black and mid grey page, in both themes, with no help from the blur.
	const PAGES: Rgb[] = [
		[255, 255, 255],
		[0, 0, 0],
		[128, 128, 128]
	];
	it.each([
		['dark', '#636366', 'rgba(118, 118, 128, 0.24)', '#f5f5f7'],
		['light', '#ffffff', 'rgba(118, 118, 128, 0.12)', '#1d1d1f']
	] as const)('keeps the %s label at 4.5:1 on the lens', (_theme, thumbColour, track, ink) => {
		const fill = colour(lens().background!, { '--_thumb': thumbColour });
		const behind = PAGES.map((page) => over(colour(track), page));
		expect(worstContrast(colour(ink), fill, behind)).toBeGreaterThanOrEqual(4.5);
	});
});
