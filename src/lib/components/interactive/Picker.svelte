<script lang="ts">
	import { untrack } from 'svelte';
	import { onFormReset } from '../../actions/formReset';
	import type { PickerOption } from '../../constants/pickerOption';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { fieldLabelProblems, pickerOptionProblems, warnFormField } from '../../actions/formFieldLogic';

	interface Props {
		/** Two-way bound value of the chosen option. A value no option has chooses nothing. */
		value?: string;
		/** The text beside the picker, and its accessible name. */
		label: string;
		/** Whether the label is read by assistive technology only. */
		hidesLabel?: boolean;
		/** The choices, in order. */
		options: readonly PickerOption[];
		/** Text shown while the value matches no option, such as "Choose a size". */
		placeholder?: string | undefined;
		disabled?: boolean;
		/** Whether an option must be chosen before its form submits. */
		required?: boolean;
		/** The name the value is sent under when its form submits. */
		name?: string | undefined;
		/** Called with the new value when the user chooses an option. */
		onchange?: ((value: string) => void) | undefined;
		class?: string;
	}

	let {
		value = $bindable(''),
		label,
		hidesLabel = false,
		options,
		placeholder,
		disabled = false,
		required = false,
		name,
		onchange,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const selectId = `${uid}-select`;

	// The first option with the value. A later one with the same value is never chosen.
	const chosen = $derived(options.findIndex((option) => option.value === value));

	$effect(() => {
		warnFormField('Picker', [...fieldLabelProblems(label), ...pickerOptionProblems(options)]);
	});

	// The first value, which a form reset goes back to, as with bind:value.
	const initialValue = untrack(() => value);

	/** Keeps the picker in step with a reset of its form. */
	function resettable(select: HTMLSelectElement) {
		return onFormReset(select, () => {
			value = initialValue;
			select.value = options.some((option) => option.value === initialValue) ? initialValue : '';
		});
	}

	/**
	 * Whether the picker is pressed: from a pointer press until its list is
	 * done with. Chromium opens the native list on mousedown, sends the page
	 * a pointerup at once and never matches :active on the select, so the
	 * press is marked here, and the style matches either. While the list is
	 * open the page gets no pointer moves, so the mark ends at the first move
	 * with no button held, which comes once the list has closed, and on a
	 * choice, a key, a cancelled pointer or a loss of focus.
	 */
	let pressed = $state(false);

	// A mouse only: touch and pen match :active on the select already, and no
	// move with no button held would come to end the mark after a tap.
	function handlePointerDown(event: PointerEvent) {
		if (disabled || event.pointerType !== 'mouse' || !event.isPrimary || event.button !== 0) return;
		pressed = true;
	}

	function release() {
		pressed = false;
	}

	function handlePointerMove(event: PointerEvent) {
		if (pressed && event.buttons === 0) pressed = false;
	}

	function handleChange(event: Event) {
		pressed = false;
		const select = event.currentTarget as HTMLSelectElement;
		const next = select.value;
		const option = options.find((candidate) => candidate.value === next);
		// A disabled picker or option must never report a value the user could
		// not choose. Browsers prevent it; a programmatic change does not.
		if (disabled || !option || option.disabled) {
			select.value = chosen < 0 ? '' : value;
			return;
		}
		value = next;
		onchange?.(next);
	}
</script>

<svelte:window onpointercancel={release} onpointermove={handlePointerMove} onblur={release} />

<div class="picker {className}" class:is-disabled={disabled}>
	<label class="picker-label" class:is-hidden={hidesLabel} for={selectId}>{label}</label>
	<span class="picker-control" data-pressed={pressed && !disabled ? '' : undefined}>
		<select
			id={selectId}
			class="picker-select"
			{disabled}
			{required}
			{name}
			onchange={handleChange}
			onpointerdown={handlePointerDown}
			onkeydown={release}
			onblur={release}
			{@attach (select: HTMLSelectElement) => fitFocusRing(select, (node) => node)}
			{@attach resettable}
		>
			{#if chosen < 0}
				<option value="" disabled selected hidden>{placeholder ?? ''}</option>
			{/if}
			{#each options as option, index}
				<option value={option.value} disabled={option.disabled} selected={index === chosen}>{option.label}</option>
			{/each}
		</select>
		<svg class="picker-glyph" viewBox="0 0 12 20" width="10" height="17" aria-hidden="true">
			<path d="M2.5 7.5L6 4l3.5 3.5M2.5 12.5L6 16l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
		</svg>
	</span>
</div>

<style>
	/* A menu picker as in iOS Settings: the label at the start, and the chosen
	   value with up and down chevrons at the end, bare, in the accent text
	   colour. The native select underneath gives the role, the keys and the
	   platform's own list. */
	.picker {
		--_edge: transparent;
		/* On toned glass, the accent the tone measured to hold 4.5:1. Elsewhere
		   the library's accent text, mixed toward white in the dark theme and
		   black in the light one. */
		--_value: var(--glass-fg-accent, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white))));
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		min-width: 0;
		font-family: var(--font-system);
		font-size: 1rem;
		/* On glass the text follows the glass tone. Elsewhere --glass-fg is
		   unset, so the page text colour stays. */
		color: var(--glass-fg, var(--color-text));
	}

	.picker.is-disabled {
		opacity: 0.5;
	}

	/* Read by assistive technology, not drawn. */
	.picker-label.is-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.picker-control {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-width: 0;
		max-width: 100%;
		transition: scale var(--transition-fast);
	}

	.picker-select {
		box-sizing: border-box;
		min-width: 0;
		max-width: 100%;
		min-height: 44px;
		margin: 0;
		padding-block: 0;
		padding-inline: 10px 30px;
		font: inherit;
		font-size: 17px;
		text-align: end;
		text-align-last: end;
		text-overflow: ellipsis;
		color: var(--_value);
		background: transparent;
		border: var(--glass-border-width, 0.5px) solid var(--_edge);
		border-radius: var(--glass-radius-sm);
		appearance: none;
		-webkit-appearance: none;
		cursor: pointer;
		/* The native list opens in the theme's colours. */
		color-scheme: dark;
		transition: background-color var(--transition-fast);
	}

	@media (hover: hover) {
		.picker-select:hover:not(:disabled) {
			background: var(--glass-tone-hover-subtle, var(--glass-hover-bg));
		}
	}

	.picker-select:active:not(:disabled),
	.picker-control[data-pressed] > .picker-select:not(:disabled) {
		background: var(--glass-tone-press-subtle, var(--glass-active-bg));
	}

	/* Pressed, the select and its chevrons shrink together, a little, as on
	   iOS, and not at all under reduced motion. A select draws no ::after to
	   keep its hit area, and its list opens on the press, so the release
	   does not need to land on it. The pressed mark is set from the pointer,
	   since Chromium never matches :active on the select, and it needs no
	   :has(), so the shrink shows in browsers without :has() too. */
	.picker-control[data-pressed] {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	/* Its own rule: a browser without :has() drops a whole selector list
	   that holds one, and the pressed mark above must still apply there. */
	.picker-control:has(> .picker-select:active:not(:disabled)) {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	:global(:where(:root[data-theme='light'])) .picker-select {
		color-scheme: light;
	}

	/* The page text colour is light in the dark theme, so the options read the
	   system colours of the list they open in. */
	.picker-select option {
		color: CanvasText;
		background-color: Canvas;
	}

	.picker-select:disabled {
		cursor: default;
	}

	.picker-glyph {
		position: absolute;
		inset-inline-end: 12px;
		pointer-events: none;
		color: var(--_value);
	}

	/* More contrast: an edge in the value's own accent text colour, which holds
	   4.5:1, so the bare picker is found by its edge in both themes. */
	@media (prefers-contrast: more) {
		.picker {
			--_edge: var(--_value);
		}
	}
	:global(:where(:root[data-contrast='more'])) .picker {
		--_edge: var(--_value);
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.picker-select:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a picker flush in a container that would
	   clip it (see focusRingFit). */
	:where(.picker-select:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.picker-select:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Forced colours: a real edge, so the control is found without its colour. */
	@media (forced-colors: active) {
		.picker-select {
			border: 1px solid CanvasText;
		}
		.picker-glyph {
			color: CanvasText;
		}
		.picker.is-disabled {
			opacity: 1;
		}
		.picker-select:disabled {
			border-color: GrayText;
			color: GrayText;
		}
	}
</style>
