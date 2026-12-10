/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import ToggleWrapper from '../wrappers/ToggleWrapper.svelte';
import source from '../../src/lib/components/interactive/Toggle.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, hex, type Rgb } from '../helpers/contrast';

const sw = () => screen.getByRole('switch', { hidden: true }) as HTMLInputElement;
const toggle = (container: HTMLElement) => container.querySelector('.toggle') as HTMLLabelElement;
const thumb = (container: HTMLElement) => container.querySelector('.toggle-thumb') as HTMLElement;
const offset = (container: HTMLElement) => thumb(container).style.getPropertyValue('--_offset');

const rules = componentRules(source);
const decl = (selector: string, at: string | null = null) => declarationsOf(rules, selector, at);

const LIGHT = ":where(:root[data-theme='light']) .toggle";
const MORE = '@media (prefers-contrast: more)';
const FORCED = '@media (forced-colors: active)';
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
// The page each theme is drawn on: the iOS grouped list background.
const PAGE = { dark: BLACK, light: WHITE };

describe('Toggle appearance', () => {
	describe('the default, the iOS 26 switch', () => {
		it('draws the glass switch when no appearance is given', () => {
			const { container } = render(ToggleWrapper, {});

			expect(toggle(container)).toHaveAttribute('data-appearance', 'glass');
		});

		it('gives the default switch the glass knob, which presses into a lens', async () => {
			const { container } = render(ToggleWrapper, {});

			expect(toggle(container)).toHaveClass('is-glass-knob');
			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			expect(toggle(container)).toHaveClass('is-pressed');
		});

		it('drags the knob 22px, the full travel of the 63px track', async () => {
			const { container } = render(ToggleWrapper, {});

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 400 });

			expect(offset(container)).toBe('22px');
		});

		it('turns on only past the middle of the longer track, 11px', async () => {
			const onchange = vi.fn();
			render(ToggleWrapper, { props: { onchange } });

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 111 });
			await fireEvent.pointerUp(window);
			expect(sw().checked).toBe(false);

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 112 });
			await fireEvent.pointerUp(window);
			expect(sw().checked).toBe(true);
			expect(onchange.mock.calls).toEqual([[true]]);
		});

		it('can still keep a solid knob on the glass switch', () => {
			const { container } = render(ToggleWrapper, { props: { knob: 'solid' } });

			expect(toggle(container)).toHaveAttribute('data-appearance', 'glass');
			expect(toggle(container)).not.toHaveClass('is-glass-knob');
		});

		it('falls back to the glass switch for an appearance it does not know', () => {
			const { container } = render(ToggleWrapper, {
				props: { appearance: 'retro' as unknown as 'classic' }
			});

			expect(toggle(container)).toHaveAttribute('data-appearance', 'glass');
			expect(toggle(container)).toHaveClass('is-glass-knob');
		});
	});

	describe('classic, the switch before iOS 26', () => {
		it('marks the toggle classic and keeps the solid knob, as the old default', () => {
			const { container } = render(ToggleWrapper, { props: { appearance: 'classic' } });

			expect(toggle(container)).toHaveAttribute('data-appearance', 'classic');
			expect(toggle(container)).not.toHaveClass('is-glass-knob');
		});

		it('drags a glass knob on the classic track only its 20px', async () => {
			const { container } = render(ToggleWrapper, { props: { appearance: 'classic', knob: 'glass' } });

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 400 });

			expect(offset(container)).toBe('20px');
		});
	});

	describe('right to left', () => {
		function renderRtl(props: Record<string, unknown> = {}) {
			const host = document.createElement('div');
			host.setAttribute('dir', 'rtl');
			host.style.direction = 'rtl';
			document.body.appendChild(host);
			const result = render(ToggleWrapper, { props, target: host });
			return { ...result, host };
		}

		it('turns on when the knob is dragged to the left, where on is', async () => {
			const onchange = vi.fn();
			const { container, host } = renderRtl({ onchange });

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 85 });
			expect(offset(container)).toBe('15px');
			await fireEvent.pointerUp(window);

			expect(sw().checked).toBe(true);
			expect(onchange.mock.calls).toEqual([[true]]);
			host.remove();
		});

		it('does not move the knob when dragged to the right from off', async () => {
			const { container, host } = renderRtl();

			await fireEvent.pointerDown(sw(), { clientX: 100, button: 0, isPrimary: true });
			await fireEvent.pointerMove(window, { clientX: 140 });
			expect(offset(container)).toBe('0px');
			await fireEvent.pointerUp(window);

			expect(sw().checked).toBe(false);
			host.remove();
		});
	});

	describe('styles', () => {
		const px = (v: string | undefined) => v;

		it('sizes the glass track 63 by 28 with a 37 by 24 capsule knob, 2px in', () => {
			const base = decl('.toggle')!;
			expect(px(base['--_track-width'])).toBe('63px');
			expect(px(base['--_track-height'])).toBe('28px');
			expect(px(base['--_knob-width'])).toBe('37px');
			expect(px(base['--_knob-height'])).toBe('24px');
			expect(px(base['--_inset'])).toBe('2px');
		});

		it('keeps the classic track at 51 by 31 with a round 27px knob', () => {
			const classic = decl(".toggle[data-appearance='classic']")!;
			expect(classic['--_track-width']).toBe('51px');
			expect(classic['--_track-height']).toBe('31px');
			expect(classic['--_knob-width']).toBe('27px');
			expect(classic['--_knob-height']).toBe('27px');
		});

		it('draws the track and the native input at the track size', () => {
			for (const selector of ['.toggle-track', '.toggle-input']) {
				expect(decl(selector)!['width']).toBe('var(--_track-width)');
				expect(decl(selector)!['height']).toBe('var(--_track-height)');
			}
		});

		it('draws the knob as a capsule of the knob size', () => {
			const knob = decl('.toggle-thumb')!;
			expect(knob['width']).toBe('var(--_knob-width)');
			expect(knob['height']).toBe('var(--_knob-height)');
			expect(knob['border-radius']).toBe('var(--glass-radius-full)');
			expect(knob['background']).toBe('#ffffff');
		});

		it('places the knob from the leading edge, so it mirrors under right to left', () => {
			const knob = decl('.toggle-thumb')!;
			expect(knob['inset-inline-start']).toBe('var(--_inset)');
			expect(knob['left']).toBeUndefined();
			expect(decl('.toggle-input:checked ~ .toggle-track .toggle-thumb')!['inset-inline-start']).toBe(
				'calc(var(--_inset) + var(--_track-width) - var(--_knob-width) - 2 * var(--_inset))'
			);
		});

		it('slides the glass knob with the reduced motion aware spring', () => {
			expect(decl('.toggle')!['--_slide']).toBe('var(--transition-spring)');
			expect(decl('.toggle-thumb')!['transition']).toBe('inset-inline-start var(--_slide)');
			expect(decl('.toggle.is-glass-knob .toggle-thumb')!['transition']).toContain('inset-inline-start var(--_slide)');
		});

		it('draws the glass knob with a hairline shadow under the soft one', () => {
			expect(decl('.toggle')!['--_knob-shadow']).toBe('0 3px 8px rgba(0, 0, 0, 0.15), 0 0.5px 1px rgba(0, 0, 0, 0.1)');
			expect(decl('.toggle-thumb')!['box-shadow']).toBe('var(--_knob-shadow)');
		});

		it('keeps the classic knob shadow and its quick slide from before iOS 26', () => {
			// The release before this change: one soft shadow and --transition-fast.
			const classic = decl(".toggle[data-appearance='classic']")!;
			expect(classic['--_knob-shadow']).toBe('0 3px 8px rgba(0, 0, 0, 0.15)');
			expect(classic['--_slide']).toBe('var(--transition-fast)');
		});

		it('follows the pointer while dragged, above the checked position, with no lag', () => {
			const dragging = decl('.toggle.is-dragging .toggle-input ~ .toggle-track .toggle-thumb')!;
			expect(dragging['inset-inline-start']).toBe('calc(var(--_inset) + var(--_offset))');
			expect(decl('.toggle.is-glass-knob.is-dragging .toggle-thumb')!['transition']).not.toContain(
				'inset-inline-start'
			);
		});

		it('widens the pressed knob into the UIKit lens, 58 by 38.33 from 37 by 24', () => {
			expect(decl('.toggle')!['--_lens-scale']).toBe('1.57 1.6');
			expect(decl(".toggle[data-appearance='classic']")!['--_lens-scale']).toBe('1.4 1.2');
			expect(decl('.toggle.is-glass-knob.is-pressed .toggle-thumb')!['scale']).toBe('var(--_lens-scale)');
		});

		it('spills the pressed lens about 5px past each edge of the track, as on iOS 26', () => {
			const [sx, sy] = decl('.toggle')!['--_lens-scale']!.split(' ').map(Number) as [number, number];
			const base = decl('.toggle')!;
			const knob = { w: parseFloat(base['--_knob-width']!), h: parseFloat(base['--_knob-height']!) };
			const trackHeight = parseFloat(base['--_track-height']!);
			// Hand measured: _knobBoundsPressed: is 58 by 38.33 in UIKit.
			expect(knob.w * sx).toBeCloseTo(58, 0);
			expect(knob.h * sy).toBeCloseTo(38.33, 0);
			expect((knob.h * sy - trackHeight) / 2).toBeCloseTo(5, 0);
		});

		it('fills the off track with the iOS 26 tertiary label grey in each theme', () => {
			expect(decl('.toggle-track')!['background']).toBe('var(--_track-off)');
			expect(decl('.toggle')!['--_track-off']).toBe('var(--glass-track, rgba(235, 235, 245, 0.3))');
			expect(decl(LIGHT)!['--_track-off']).toBe('var(--glass-track, rgba(60, 60, 67, 0.3))');
			expect(decl(".toggle[data-appearance='classic']")!['--_track-off']).toBe(
				'var(--glass-track, rgba(120, 120, 128, 0.32))'
			);
		});

		it('colours the label with the glass tone, falling back to the theme text', () => {
			// Unset until the adaptive tone lands, so the label keeps --color-text.
			expect(decl('.toggle')!['color']).toBe('var(--glass-fg, var(--color-text))');
		});

		it('keeps the accent on fill a page can change', () => {
			expect(decl('.toggle-input:checked ~ .toggle-track')!['background']).toBe('var(--_track-on)');
			expect(decl('.toggle')!['--_track-on']).toBe('var(--glass-track-checked, var(--color-accent))');
		});
	});

	describe('contrast', () => {
		const knob = colour('#ffffff');
		const accent = colour('#0071e3');
		const track = (expression: string, page: Rgb) => over(colour(expression), page);

		it('holds 3:1 between the white knob and the default accent fill', () => {
			expect(contrast(knob.rgb, accent.rgb)).toBeGreaterThanOrEqual(3);
		});

		it('holds 3:1 between the knob and the off track in the dark theme', () => {
			const off = decl('.toggle')!['--_track-off']!;
			expect(contrast(knob.rgb, track(off, PAGE.dark))).toBeGreaterThanOrEqual(3);
		});

		it('holds 3:1 for the off track against the page and the knob under more contrast, in both themes', () => {
			const dark = decl('.toggle[data-appearance]', MORE)!['--_track-off']!;
			const light = decl(":where(:root[data-theme='light']) .toggle[data-appearance]", MORE)!['--_track-off']!;
			for (const [expression, page] of [
				[dark, PAGE.dark],
				[light, PAGE.light]
			] as const) {
				const fill = track(expression, page);
				expect(contrast(fill, page)).toBeGreaterThanOrEqual(3);
				expect(contrast(knob.rgb, fill)).toBeGreaterThanOrEqual(3);
			}
		});

		it('applies the same more contrast track through the data-contrast fallback', () => {
			expect(decl(":where(:root[data-contrast='more']) .toggle[data-appearance]")!['--_track-off']).toBe(
				decl('.toggle[data-appearance]', MORE)!['--_track-off']
			);
			expect(
				decl(":where(:root[data-theme='light'][data-contrast='more']) .toggle[data-appearance]")!['--_track-off']
			).toBe(decl(":where(:root[data-theme='light']) .toggle[data-appearance]", MORE)!['--_track-off']);
		});

		it('copies the iOS light off track, under 3:1 on white, so the knob place carries the state', () => {
			// tertiaryLabelColor resolved in the iOS 26.5 simulator, over white: #c5c5c7.
			const off = track(decl(LIGHT)!['--_track-off']!, PAGE.light);
			expect(off.map(Math.round)).toEqual([197, 197, 199]);
			expect(contrast(off, WHITE)).toBeCloseTo(contrast(hex('#c5c5c7'), WHITE), 1);
			expect(contrast(off, WHITE)).toBeLessThan(3);
		});
	});

	describe('forced colours', () => {
		it('draws the track and knob in system colours', () => {
			expect(decl('.toggle-track', FORCED)!['background']).toBe('Canvas');
			expect(decl('.toggle-track', FORCED)!['border']).toBe('1px solid CanvasText');
			expect(decl('.toggle-input:checked ~ .toggle-track', FORCED)!['background']).toBe('Highlight');
			for (const selector of ['.toggle-thumb', '.toggle.is-glass-knob.is-pressed .toggle-thumb']) {
				const knob = decl(selector, FORCED)!;
				expect(knob['background']).toBe('CanvasText');
				expect(knob['backdrop-filter']).toBe('none');
				expect(knob['forced-color-adjust']).toBe('none');
			}
			expect(decl('.toggle-input:checked ~ .toggle-track .toggle-thumb', FORCED)!['background']).toBe(
				'HighlightText'
			);
		});

		it('greys a disabled switch out with GrayText and does not dim it', () => {
			expect(decl('.toggle.is-disabled', FORCED)!['opacity']).toBe('1');
			// Heavier than the checked rules, so a checked disabled switch is grey too.
			const track = decl('.toggle.is-disabled .toggle-input ~ .toggle-track', FORCED)!;
			expect(track['background']).toBe('Canvas');
			expect(track['border-color']).toBe('GrayText');
			expect(decl('.toggle.is-disabled .toggle-input ~ .toggle-track .toggle-thumb', FORCED)!['background']).toBe(
				'GrayText'
			);
		});

		it('draws the focus ring in Highlight, as the parts opt out of forced colours', () => {
			expect(decl(':where(.toggle-input:focus-visible ~ .toggle-track)', FORCED)!['outline-color']).toBe(
				'Highlight'
			);
		});
	});
});
