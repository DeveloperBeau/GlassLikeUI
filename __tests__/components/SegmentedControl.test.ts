/// <reference types="vite/client" />
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import fc from 'fast-check';
import { detachComponentStyles, scaledTimeout } from '../helpers/fuzzBudget';
import SegmentedControlWrapper from '../wrappers/SegmentedControlWrapper.svelte';
import source from '../../src/lib/components/interactive/SegmentedControl.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { contrast, hex } from '../helpers/contrast';

const FUZZ_SEED = 20261203;

const group = () => screen.getByRole('radiogroup');
const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLButtonElement;
const radios = () => screen.getAllByRole('radio', { hidden: true }) as HTMLButtonElement[];
const bound = () => screen.getByTestId('bound-value').textContent;

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('SegmentedControl', () => {
	describe('semantics', () => {
		it('is a radio group named by its label', () => {
			render(SegmentedControlWrapper, { props: { label: 'Time range' } });

			expect(screen.getByRole('radiogroup', { name: 'Time range' })).toBeInTheDocument();
		});

		it('renders one radio per segment, named by the segment label', () => {
			render(SegmentedControlWrapper, {});

			expect(radios().map((r) => r.textContent?.trim())).toEqual(['Day', 'Week', 'Month']);
			expect(radio('Week')).toBeInTheDocument();
		});

		it('checks the segment that matches the value, and only that one', () => {
			render(SegmentedControlWrapper, { props: { initial: 'week' } });

			expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
		});

		it('checks nothing when the value matches no segment', () => {
			render(SegmentedControlWrapper, { props: { initial: 'year' } });

			expect(radios().every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
		});

		it('names an icon-only segment from its label and hides the icon', () => {
			render(SegmentedControlWrapper, { props: { withIcon: true } });

			const month = radio('Month');
			expect(month).toHaveAttribute('aria-label', 'Month');
			expect(month.querySelector('.segmented-label')).toBeNull();
			expect(screen.getByTestId('segment-icon').parentElement).toHaveAttribute('aria-hidden', 'true');
		});

		it('hides the sliding thumb from assistive technology', () => {
			const { container } = render(SegmentedControlWrapper, {});

			expect(container.querySelector('.segmented-thumb')).toHaveAttribute('aria-hidden', 'true');
		});

		it('applies a custom class alongside its own', () => {
			render(SegmentedControlWrapper, { props: { class: 'mine' } });

			expect(group()).toHaveClass('segmented');
			expect(group()).toHaveClass('mine');
		});
	});

	describe('pointer', () => {
		it('selects a segment when it is clicked', async () => {
			render(SegmentedControlWrapper, {});

			await fireEvent.click(radio('Month'));

			expect(radio('Month')).toHaveAttribute('aria-checked', 'true');
			expect(radio('Day')).toHaveAttribute('aria-checked', 'false');
		});

		it('writes the new value through the binding', async () => {
			render(SegmentedControlWrapper, {});

			await fireEvent.click(radio('Week'));

			expect(bound()).toBe('week');
		});

		it('calls onchange once with the new value', async () => {
			const onchange = vi.fn();
			render(SegmentedControlWrapper, { props: { onchange } });

			await fireEvent.click(radio('Week'));

			expect(onchange).toHaveBeenCalledTimes(1);
			expect(onchange).toHaveBeenCalledWith('week');
		});

		it('does not call onchange when the selected segment is clicked again', async () => {
			const onchange = vi.fn();
			render(SegmentedControlWrapper, { props: { onchange } });

			await fireEvent.click(radio('Day'));

			expect(onchange).not.toHaveBeenCalled();
		});

		it('follows a value set from outside', async () => {
			render(SegmentedControlWrapper, {});

			await fireEvent.click(screen.getByTestId('set-week'));

			expect(radio('Week')).toHaveAttribute('aria-checked', 'true');
		});
	});

	describe('keyboard', () => {
		it('has one tab stop, on the selected segment', () => {
			render(SegmentedControlWrapper, { props: { initial: 'week' } });

			expect(radios().map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
		});

		it('puts the tab stop on the first segment when nothing is selected', () => {
			render(SegmentedControlWrapper, { props: { initial: undefined } });

			expect(radios().map((r) => r.tabIndex)).toEqual([0, -1, -1]);
		});

		it('selects and focuses the next segment on ArrowRight', async () => {
			const onchange = vi.fn();
			render(SegmentedControlWrapper, { props: { onchange } });
			radio('Day').focus();

			await fireEvent.keyDown(radio('Day'), { key: 'ArrowRight' });
			await tick();

			expect(radio('Week')).toHaveFocus();
			expect(radio('Week')).toHaveAttribute('aria-checked', 'true');
			expect(radio('Week').tabIndex).toBe(0);
			expect(onchange).toHaveBeenCalledWith('week');
		});

		it('wraps to the last segment on ArrowLeft from the first', async () => {
			render(SegmentedControlWrapper, {});
			radio('Day').focus();

			await fireEvent.keyDown(radio('Day'), { key: 'ArrowLeft' });
			await tick();

			expect(radio('Month')).toHaveFocus();
			expect(bound()).toBe('month');
		});

		it('moves on ArrowDown and ArrowUp as well', async () => {
			render(SegmentedControlWrapper, {});
			radio('Day').focus();

			await fireEvent.keyDown(radio('Day'), { key: 'ArrowDown' });
			await tick();
			expect(bound()).toBe('week');

			await fireEvent.keyDown(radio('Week'), { key: 'ArrowUp' });
			await tick();
			expect(bound()).toBe('day');
		});

		it('swaps the horizontal arrows under dir="rtl"', async () => {
			render(SegmentedControlWrapper, { props: { dir: 'rtl' } });
			radio('Day').focus();

			await fireEvent.keyDown(radio('Day'), { key: 'ArrowLeft' });
			await tick();

			expect(radio('Week')).toHaveFocus();
		});

		it('stops the page scrolling on an arrow it handles', async () => {
			render(SegmentedControlWrapper, {});
			const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });

			radio('Day').dispatchEvent(event);

			expect(event.defaultPrevented).toBe(true);
		});

		it('leaves keys it does not handle alone', async () => {
			render(SegmentedControlWrapper, {});
			const event = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });

			radio('Week').dispatchEvent(event);

			expect(event.defaultPrevented).toBe(false);
			expect(bound()).toBe('day');
		});

		it('ignores a key press on the group itself', async () => {
			render(SegmentedControlWrapper, {});

			await fireEvent.keyDown(group(), { key: 'ArrowRight' });

			expect(bound()).toBe('day');
		});

		it('uses native buttons, so Space and Enter select the focused segment', () => {
			render(SegmentedControlWrapper, {});

			expect(radios().every((r) => r.tagName === 'BUTTON' && r.type === 'button')).toBe(true);
		});
	});

	describe('disabled', () => {
		const withDisabledWeek = [
			{ value: 'day', label: 'Day' },
			{ value: 'week', label: 'Week', disabled: true },
			{ value: 'month', label: 'Month' }
		];

		it('disables a single segment', () => {
			render(SegmentedControlWrapper, { props: { segments: withDisabledWeek } });

			expect(radio('Week')).toBeDisabled();
			expect(radio('Day')).not.toBeDisabled();
		});

		it('does not select a disabled segment that receives a click', async () => {
			const onchange = vi.fn();
			render(SegmentedControlWrapper, { props: { segments: withDisabledWeek, onchange } });

			// A programmatic click reaches the handler even on a disabled button.
			radio('Week').disabled = false;
			await fireEvent.click(radio('Week'));

			expect(bound()).toBe('day');
			expect(onchange).not.toHaveBeenCalled();
		});

		it('skips a disabled segment with the arrow keys', async () => {
			render(SegmentedControlWrapper, { props: { segments: withDisabledWeek } });
			radio('Day').focus();

			await fireEvent.keyDown(radio('Day'), { key: 'ArrowRight' });
			await tick();

			expect(radio('Month')).toHaveFocus();
			expect(bound()).toBe('month');
		});

		it('disables every segment and leaves the tab order when the control is disabled', () => {
			render(SegmentedControlWrapper, { props: { disabled: true } });

			expect(radios().every((r) => r.disabled && r.tabIndex === -1)).toBe(true);
			expect(group()).toHaveAttribute('aria-disabled', 'true');
			expect(group()).toHaveClass('is-disabled');
		});

		it('does not mark an enabled control aria-disabled', () => {
			render(SegmentedControlWrapper, {});

			expect(group()).not.toHaveAttribute('aria-disabled');
		});
	});

	describe('thumb', () => {
		it('slides under the selected segment once measured', async () => {
			vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
				callback(0);
				return 1;
			});
			const { container } = render(SegmentedControlWrapper, {});
			const [, week] = radios();
			Object.defineProperty(week, 'offsetLeft', { value: 80, configurable: true });
			Object.defineProperty(week, 'offsetWidth', { value: 70, configurable: true });

			await fireEvent.click(week!);
			await tick();

			const thumb = container.querySelector<HTMLElement>('.segmented-thumb')!;
			expect(thumb).toHaveClass('ready');
			expect(thumb.style.transform).toBe('translateX(80px)');
			expect(thumb.style.width).toBe('70px');
		});

		it('turns on its slide only a frame after the first measurement', async () => {
			const frames: FrameRequestCallback[] = [];
			vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
			vi.stubGlobal('cancelAnimationFrame', () => {});
			const { container } = render(SegmentedControlWrapper, {});
			const thumb = container.querySelector<HTMLElement>('.segmented-thumb')!;
			await tick();

			// Mount measures straight away: placed, but not yet animating.
			expect(thumb).toHaveClass('ready');
			expect(thumb).not.toHaveClass('animates');

			// The next frame comes after that position was painted.
			while (frames.length) frames.shift()!(0);
			await tick();
			expect(thumb).toHaveClass('animates');
		});

		it('never animates where there are no animation frames', async () => {
			vi.stubGlobal('requestAnimationFrame', undefined);
			const { container } = render(SegmentedControlWrapper, {});
			await tick();

			expect(container.querySelector('.segmented-thumb')).not.toHaveClass('animates');
		});

		it('hides when nothing is selected', async () => {
			vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
				callback(0);
				return 1;
			});
			const { container } = render(SegmentedControlWrapper, { props: { initial: 'year' } });
			await tick();

			expect(container.querySelector('.segmented-thumb')).not.toHaveClass('ready');
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// Any sequence of arrows and clicks leaves exactly one checked radio, the
		// one the binding names, and that radio holds the only tab stop.
		// Every arrow key reads the group's direction, which no library rule sets
		// (noDirectionRule.test.ts holds that), so the runs leave the component
		// styles out of jsdom's cascade.
		it('keeps aria-checked, the tab stop and the binding in agreement', async () => {
			const step = fc.oneof(
				fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'Enter').map((key) => ({ key })),
				fc.integer({ min: 0, max: 2 }).map((click) => ({ click }))
			);
			const restoreStyles = detachComponentStyles();
			try {
				await fc.assert(
					fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
						const { unmount } = render(SegmentedControlWrapper, {});
						for (const s of steps) {
							const checked = radios().find((r) => r.getAttribute('aria-checked') === 'true')!;
							if ('key' in s) await fireEvent.keyDown(checked, { key: s.key });
							else await fireEvent.click(radios()[s.click]!);
							await tick();
						}
						const all = radios();
						const checked = all.filter((r) => r.getAttribute('aria-checked') === 'true');
						expect(checked).toHaveLength(1);
						expect(checked[0]!.tabIndex).toBe(0);
						expect(all.filter((r) => r.tabIndex === 0)).toHaveLength(1);
						expect(checked[0]!.textContent?.trim().toLowerCase()).toBe(bound());
						unmount();
					}),
					{ seed: FUZZ_SEED, numRuns: 40 }
				);
			} finally {
				restoreStyles();
			}
		}, scaledTimeout(800));
	});

	describe('styles', () => {
		const rules = componentRules(source);

		it('does not animate the thumb before its first position is painted', () => {
			expect(declarationsOf(rules, '.segmented-thumb')!['transition']).toBeUndefined();
		});

		it('slides the thumb with the reduced motion aware spring token', () => {
			const thumb = declarationsOf(rules, '.segmented-thumb.animates')!;
			expect(thumb['transition']).toContain('transform var(--transition-spring)');
			expect(thumb['transition']).toContain('width var(--transition-spring)');
		});

		it('blurs behind the track with the transparency aware tokens', () => {
			expect(declarationsOf(rules, '.segmented')!['backdrop-filter']).toContain('var(--glass-blur');
		});

		it('drops the blur and the see-through track under reduced transparency', () => {
			const media = declarationsOf(rules, '.segmented', '@media (prefers-reduced-transparency: reduce)')!;
			expect(media['backdrop-filter']).toBe('none');
			expect(media['--_track']).toContain('#3a3a3c');
			const attribute = declarationsOf(rules, ":where([data-reduced-transparency='true']) .segmented")!;
			expect(attribute['backdrop-filter']).toBe('none');
		});

		it('keeps the backdrop filter on when transparency is allowed', () => {
			expect(declarationsOf(rules, '.segmented')!['backdrop-filter']).not.toBe('none');
		});

		it('draws the shared focus ring on each segment', () => {
			const ring = declarationsOf(rules, ':where(.segmented-item:focus-visible)')!;
			expect(ring['outline']).toContain('--glass-focus-ring-color');
		});

		// WCAG 2.2 AA 1.4.3: the default label colours on the default thumb.
		it('holds 4.5:1 for the selected label in both themes', () => {
			expect(declarationsOf(rules, '.segmented')!['--_thumb']).toBe('var(--glass-segmented-thumb, #636366)');
			expect(declarationsOf(rules, ":where(:root[data-theme='light']) .segmented")!['--_thumb']).toBe(
				'var(--glass-segmented-thumb, #ffffff)'
			);
			expect(contrast(hex('#f5f5f7'), hex('#636366'))).toBeGreaterThanOrEqual(4.5);
			expect(contrast(hex('#1d1d1f'), hex('#ffffff'))).toBeGreaterThanOrEqual(4.5);
		});

		it('holds 4.5:1 for labels on the solid reduced transparency track', () => {
			expect(contrast(hex('#f5f5f7'), hex('#3a3a3c'))).toBeGreaterThanOrEqual(4.5);
			expect(contrast(hex('#1d1d1f'), hex('#e3e3e8'))).toBeGreaterThanOrEqual(4.5);
		});
	});
});
