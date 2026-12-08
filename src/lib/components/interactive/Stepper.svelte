<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { onFormReset } from '../../actions/formReset';
	import { fieldLabelProblems, warnFormField } from '../../actions/formFieldLogic';
	import {
		STEPPER_REPEAT_DELAY,
		STEPPER_REPEAT_INTERVAL,
		canStep,
		stepperKey,
		stepperNext,
		stepperRange,
		stepperValue
	} from '../../actions/stepperLogic';

	interface Props {
		/** Two-way bound value. A value outside the bounds is shown at the nearest bound. */
		value?: number;
		/** The text beside the stepper, and the accessible name of its spin button. */
		label: string;
		/** Whether the label is read by assistive technology only. */
		hidesLabel?: boolean;
		/** The lowest value. */
		min?: number;
		/** The highest value. */
		max?: number;
		/** How much each press of minus or plus changes the value. */
		step?: number;
		/** Whether a step past one bound goes round to the other, as UIStepper's `wraps`. */
		wraps?: boolean;
		/** Whether holding minus or plus keeps stepping, as UIStepper's `autorepeat`. */
		autorepeat?: boolean;
		/** Turns the value into the text shown and read aloud, such as "2 nights". */
		valueText?: ((value: number) => string) | undefined;
		/** The accessible name of the minus button. */
		decrementLabel?: string;
		/** The accessible name of the plus button. */
		incrementLabel?: string;
		disabled?: boolean;
		/** The name the value is sent under when its form submits, from a hidden input. */
		name?: string | undefined;
		/** Called with the new value after each step. */
		onchange?: ((value: number) => void) | undefined;
		class?: string;
	}

	let {
		value = $bindable(0),
		label,
		hidesLabel = false,
		min = 0,
		max = 100,
		step = 1,
		wraps = false,
		autorepeat = true,
		valueText,
		decrementLabel = 'Decrease',
		incrementLabel = 'Increase',
		disabled = false,
		name,
		onchange,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;

	const range = $derived(stepperRange(min, max, step));
	const shown = $derived(stepperValue(value, range));
	const text = $derived(valueText?.(shown));
	const canDecrement = $derived(!disabled && canStep(shown, -1, range, wraps));
	const canIncrement = $derived(!disabled && canStep(shown, 1, range, wraps));

	$effect(() => {
		warnFormField('Stepper', fieldLabelProblems(label));
	});

	// The first value, which a form reset goes back to.
	const initialValue = untrack(() => value);

	/** Keeps the stepper in step with a reset of its form. */
	function resettable(root: HTMLElement) {
		return onFormReset(root, () => {
			value = initialValue;
		});
	}

	// A bound value outside the bounds is written back clamped by the first
	// key that lands on a bound, so the comparison is with the bound value.
	function commit(next: number) {
		if (next === value) return;
		value = next;
		onchange?.(next);
	}

	/** One step in `direction`, if the stepper can take it. Returns whether it could. */
	function stepBy(direction: 1 | -1): boolean {
		if (disabled || !canStep(shown, direction, range, wraps)) return false;
		commit(stepperNext(shown, direction, range, wraps));
		return true;
	}

	// Press and hold. The click that ends a hold that already stepped must not
	// step again. That click comes in the same task as the pointerup, so the
	// flag is cleared on the next task: a later click, or one from assistive
	// technology with no pointer, still steps.
	let repeatTimer: ReturnType<typeof setTimeout> | undefined;
	let resetTimer: ReturnType<typeof setTimeout> | undefined;
	let repeated = false;
	/**
	 * The button held down, drawn as pressed. The buttons prevent the default
	 * of mousedown, to keep focus on the value, and Firefox then never matches
	 * :active, so the press is marked here and the style matches either.
	 */
	let pressed = $state<1 | -1 | null>(null);

	function stopRepeat() {
		clearTimeout(repeatTimer);
		repeatTimer = undefined;
	}

	// A hold whose pointerup never comes, such as one left by switching to
	// another app, must not step on, and with wraps would cycle for ever.
	function handleVisibility() {
		if (document.visibilityState === 'hidden') handlePointerEnd();
	}

	function handlePointerDown(event: PointerEvent, direction: 1 | -1) {
		if (disabled || !event.isPrimary || event.button !== 0) return;
		pressed = direction;
		if (!autorepeat) return;
		// No pointer capture: as on a native button, a press dragged off the
		// button ends the hold when it leaves, and a release outside is no click.
		stopRepeat();
		clearTimeout(resetTimer);
		repeated = false;
		const repeat = () => {
			repeatTimer = undefined;
			if (!stepBy(direction)) return;
			repeated = true;
			if (canStep(shown, direction, range, wraps)) repeatTimer = setTimeout(repeat, STEPPER_REPEAT_INTERVAL);
		};
		repeatTimer = setTimeout(repeat, STEPPER_REPEAT_DELAY);
	}

	function handlePointerEnd() {
		pressed = null;
		stopRepeat();
		if (!repeated) return;
		clearTimeout(resetTimer);
		resetTimer = setTimeout(() => (repeated = false), 0);
	}

	function handleClick(direction: 1 | -1) {
		if (repeated) {
			repeated = false;
			return;
		}
		stepBy(direction);
	}

	function handleKeydown(event: KeyboardEvent) {
		const action = stepperKey(event.key);
		if (!action) return;
		event.preventDefault();
		if (disabled) return;
		if (action.kind === 'min') commit(range.min);
		else if (action.kind === 'max') commit(range.max);
		else commit(stepperNext(shown, action.by, range, wraps));
	}

	onMount(() => {
		// The pointer can come up anywhere on the page while a button is held.
		window.addEventListener('pointerup', handlePointerEnd);
		window.addEventListener('pointercancel', handlePointerEnd);
		window.addEventListener('blur', handlePointerEnd);
		document.addEventListener('visibilitychange', handleVisibility);
		return () => {
			window.removeEventListener('pointerup', handlePointerEnd);
			window.removeEventListener('pointercancel', handlePointerEnd);
			window.removeEventListener('blur', handlePointerEnd);
			document.removeEventListener('visibilitychange', handleVisibility);
			stopRepeat();
			clearTimeout(resetTimer);
		};
	});
</script>

<div class="stepper {className}" class:is-disabled={disabled} {@attach resettable}>
	{#if name}
		<input type="hidden" {name} value={shown} {disabled} />
	{/if}
	<span class="stepper-label" class:is-hidden={hidesLabel} id={labelId}>{label}</span>
	<span
		class="stepper-value"
		role="spinbutton"
		tabindex={disabled ? undefined : 0}
		aria-labelledby={labelId}
		aria-valuenow={shown}
		aria-valuemin={range.min}
		aria-valuemax={range.max}
		aria-valuetext={text}
		aria-disabled={disabled ? 'true' : undefined}
		onkeydown={handleKeydown}>{text ?? shown}</span
	>
	<span class="stepper-buttons">
		<button
			type="button"
			class="stepper-button"
			tabindex="-1"
			aria-label={decrementLabel}
			aria-describedby={labelId}
			disabled={!canDecrement}
			data-pressed={pressed === -1 ? '' : undefined}
			onmousedown={(event) => event.preventDefault()}
			onpointerleave={handlePointerEnd}
			onpointerdown={(event) => handlePointerDown(event, -1)}
			onclick={() => handleClick(-1)}
		>
			<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
				<path d="M4 10h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
			</svg>
		</button>
		<span class="stepper-divider" aria-hidden="true"></span>
		<button
			type="button"
			class="stepper-button"
			tabindex="-1"
			aria-label={incrementLabel}
			aria-describedby={labelId}
			disabled={!canIncrement}
			data-pressed={pressed === 1 ? '' : undefined}
			onmousedown={(event) => event.preventDefault()}
			onpointerleave={handlePointerEnd}
			onpointerdown={(event) => handlePointerDown(event, 1)}
			onclick={() => handleClick(1)}
		>
			<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
				<path d="M4 10h12M10 4v12" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
			</svg>
		</button>
	</span>
</div>

<style>
	/* The iOS 26 stepper: a 94 by 32 capsule split into minus and plus, beside
	   its label and the value. */
	.stepper {
		--_fill: rgba(118, 118, 128, 0.24);
		--_edge: transparent;
		display: inline-flex;
		/* As wide as its content, but never wider than its container: a long
		   value text is cut short instead (see .stepper-value). */
		max-width: 100%;
		box-sizing: border-box;
		align-items: center;
		gap: var(--spacing-sm);
		min-height: 44px;
		font-family: var(--font-system);
		font-size: 1rem;
		/* On glass the text and glyphs follow the glass tone. Elsewhere
		   --glass-fg is unset, so the page text colour stays. */
		color: var(--glass-fg, var(--color-text));
	}

	:global(:where(:root[data-theme='light'])) .stepper {
		--_fill: rgba(118, 118, 128, 0.12);
	}

	.stepper.is-disabled {
		opacity: 0.5;
	}

	/* The label gives way first, down to its longest word, before the value
	   does anything: it shrinks a thousand times faster. */
	.stepper-label {
		flex: 1 1000 auto;
	}

	/* Read by assistive technology, not drawn. */
	.stepper-label.is-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* The spin button. The capsule beside it draws its focus ring. */
	/* One line. Once the label is down to its longest word, a value text too
	   long for the row is cut short with an ellipsis, so the stepper never
	   grows past its container. aria-valuetext still reads all of it. */
	.stepper-value {
		flex: 0 1 auto;
		min-width: 2ch;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		text-align: end;
		font-variant-numeric: tabular-nums;
		outline: none;
	}

	.stepper-buttons {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		flex: none;
		height: 32px;
		border: var(--glass-border-width, 0.5px) solid var(--_edge);
		border-radius: var(--glass-radius-full);
		background: var(--glass-stepper-fill, var(--glass-fg-wash, var(--_fill)));
	}

	/* 47 by 32 drawn, as on iOS, with a 44px tall target that reaches past the
	   capsule. The press highlight is drawn the capsule's height. */
	.stepper-button {
		position: relative;
		display: grid;
		place-items: center;
		width: 47px;
		height: 44px;
		margin: -6px 0;
		padding: 0;
		color: inherit;
		background: transparent;
		border: none;
		cursor: pointer;
		touch-action: manipulation;
	}

	.stepper-button::before {
		content: '';
		position: absolute;
		inset: 6px 0;
		border-radius: var(--glass-radius-full);
		transition: background-color var(--transition-fast);
	}

	@media (hover: hover) {
		.stepper-button:hover:not(:disabled)::before {
			background-color: var(--glass-tone-hover-bg, var(--glass-hover-bg));
		}
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.stepper-button:active:not(:disabled),
	.stepper-button[data-pressed]:not(:disabled) {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.stepper-button::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.stepper-button:active:not(:disabled)::after,
	.stepper-button[data-pressed]:not(:disabled)::after {
		inset: -2%;
	}

	.stepper-button:active:not(:disabled)::before,
	.stepper-button[data-pressed]:not(:disabled)::before {
		background-color: var(--glass-tone-press-bg, color-mix(in srgb, currentColor 16%, transparent));
	}

	.stepper-button:disabled {
		cursor: default;
		opacity: 0.35;
	}

	.stepper-divider {
		flex: none;
		width: 1px;
		height: 18px;
		background: color-mix(in srgb, currentColor 25%, transparent);
	}

	@media (prefers-contrast: more) {
		.stepper {
			--_edge: color-mix(in srgb, currentColor 60%, transparent);
		}
	}
	:global(:where(:root[data-contrast='more'])) .stepper {
		--_edge: color-mix(in srgb, currentColor 60%, transparent);
	}

	/* Shared focus ring, on the capsule while the spin button has focus. :where
	   keeps it at zero specificity, so a page's own focus rules win. */
	:where(.stepper-value:focus-visible + .stepper-buttons) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* Forced colours drop the fill, so the capsule needs a real edge. */
	@media (forced-colors: active) {
		.stepper-buttons {
			border: 1px solid CanvasText;
		}
		.stepper-divider {
			background: CanvasText;
		}
		.stepper-button {
			color: ButtonText;
		}
		.stepper-button:disabled {
			color: GrayText;
			opacity: 1;
		}
		.stepper.is-disabled {
			opacity: 1;
		}
		:where(.stepper-value:focus-visible + .stepper-buttons) {
			outline-color: Highlight;
		}
	}
</style>
