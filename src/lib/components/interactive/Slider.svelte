<script lang="ts">
	import { onMount } from 'svelte';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		sliderFillSpan,
		sliderFraction,
		sliderRange,
		sliderTickFractions,
		sliderValue
	} from '../../actions/sliderLogic';

	interface Props {
		/** Two-way bound value. Unset, the slider starts at the midpoint, as a native one does. */
		value?: number | undefined;
		/** The lowest value. */
		min?: number;
		/** The highest value. */
		max?: number;
		/** The distance between the values the slider can take. */
		step?: number;
		/** The accessible name of the slider. */
		label: string;
		/** Turns the value into the text assistive technology reads, such as "40 percent". */
		valueText?: ((value: number) => string) | undefined;
		disabled?: boolean;
		/** Called with each new value while the slider moves. */
		oninput?: ((value: number) => void) | undefined;
		/** Called with the value once the user lets go, or after a key press. */
		onchange?: ((value: number) => void) | undefined;
		/**
		 * Tick marks on the track, as iOS 26 draws them: `true` for one at every
		 * step (none past 51), or the values to mark. Off by default.
		 */
		ticks?: boolean | readonly number[] | undefined;
		/**
		 * The value the fill grows from, as SwiftUI's `neutralValue`: the fill
		 * runs from here to the knob, on either side. Unset, it runs from the start.
		 */
		neutralValue?: number | undefined;
		class?: string;
	}

	let {
		value = $bindable(),
		min = 0,
		max = 100,
		step = 1,
		label,
		valueText,
		disabled = false,
		oninput,
		onchange,
		ticks,
		neutralValue,
		class: className = ''
	}: Props = $props();

	const range = $derived(sliderRange(min, max, step));
	// What the native input under the slider settles on, which is what it reports.
	const shown = $derived(sliderValue(value ?? Number.NaN, range));
	const fraction = $derived(sliderFraction(shown, range));
	const fill = $derived(sliderFillSpan(shown, neutralValue, range));
	const hasNeutral = $derived(neutralValue !== undefined && !Number.isNaN(neutralValue));
	const tickFractions = $derived(sliderTickFractions(ticks, range));

	let pressed = $state(false);

	function read(event: Event): number | null {
		const input = event.currentTarget as HTMLInputElement;
		// A disabled control must never report a value the user could not set.
		// Browsers suppress the event; a programmatic dispatch does not.
		if (disabled) {
			input.value = String(shown);
			return null;
		}
		return sliderValue(Number(input.value), range);
	}

	function handleInput(event: Event) {
		const next = read(event);
		if (next === null) return;
		value = next;
		oninput?.(next);
	}

	function handleChange(event: Event) {
		const next = read(event);
		if (next === null) return;
		value = next;
		onchange?.(next);
	}

	function press() {
		if (!disabled) pressed = true;
	}

	function release() {
		pressed = false;
	}

	onMount(() => {
		// The pointer can come up anywhere on the page once a drag is under way.
		window.addEventListener('pointerup', release);
		window.addEventListener('pointercancel', release);
		return () => {
			window.removeEventListener('pointerup', release);
			window.removeEventListener('pointercancel', release);
		};
	});
</script>

<div
	class="slider {className}"
	class:is-disabled={disabled}
	class:is-pressed={pressed}
	class:has-neutral={hasNeutral}
	style:--_fraction={fraction}
	style:--_fill-start={hasNeutral ? fill.start : undefined}
	style:--_fill-end={hasNeutral ? fill.end : undefined}
>
	<input
		type="range"
		class="slider-input"
		min={range.min}
		max={range.max}
		step={range.step}
		value={shown}
		aria-label={label}
		aria-valuetext={valueText?.(shown)}
		{disabled}
		oninput={handleInput}
		onchange={handleChange}
		onpointerdown={press}
		onlostpointercapture={release}
		{@attach (input: HTMLInputElement) => fitFocusRing(input, (node) => node.parentElement?.querySelector('.slider-knob') ?? null)}
	/>
	<span class="slider-track" aria-hidden="true">
		<span class="slider-fill"></span>
		{#if tickFractions.length > 0}
			<span class="slider-ticks" aria-hidden="true">
				{#each tickFractions as tick (tick)}
					<span class="slider-tick" class:is-filled={tick >= fill.start && tick <= fill.end} style:--_tick={tick}></span>
				{/each}
			</span>
		{/if}
	</span>
	<span class="slider-knob" aria-hidden="true"></span>
</div>

<style>
	.slider {
		--_knob-width: 38px;
		--_knob-height: 24px;
		position: relative;
		/* Keeps the parts' z-index inside the slider, so a glass card holding
		   it can let a menu float in place (see cardIsolation). */
		isolation: isolate;
		display: block;
		width: 100%;
		min-width: 80px;
		height: 28px;
		touch-action: pan-y;
	}

	.slider.is-disabled {
		opacity: 0.5;
	}

	/* The native range input takes the pointer, the keys and the semantics. It is
	   invisible, and its thumb is the size of the drawn knob, so the value under
	   the pointer is the value under the knob. */
	.slider-input {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		appearance: none;
		-webkit-appearance: none;
		background: transparent;
		cursor: pointer;
	}

	.slider-input:disabled {
		cursor: default;
	}

	.slider-input::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: var(--_knob-width);
		height: var(--_knob-height);
	}

	.slider-input::-moz-range-thumb {
		width: var(--_knob-width);
		height: var(--_knob-height);
		border: none;
	}

	.slider-track {
		position: absolute;
		inset-inline: 0;
		top: 50%;
		height: 6px;
		margin-top: -3px;
		border-radius: var(--glass-radius-full);
		background: var(--glass-slider-track, rgba(120, 120, 128, 0.24));
		overflow: hidden;
		pointer-events: none;
	}

	/* The fill runs from the start to the centre of the knob. */
	.slider-fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		width: calc(var(--_knob-width) / 2 + var(--_fraction) * (100% - var(--_knob-width)));
		border-radius: inherit;
		background: var(--glass-slider-fill, var(--color-accent));
	}

	/* With a neutral value, the fill runs between it and the knob, from centre
	   to centre, on whichever side the knob is. */
	.slider.has-neutral .slider-fill {
		inset-inline-start: calc(var(--_knob-width) / 2 + var(--_fill-start) * (100% - var(--_knob-width)));
		width: calc((var(--_fill-end) - var(--_fill-start)) * (100% - var(--_knob-width)));
		border-radius: 0;
	}

	/* Tick marks: a small dot on the track under the knob centre at each
	   marked value, light on the fill and grey off it. */
	.slider-ticks {
		position: absolute;
		inset: 0;
	}

	.slider-tick {
		position: absolute;
		top: 50%;
		inset-inline-start: calc(var(--_knob-width) / 2 + var(--_tick) * (100% - var(--_knob-width)));
		width: 4px;
		height: 4px;
		margin-top: -2px;
		margin-inline-start: -2px;
		border-radius: 50%;
		background: var(--glass-slider-tick, rgba(120, 120, 128, 0.7));
	}

	.slider-tick.is-filled {
		background: var(--glass-slider-tick-filled, rgba(255, 255, 255, 0.75));
	}

	.slider-knob {
		position: absolute;
		top: 50%;
		inset-inline-start: calc(var(--_fraction) * (100% - var(--_knob-width)));
		width: var(--_knob-width);
		height: var(--_knob-height);
		margin-top: calc(var(--_knob-height) / -2);
		border-radius: var(--glass-radius-full);
		background: var(--glass-slider-knob, #ffffff);
		box-shadow:
			0 0.5px 4px rgba(0, 0, 0, 0.12),
			0 6px 13px rgba(0, 0, 0, 0.12);
		pointer-events: none;
		transition:
			transform var(--transition-fast),
			background-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	/* While pressed or dragged, the knob grows into a clear glass lens, as in
	   iOS 26. :active covers a mouse held down; the class covers touch, where
	   :active needs a touch listener. */
	.slider.is-pressed .slider-knob,
	.slider-input:active ~ .slider-knob {
		transform: scale(1.5);
		background: rgba(255, 255, 255, 0.16);
		backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		-webkit-backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		box-shadow:
			inset 0 0 0 0.5px rgba(255, 255, 255, 0.7),
			inset 0 1px 3px rgba(255, 255, 255, 0.6),
			inset 0 -1px 3px rgba(0, 0, 0, 0.12),
			0 6px 16px rgba(0, 0, 0, 0.18);
	}

	/* Shared focus ring, drawn on the knob. :where keeps it at zero specificity,
	   so a page's own focus rules win. */
	:where(.slider-input:focus-visible ~ .slider-knob) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). */
	:where(.slider-input:focus-visible ~ .slider-knob:global([data-focus-ring='inset'])) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.slider-input:where(:focus-visible) ~ .slider-knob:global([data-focus-ring='inset']) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Forced colours (Windows High Contrast) drop backgrounds and shadows, and the
	   native input is invisible, so draw the parts with system colours. */
	@media (forced-colors: active) {
		.slider-track {
			background: Canvas;
			border: 1px solid CanvasText;
		}
		.slider-fill {
			background: Highlight;
			forced-color-adjust: none;
		}
		.slider-tick {
			background: CanvasText;
			forced-color-adjust: none;
		}
		.slider-tick.is-filled {
			background: Canvas;
		}
		.slider-knob,
		.slider.is-pressed .slider-knob,
		.slider-input:active ~ .slider-knob {
			background: ButtonText;
			border: 2px solid CanvasText;
			box-shadow: none;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
			forced-color-adjust: none;
		}
		.slider.is-disabled .slider-track {
			border-color: GrayText;
		}
		.slider.is-disabled .slider-fill,
		.slider.is-disabled .slider-knob {
			background: GrayText;
			border-color: GrayText;
		}
		.slider.is-disabled {
			opacity: 1;
		}
		/* The knob opts out of forced colours, so its ring must use a system
		   colour itself. The library's pale ring would be about 1.7:1 on Canvas. */
		:where(.slider-input:focus-visible ~ .slider-knob) {
			outline-color: Highlight;
		}
	}

	/* Reduced transparency: the pressed knob grows but stays solid. */
	@media (prefers-reduced-transparency: reduce) {
		.slider.is-pressed .slider-knob,
		.slider-input:active ~ .slider-knob {
			background: var(--glass-slider-knob, #ffffff);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
	}
	:global(:where([data-reduced-transparency='true'])) .slider.is-pressed .slider-knob,
	:global(:where([data-reduced-transparency='true'])) .slider-input:active ~ .slider-knob {
		background: var(--glass-slider-knob, #ffffff);
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
</style>
